import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getWardUser, normalizeWardRole } from "@/lib/wardAuth";

export async function PATCH(request) {
  try {
    const user = await getWardUser(request);
    if (user?.wardRole !== "Super admin") {
      return NextResponse.json({ error: "Only the Super Admin can update this staff profile." }, { status: user ? 403 : 401 });
    }

    const body = await request.json();
    const staffNumber = typeof body.staffNumber === "string" ? body.staffNumber.trim() : "";
    const staffRole = normalizeWardRole(body.staffRole);
    if (!staffNumber || staffNumber.length > 40 || !["NIC", "Ward staff"].includes(staffRole)) {
      return NextResponse.json({ error: "Enter a valid staff ID and choose NIC or Ward staff." }, { status: 400 });
    }

    const updatedUser = await prisma.$transaction(async (transaction) => {
      const updated = await transaction.user.update({
        where: { id: user.id },
        data: { staffNumber, staffRole },
        select: { id: true, name: true, email: true, staffNumber: true, staffRole: true, role: true },
      });
      await transaction.wardAuditEvent.create({
        data: {
          actorUserId: user.id,
          actorEmail: user.email,
          wardUnit: user.wardUnit,
          action: "Super Admin staff profile updated",
          device: request.headers.get("user-agent")?.slice(0, 250) || "Unknown device",
          details: { staffRole },
        },
      });
      return updated;
    });

    return NextResponse.json({
      user: {
        ...updatedUser,
        wardRole: normalizeWardRole(updatedUser.role),
        staffRole: normalizeWardRole(updatedUser.staffRole),
      },
    });
  } catch (error) {
    if (error?.code === "P2002") {
      return NextResponse.json({ error: "That staff ID is already assigned to another account." }, { status: 409 });
    }
    console.error("Unable to update the Super Admin staff profile:", error);
    return NextResponse.json({ error: "Unable to update the Super Admin staff profile." }, { status: 500 });
  }
}
