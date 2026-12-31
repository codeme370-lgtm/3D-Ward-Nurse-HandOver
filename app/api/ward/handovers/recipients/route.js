import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getWardUser, normalizeWardRole } from "@/lib/wardAuth";

export async function GET(request) {
  try {
    const user = await getWardUser(request);
    if (!user) return NextResponse.json({ error: "Sign in with an active ward account to search recipients." }, { status: 401 });

    const search = new URL(request.url).searchParams.get("search")?.trim().slice(0, 80) || "";
    if (!search) return NextResponse.json({ recipients: [] });

    const recipients = await prisma.user.findMany({
      where: {
        wardUnit: user.wardUnit,
        accountStatus: "ACTIVE",
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { staffNumber: { contains: search, mode: "insensitive" } },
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
    return NextResponse.json({ error: "Unable to search incoming staff accounts." }, { status: 500 });
  }
}
