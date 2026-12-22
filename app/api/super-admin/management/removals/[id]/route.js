import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getWardUser, normalizeWardRole } from "@/lib/wardAuth";

function restoredNurseRole(staffRole) {
  const role = normalizeWardRole(staffRole);
  return ["NIC", "Ward staff"].includes(role) ? role : "Ward staff";
}

export async function PATCH(request, { params }) {
  try {
    const actor = await getWardUser(request);
    if (actor?.wardRole !== "Super admin") {
      return NextResponse.json({ error: "Only a Super Admin can decide this removal request." }, { status: actor ? 403 : 401 });
    }

    const { id } = await params;
    const body = await request.json();
    if (!["APPROVE", "DECLINE"].includes(body.decision)) {
      return NextResponse.json({ error: "Select approve or decline." }, { status: 400 });
    }

    const message = await prisma.$transaction(async (transaction) => {
      if (!transaction.superAdminRemovalRequest) {
        const error = new Error("Removal approvals are unavailable until the Super Admin removal migration and Prisma Client are updated.");
        error.status = 503;
        throw error;
      }
      const removalRequest = await transaction.superAdminRemovalRequest.findUnique({ where: { id } });
      if (!removalRequest || removalRequest.wardUnit !== actor.wardUnit || removalRequest.status !== "PENDING") {
        const error = new Error("This removal request is no longer pending.");
        error.status = 409;
        throw error;
      }
      if (actor.id === removalRequest.requestedById || actor.id === removalRequest.targetUserId) {
        const error = new Error("A different Super Admin must decide this removal request.");
        error.status = 403;
        throw error;
      }

      const target = await transaction.user.findUnique({
        where: { id: removalRequest.targetUserId, wardUnit: actor.wardUnit },
        select: { id: true, name: true, role: true, staffRole: true, accountStatus: true },
      });
      if (!target || target.accountStatus !== "ACTIVE" || normalizeWardRole(target.role) !== "Super admin") {
        const error = new Error("The requested account is no longer an active Super Admin.");
        error.status = 409;
        throw error;
      }

      const status = body.decision === "APPROVE" ? "APPROVED" : "DECLINED";
      const updatedRequest = await transaction.superAdminRemovalRequest.updateMany({
        where: { id, wardUnit: actor.wardUnit, status: "PENDING" },
        data: { status, approvedById: actor.id, decidedAt: new Date() },
      });
      if (updatedRequest.count !== 1) {
        const error = new Error("This removal request has already been decided.");
        error.status = 409;
        throw error;
      }

      if (body.decision === "APPROVE") {
        const updatedUser = await transaction.user.updateMany({
          where: { id: target.id, wardUnit: actor.wardUnit, accountStatus: "ACTIVE", role: target.role },
          data: { role: restoredNurseRole(target.staffRole) },
        });
        if (updatedUser.count !== 1) {
          const error = new Error("This user’s role changed. Refresh the page and try again.");
          error.status = 409;
          throw error;
        }
      }

      await transaction.wardAuditEvent.create({
        data: {
          actorUserId: actor.id,
          actorEmail: actor.email,
          wardUnit: actor.wardUnit,
          action: body.decision === "APPROVE" ? "Super Admin removal approved" : "Super Admin removal declined",
          recordId: id,
          device: request.headers.get("user-agent")?.slice(0, 250) || "Unknown device",
          details: { affectedUserId: target.id, requestedById: removalRequest.requestedById },
        },
      });
      return body.decision === "APPROVE"
        ? `${target.name} is no longer a Super Admin.`
        : `Removal request for ${target.name} was declined.`;
    }, { isolationLevel: "Serializable" });

    return NextResponse.json({ message });
  } catch (error) {
    if (error?.status) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error?.code === "P2021") {
      return NextResponse.json({ error: "Removal approvals are unavailable until the Super Admin removal migration is applied." }, { status: 503 });
    }
    if (error?.code === "P2034") {
      return NextResponse.json({ error: "Administrator roles changed at the same time. Refresh the page and try again." }, { status: 409 });
    }
    console.error("Unable to decide Super Admin removal request:", error);
    return NextResponse.json({ error: "Unable to process this removal request." }, { status: 500 });
  }
}
