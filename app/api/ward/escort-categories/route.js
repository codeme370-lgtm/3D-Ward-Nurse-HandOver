import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getWardUser, hasWardRole, normalizeWardRole } from "@/lib/wardAuth";

const staffRoles = ["NIC", "Ward staff", "nurse in charge", "ward staff", "Nurse in Charge", "WARD STAFF"];
const superAdminRoles = ["Super admin", "super admin", "superadmin"];
const escortRoles = ["NIC", "Ward staff"];

export async function GET(request) {
  try {
    const user = await getWardUser(request);
    if (!hasWardRole(user, ["NIC", "Ward staff"])) {
      return NextResponse.json({ error: "You do not have permission to view escort categories." }, { status: user ? 403 : 401 });
    }

    const registeredStaff = await prisma.user.findMany({
      where: {
        wardUnit: user.wardUnit,
        accountStatus: "ACTIVE",
        OR: [
          { role: { in: staffRoles } },
          { role: { in: superAdminRoles }, staffRole: { in: staffRoles } },
        ],
      },
      select: { role: true, staffRole: true },
    });
    const registeredRoles = new Set(
      registeredStaff
        .map((staff) => normalizeWardRole(staff.staffRole) || normalizeWardRole(staff.role))
        .filter((role) => escortRoles.includes(role)),
    );

    return NextResponse.json({ categories: escortRoles.filter((role) => registeredRoles.has(role)) });
  } catch (error) {
    console.error("Unable to load Ward 3D escort categories:", error);
    return NextResponse.json({ error: "Unable to load escort categories." }, { status: 500 });
  }
}
