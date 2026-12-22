import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getWardUser, hasWardRole, normalizeWardRole } from "@/lib/wardAuth";

const nurseRoles = ["NIC", "Ward staff", "nurse in charge", "ward staff", "Nurse in Charge", "WARD STAFF"];
const superAdminRoles = ["Super admin", "super admin", "superadmin"];

export async function GET(request) {
  try {
    const user = await getWardUser(request);
    if (!hasWardRole(user, ["NIC", "Ward staff"])) {
      return NextResponse.json({ error: "You do not have permission to search incoming nurses." }, { status: user ? 403 : 401 });
    }

    const search = new URL(request.url).searchParams.get("search")?.trim().slice(0, 80) || "";
    if (!search) return NextResponse.json({ recipients: [] });

    const recipients = await prisma.user.findMany({
      where: {
        wardUnit: user.wardUnit,
        accountStatus: "ACTIVE",
        staffNumber: { not: "" },
        AND: [
          {
            OR: [
              { role: { in: nurseRoles } },
              { role: { in: superAdminRoles }, staffRole: { in: nurseRoles } },
            ],
          },
          {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { staffNumber: { contains: search, mode: "insensitive" } },
            ],
          },
        ],
      },
      select: { id: true, name: true, staffNumber: true, role: true, staffRole: true },
      orderBy: { name: "asc" },
      take: 25,
    });

    return NextResponse.json({
      recipients: recipients.map((recipient) => ({
        id: recipient.id,
        name: recipient.name,
        staffNumber: recipient.staffNumber,
        role: normalizeWardRole(recipient.staffRole) || normalizeWardRole(recipient.role),
      })),
    });
  } catch (error) {
    console.error("Unable to search Ward 3D handover recipients:", error);
    return NextResponse.json({ error: "Unable to search incoming nurses." }, { status: 500 });
  }
}
