import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getWardUser, hasWardRole } from "@/lib/wardAuth";

const taskReaders = ["NIC", "Ward staff", "Ward manager", "Admin", "All access"];

export async function PATCH(request, { params }) {
  try {
    const user = await getWardUser(request);
    if (!user || (!hasWardRole(user, taskReaders) && user.wardRole !== "Super admin")) {
      return NextResponse.json({ error: "You do not have permission to update follow-up tasks." }, { status: user ? 403 : 401 });
    }

    const { id } = await params;
    const body = await request.json();
    if (!["acknowledge", "complete"].includes(body.action)) {
      return NextResponse.json({ error: "Choose acknowledge or complete." }, { status: 400 });
    }

    const result = await prisma.$transaction(async (transaction) => {
      const task = await transaction.wardHandoverFollowUp.findFirst({
        where: { id, wardUnit: user.wardUnit },
        select: { id: true, status: true, assignedToId: true, sourceHandoverId: true },
      });
      if (!task) return { status: 404, error: "Follow-up task not found." };
      if (task.assignedToId !== user.id) {
        return { status: 403, error: "Only the responsible nurse can acknowledge or complete this task." };
      }
      if (body.action === "acknowledge" && task.status !== "OPEN") {
        return { status: 409, error: "Only an open task can be acknowledged." };
      }
      if (body.action === "complete" && task.status !== "ACKNOWLEDGED") {
        return { status: 409, error: "Acknowledge the task before marking it complete." };
      }

      const now = new Date();
      const nextStatus = body.action === "acknowledge" ? "ACKNOWLEDGED" : "COMPLETED";
      const updated = await transaction.wardHandoverFollowUp.updateMany({
        where: {
          id,
          wardUnit: user.wardUnit,
          assignedToId: user.id,
          status: task.status,
        },
        data: body.action === "acknowledge"
          ? { status: nextStatus, acknowledgedById: user.id, acknowledgedAt: now }
          : { status: nextStatus, completedById: user.id, completedAt: now },
      });
      if (updated.count !== 1) {
        return { status: 409, error: "This task changed in another session. Reload and try again." };
      }
      await transaction.wardAuditEvent.create({
        data: {
          actorUserId: user.id,
          actorEmail: user.email,
          wardUnit: user.wardUnit,
          action: body.action === "acknowledge" ? "Follow-up task acknowledged" : "Follow-up task completed",
          recordId: task.sourceHandoverId,
          device: request.headers.get("user-agent")?.slice(0, 250) || "Unknown device",
          details: { taskId: id },
        },
      });
      return {
        status: 200,
        task: {
          id,
          status: nextStatus,
          ...(body.action === "acknowledge"
            ? { acknowledgedById: user.id, acknowledgedAt: now }
            : { completedById: user.id, completedAt: now }),
        },
      };
    });
    if (result.status !== 200) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ task: result.task });
  } catch (error) {
    console.error("Unable to update Ward 3D follow-up task:", error);
    return NextResponse.json({ error: "Unable to update the follow-up task." }, { status: 500 });
  }
}
