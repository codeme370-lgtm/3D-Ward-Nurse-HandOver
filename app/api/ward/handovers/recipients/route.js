import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getWardUser, hasWardRole } from "@/lib/wardAuth";

const nurseRoles = ["NIC", "Ward staff", "nurse in charge", "ward staff", "Nurse in Charge", "WARD STAFF"];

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
        accountStatus: "ACTIVE",
        staffNumber: { not: "" },
        role: { in: nurseRoles },
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { staffNumber: { contains: search, mode: "insensitive" } },
        ],
      },
      select: { id: true, name: true, staffNumber: true },
      orderBy: { name: "asc" },
      take: 25,
    });

    return NextResponse.json({ recipients });
  } catch (error) {
    console.error("Unable to search Ward 3D handover recipients:", error);
    return NextResponse.json({ error: "Unable to search incoming nurses." }, { status: 500 });
  }
}
