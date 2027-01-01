import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getWardUser, hasWardRole, normalizeWardRole, writeWardAudit } from "@/lib/wardAuth";
import { hasAcceptedCoverForHandover } from "@/lib/wardCover";

const taskStatuses = ["OPEN", "ACKNOWLEDGED"];
const nurseRoles = ["NIC", "Ward staff"];

function canViewFollowUps(user) {
  return hasWardRole(user, ["NIC", "Ward staff", "Ward manager", "Admin", "All access"])
    || user?.wardRole === "Super admin";
}

function canViewAllFollowUps(user) {
  return hasWardRole(user, ["NIC", "Ward manager", "Admin", "All access"])
    || user?.wardRole === "Super admin";
}

function getUserClinicalRole(user) {
  const wardRole = normalizeWardRole(user.role);
  return wardRole === "Super admin" || wardRole === "All access"
    ? normalizeWardRole(user.staffRole) || wardRole
    : wardRole;
}

function getTaskInclude() {
  return {
    sourceHandover: { select: { id: true, handoverDate: true, shift: true, createdAt: true } },
    assignedTo: { select: { id: true, name: true, staffNumber: true } },
    createdBy: { select: { id: true, name: true } },
  };
}

export async function GET(request) {
  try {
    const user = await getWardUser(request);
    if (!canViewFollowUps(user)) {
      return NextResponse.json({ error: "You do not have permission to view follow-up tasks." }, { status: user ? 403 : 401 });
    }

    const params = new URL(request.url).searchParams;
    const handoverId = params.get("handoverId")?.trim() || "";
    let currentHandover = null;
    if (handoverId) {
      currentHandover = await prisma.wardHandover.findFirst({
        where: { id: handoverId, wardUnit: user.wardUnit, deletedAt: null },
        select: { id: true, nurseInChargeId: true, createdAt: true },
      });
      if (!currentHandover) return NextResponse.json({ error: "Handover not found." }, { status: 404 });
      const hasCoverAccess = currentHandover.nurseInChargeId !== user.id
        ? await hasAcceptedCoverForHandover(user.id, user.wardUnit, handoverId)
        : false;
      if (
        !canViewAllFollowUps(user)
        && currentHandover.nurseInChargeId !== user.id
        && !hasCoverAccess
      ) {
        return NextResponse.json({ error: "You do not have access to this handover's follow-up tasks." }, { status: 404 });
      }
    }

    const canSeeAll = canViewAllFollowUps(user);
    const visibilityFilter = canSeeAll ? {} : {
      OR: [{ assignedToId: user.id }, { createdById: user.id }],
    };
    const carryForwardFilter = currentHandover ? {
      status: { in: taskStatuses },
      sourceHandover: {
        is: {
          createdAt: { lt: currentHandover.createdAt },
          deletedAt: null,
        },
      },
      ...visibilityFilter,
    } : null;
    const where = {
      wardUnit: user.wardUnit,
      ...(currentHandover
        ? {
            OR: [
              { sourceHandoverId: currentHandover.id },
              carryForwardFilter,
            ],
          }
        : {
            status: { in: taskStatuses },
            ...visibilityFilter,
          }),
    };

    const [tasks, staff] = await Promise.all([
      prisma.wardHandoverFollowUp.findMany({
        where,
        include: getTaskInclude(),
        orderBy: [{ dueAt: "asc" }, { createdAt: "desc" }],
        take: 250,
      }),
      prisma.user.findMany({
        where: { wardUnit: user.wardUnit, accountStatus: "ACTIVE" },
        select: { id: true, name: true, staffNumber: true, role: true, staffRole: true },
        orderBy: { name: "asc" },
        take: 250,
      }),
    ]);
    await writeWardAudit({
      user,
      request,
      action: "Viewed follow-up tasks",
      recordId: currentHandover?.id,
      details: { taskCount: tasks.length },
    });
    return NextResponse.json({
      tasks,
      candidates: staff
        .map((candidate) => ({
          id: candidate.id,
          name: candidate.name,
          staffNumber: candidate.staffNumber,
          role: getUserClinicalRole(candidate),
        }))
        .filter((candidate) => nurseRoles.includes(candidate.role)),
    });
  } catch (error) {
    console.error("Unable to load Ward 3D follow-up tasks:", error);
    return NextResponse.json({ error: "Unable to load follow-up tasks." }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const user = await getWardUser(request);
    if (!user || (!hasWardRole(user, nurseRoles) && user.wardRole !== "Super admin")) {
      return NextResponse.json({ error: "Only active ward nurses can create follow-up tasks." }, { status: user ? 403 : 401 });
    }

    const body = await request.json();
    const handoverId = typeof body.handoverId === "string" ? body.handoverId.trim() : "";
    const assignedToId = typeof body.assignedToId === "string" ? body.assignedToId.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    if (body.dueAt !== null && body.dueAt !== "" && body.dueAt !== undefined && typeof body.dueAt !== "string") {
      return NextResponse.json({ error: "Enter a valid due date and time." }, { status: 400 });
    }
    const dueAt = body.dueAt === null || body.dueAt === "" || body.dueAt === undefined
      ? null
      : new Date(body.dueAt);
    if (!handoverId || !assignedToId || description.length < 3 || description.length > 1000) {
      return NextResponse.json({ error: "Choose a handover and responsible nurse, and enter a task between 3 and 1000 characters." }, { status: 400 });
    }
    if (dueAt && Number.isNaN(dueAt.getTime())) {
      return NextResponse.json({ error: "Enter a valid due date and time." }, { status: 400 });
    }

    const result = await prisma.$transaction(async (transaction) => {
      const handover = await transaction.wardHandover.findFirst({
        where: { id: handoverId, wardUnit: user.wardUnit, deletedAt: null },
        select: { id: true, nurseInChargeId: true, shift: true, status: true, handoverDate: true },
      });
      if (!handover) return { status: 404, error: "Handover not found." };
      const hasCoverAccess = handover.nurseInChargeId !== user.id
        ? await hasAcceptedCoverForHandover(user.id, user.wardUnit, handoverId)
        : false;
      if (
        handover.nurseInChargeId !== user.id
        && !hasWardRole(user, ["All access"])
        && !hasCoverAccess
      ) {
        return { status: 403, error: "You can only add tasks to a handover you own or are covering." };
      }
      if (handover.status !== "IN_PROGRESS") {
        return { status: 409, error: "Follow-up tasks can only be added before the handover is signed off." };
      }

      const assignee = await transaction.user.findFirst({
        where: { id: assignedToId, wardUnit: user.wardUnit, accountStatus: "ACTIVE" },
        select: { id: true, name: true, role: true, staffRole: true },
      });
      if (!assignee || !nurseRoles.includes(getUserClinicalRole(assignee))) {
        return { status: 400, error: "Choose an active NIC or Ward staff member from this ward." };
      }

      const task = await transaction.wardHandoverFollowUp.create({
        data: {
          wardUnit: user.wardUnit,
          sourceHandoverId: handover.id,
          assignedToId: assignee.id,
          createdById: user.id,
          description,
          dueAt,
        },
        include: getTaskInclude(),
      });
      await transaction.wardAuditEvent.create({
        data: {
          actorUserId: user.id,
          actorEmail: user.email,
          wardUnit: user.wardUnit,
          action: "Follow-up task created",
          recordId: handover.id,
          device: request.headers.get("user-agent")?.slice(0, 250) || "Unknown device",
          details: { taskId: task.id, assignedToId: assignee.id, dueAt: dueAt?.toISOString() || null },
        },
      });
      return { status: 201, task };
    }, { isolationLevel: "Serializable" });
    if (result.status !== 201) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ task: result.task }, { status: 201 });
  } catch (error) {
    if (error?.code === "P2034") {
      return NextResponse.json({ error: "The handover changed while the follow-up task was being assigned. Reload and try again." }, { status: 409 });
    }
    console.error("Unable to create Ward 3D follow-up task:", error);
    return NextResponse.json({ error: "Unable to create the follow-up task." }, { status: 500 });
  }
}
