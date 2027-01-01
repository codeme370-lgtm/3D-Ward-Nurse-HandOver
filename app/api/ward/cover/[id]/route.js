import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getWardUser, hasWardRole } from "@/lib/wardAuth";

const assignmentInclude = {
  assignedBy: { select: { id: true, name: true } },
  coveringNurse: { select: { id: true, name: true } },
  acceptedBy: { select: { id: true, name: true } },
  handovers: {
    select: {
      handover: {
        select: { id: true, handoverDate: true, shift: true, status: true, deletedAt: true },
      },
    },
  },
};

export async function PATCH(request, { params }) {
  try {
    const user = await getWardUser(request);
    if (!hasWardRole(user, ["NIC", "Ward staff", "All access"])) {
      return NextResponse.json({ error: "Only active ward nurses can respond to handover cover." }, { status: user ? 403 : 401 });
    }

    const { id } = await params;
    const body = await request.json();
    const action = typeof body.action === "string" ? body.action.toLowerCase() : "";
    if (!["accept", "decline", "cancel", "end"].includes(action)) {
      return NextResponse.json({ error: "Choose whether to accept, decline, cancel or end this cover assignment." }, { status: 400 });
    }

    const result = await prisma.$transaction(async (transaction) => {
      const assignment = await transaction.wardHandoverCover.findFirst({
        where: {
          id,
          wardUnit: user.wardUnit,
          OR: [{ assignedById: user.id }, { coveringNurseId: user.id }],
        },
        include: assignmentInclude,
      });
      if (!assignment) return { status: 404, error: "Cover request not found." };
      if (action === "end" ? assignment.status !== "ACCEPTED" : assignment.status !== "PENDING") {
        return {
          status: 409,
          error: action === "end" ? "This cover assignment is no longer active." : "This cover request has already been answered.",
        };
      }
      if (action === "cancel" && assignment.assignedById !== user.id) {
        return { status: 403, error: "Only the nurse who requested cover can cancel it." };
      }
      if (!["cancel", "end"].includes(action) && assignment.coveringNurseId !== user.id) {
        return { status: 403, error: "Only the selected covering nurse can respond to this request." };
      }

      const now = new Date();
      const openHandovers = assignment.handovers.filter(({ handover }) => handover.status === "IN_PROGRESS" && !handover.deletedAt);
      let nextStatus;
      if (action === "end") nextStatus = "ENDED";
      else if (action === "cancel") nextStatus = "CANCELLED";
      else if (action === "accept" && !openHandovers.length) nextStatus = "EXPIRED";
      else if (action === "accept") nextStatus = "ACCEPTED";
      else nextStatus = "DECLINED";

      let responseWhere;
      if (action === "end") {
        responseWhere = {
          id,
          wardUnit: user.wardUnit,
          status: "ACCEPTED",
          OR: [{ assignedById: user.id }, { coveringNurseId: user.id }],
        };
      } else if (action === "cancel") {
        responseWhere = { id, wardUnit: user.wardUnit, assignedById: user.id, status: "PENDING" };
      } else {
        responseWhere = { id, wardUnit: user.wardUnit, coveringNurseId: user.id, status: "PENDING" };
      }
      const updated = await transaction.wardHandoverCover.updateMany({
        where: responseWhere,
        data: {
          status: nextStatus,
          ...(action === "end" ? { endedAt: now } : { respondedAt: now }),
          ...(nextStatus === "ACCEPTED" ? { acceptedById: user.id } : {}),
        },
      });
      if (updated.count !== 1) {
        return { status: 409, error: "This cover request changed before your response was saved. Refresh and try again." };
      }

      const auditAction = {
        ACCEPTED: "Cover accepted",
        DECLINED: "Cover declined",
        CANCELLED: "Cover cancelled",
        ENDED: "Cover ended",
        EXPIRED: "Cover expired",
      }[nextStatus];
      await transaction.wardAuditEvent.create({
        data: {
          actorUserId: user.id,
          actorEmail: user.email,
          action: auditAction,
          wardUnit: user.wardUnit,
          device: request.headers.get("user-agent")?.slice(0, 250) || "Unknown device",
          details: {
            assignmentId: id,
            assignedById: assignment.assignedById,
            handoverCount: assignment.handovers.length,
            openHandoverCount: openHandovers.length,
          },
        },
      });

      const updatedAssignment = await transaction.wardHandoverCover.findUnique({
        where: { id },
        include: assignmentInclude,
      });
      const message = {
        ACCEPTED: "Cover accepted. The open handovers are now available in your workspace.",
        EXPIRED: "This cover request expired because none of its handovers remain open.",
        CANCELLED: "Cover request cancelled.",
        ENDED: "Cover ended. Access to the open handovers has been revoked.",
        DECLINED: "Cover request declined.",
      }[nextStatus];
      return {
        assignment: updatedAssignment,
        message,
      };
    }, { isolationLevel: "Serializable" });

    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ assignment: result.assignment, message: result.message });
  } catch (error) {
    if (error?.code === "P2034") {
      return NextResponse.json({ error: "A handover changed while you were responding. Refresh the cover request and try again." }, { status: 409 });
    }
    console.error("Unable to respond to Ward 3D cover request:", error);
    return NextResponse.json({ error: "Unable to save your cover response." }, { status: 500 });
  }
}
