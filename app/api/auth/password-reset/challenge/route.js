import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { clearPasswordResetCookie, createPasswordResetCookie, getPasswordResetChallenge } from "@/lib/authHelpers";
import { normalizeWardRole, writeWardAudit } from "@/lib/wardAuth";
import { isValidWardEmail } from "@/lib/wardEmail";

export async function POST(request) {
  try {
    if (!process.env.WARD_SESSION_SECRET) {
      return NextResponse.json({ error: "Password reset is not configured. Contact your administrator." }, { status: 503 });
    }

    const body = await request.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const staffNumber = typeof body.staffNumber === "string" ? body.staffNumber.trim() : "";
    if (!isValidWardEmail(email) || !staffNumber || staffNumber.length > 40) {
      return NextResponse.json({ error: "Enter the email address and staff ID registered to your account." }, { status: 400 });
    }

    const account = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, name: true, role: true, updatedAt: true, staffNumber: true, accountStatus: true, wardUnit: true },
    });
    const recentFailures = await prisma.wardAuditEvent.count({
      where: {
        wardUnit: account?.wardUnit || "NIC",
        actorEmail: email,
        action: "Password reset lookup failed",
        createdAt: { gte: new Date(Date.now() - 15 * 60 * 1000) },
      },
    });
    if (recentFailures >= 5) {
      return NextResponse.json({ error: "Too many unsuccessful attempts. Wait 15 minutes and try again." }, { status: 429 });
    }

    const user = account?.staffNumber === staffNumber && account.accountStatus === "ACTIVE" ? account : null;
    if (!user || !normalizeWardRole(user.role)) {
      await writeWardAudit({
        user: { email, wardUnit: account?.wardUnit || "NIC" },
        request,
        action: "Password reset lookup failed",
        details: { email, staffNumber },
      });
      return NextResponse.json({ error: "Email address and staff ID do not match an active account." }, { status: 404 });
    }

    await writeWardAudit({
      user,
      request,
      action: "Password reset identity lookup matched",
      details: { staffNumber },
    });
    const response = NextResponse.json({
      identity: { name: user.name, role: normalizeWardRole(user.role) },
    });
    response.headers.set("Set-Cookie", createPasswordResetCookie(user));
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("Unable to start password reset:", error);
    return NextResponse.json({ error: "Unable to verify your account for password reset." }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    if (!process.env.WARD_SESSION_SECRET) {
      return NextResponse.json({ error: "Password reset is not configured. Contact your administrator." }, { status: 503 });
    }

    const challenge = getPasswordResetChallenge(request);
    if (!challenge || challenge.stage !== "identity") {
      return NextResponse.json({ error: "Your reset session has expired. Verify your email address and staff ID again." }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: challenge.userId },
      select: { id: true, email: true, name: true, role: true, accountStatus: true, updatedAt: true, wardUnit: true },
    });
    if (
      !user
      || user.accountStatus !== "ACTIVE"
      || !normalizeWardRole(user.role)
      || user.updatedAt.getTime() !== challenge.updatedAt
    ) {
      return NextResponse.json({ error: "Your reset session is no longer valid. Verify your account again." }, { status: 401 });
    }

    await writeWardAudit({
      user,
      request,
      action: "Password reset identity confirmed",
    });
    const response = NextResponse.json({ message: "Identity confirmed." });
    response.headers.set("Set-Cookie", createPasswordResetCookie(user, "confirmed"));
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("Unable to confirm password reset identity:", error);
    return NextResponse.json({ error: "Unable to confirm your identity." }, { status: 500 });
  }
}

export async function DELETE() {
  return NextResponse.json(
    { message: "Password reset cancelled." },
    { headers: { "Set-Cookie": clearPasswordResetCookie(), "Cache-Control": "no-store" } },
  );
}
