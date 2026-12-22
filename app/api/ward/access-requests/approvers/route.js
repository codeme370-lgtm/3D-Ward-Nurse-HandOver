import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { normalizeWardRole } from "@/lib/wardAuth";
import { normalizeWardUnit } from "@/lib/wardUnits";

export async function GET(request) {
  try {
    const wardUnit = normalizeWardUnit(new URL(request.url).searchParams.get("unit"));
    if (!wardUnit) {
      return NextResponse.json({ error: "Select a valid clinical section to load approvers." }, { status: 400 });
    }
    const users = await prisma.user.findMany({
      where: { accountStatus: "ACTIVE", wardUnit },
      select: { id: true, name: true, role: true },
      orderBy: { name: "asc" },
    });
    const approvers = users
      .filter((user) => normalizeWardRole(user.role) === "Super admin")
      .map(({ id, name }) => ({ id, name }));

    return NextResponse.json({ approvers }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Unable to load Super Admin approvers:", error);
    return NextResponse.json({ error: "Unable to load the Super Admin approver list." }, { status: 500 });
  }
}
