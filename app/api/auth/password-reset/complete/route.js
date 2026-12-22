import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { clearPasswordResetCookie, getPasswordResetChallenge, hashPassword } from "@/lib/authHelpers";

function isStrongPassword(password) {
  return password.length >= 12
    && /[a-z]/.test(password)
    && /[A-Z]/.test(password)
    && /\d/.test(password)
    && /[^A-Za-z0-9]/.test(password);
}

export async function POST(request) {
  try {
    if (!process.env.WARD_SESSION_SECRET) {
      return NextResponse.json({ error: "Password reset is not configured. Contact your administrator." }, { status: 503 });
    }

    const challenge = getPasswordResetChallenge(request);
    if (!challenge || challenge.stage !== "confirmed") {
      return NextResponse.json({ error: "Confirm your identity before setting a new password." }, { status: 401 });
    }

    const body = await request.json();
    const password = typeof body.password === "string" ? body.password : "";
    if (!isStrongPassword(password)) {
      return NextResponse.json({ error: "Password must have at least 12 characters, upper and lower case, a number and a symbol." }, { status: 400 });
    }
    if (password !== body.confirmPassword) {
      return NextResponse.json({ error: "Passwords do not match." }, { status: 400 });
    }

    const passwordHash = hashPassword(password);
    await prisma.$transaction(async (transaction) => {
      const user = await transaction.user.findUnique({
        where: { id: challenge.userId },
        select: { id: true, email: true, accountStatus: true, updatedAt: true, wardUnit: true },
      });
      if (
        !user
        || user.accountStatus !== "ACTIVE"
        || user.updatedAt.getTime() !== challenge.updatedAt
      ) {
        const error = new Error("Your reset session is no longer valid. Verify your account again.");
        error.status = 401;
        throw error;
      }

      const updated = await transaction.user.updateMany({
        where: { id: user.id, accountStatus: "ACTIVE", updatedAt: user.updatedAt },
        data: { password: passwordHash },
      });
      if (updated.count !== 1) {
        const error = new Error("Your reset session is no longer valid. Verify your account again.");
        error.status = 401;
        throw error;
      }
      await transaction.wardSession.deleteMany({ where: { userId: user.id } });
      await transaction.wardAuditEvent.create({
        data: {
          actorUserId: user.id,
          actorEmail: user.email,
          wardUnit: user.wardUnit,
          action: "Password reset completed",
          device: request.headers.get("user-agent")?.slice(0, 250) || "Unknown device",
        },
      });
    });

    const response = NextResponse.json({ message: "Password updated. Sign in with your new password." });
    response.headers.set("Set-Cookie", clearPasswordResetCookie());
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    if (error?.status) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Unable to complete password reset:", error);
    return NextResponse.json({ error: "Unable to update your password." }, { status: 500 });
  }
}
