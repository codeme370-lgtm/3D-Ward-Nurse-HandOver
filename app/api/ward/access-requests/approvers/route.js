import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { normalizeWardRole } from "@/lib/wardAuth";

export async function GET() {
  try {
    const users = await prisma.user.findMany({
      where: { accountStatus: "ACTIVE" },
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
