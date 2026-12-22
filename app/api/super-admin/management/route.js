import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getWardUser, normalizeWardRole } from "@/lib/wardAuth";

function isClinicalNurse(role) {
  return ["NIC", "Ward staff"].includes(normalizeWardRole(role));
}

function restoredNurseRole(staffRole) {
  return isClinicalNurse(staffRole) ? normalizeWardRole(staffRole) : "Ward staff";
}

async function writeAudit(transaction, user, request, action, recordId, details) {
  await transaction.wardAuditEvent.create({
    data: {
      actorUserId: user.id,
      actorEmail: user.email,
      wardUnit: user.wardUnit,
      action,
      recordId,
      device: request.headers.get("user-agent")?.slice(0, 250) || "Unknown device",
      details,
    },
  });
}

export async function GET(request) {
  try {
    const actor = await getWardUser(request);
    if (actor?.wardRole !== "Super admin") {
      return NextResponse.json({ error: "Only a Super Admin can manage administrator roles." }, { status: actor ? 403 : 401 });
    }

    const users = await prisma.user.findMany({
      where: { wardUnit: actor.wardUnit },
      select: { id: true, name: true, email: true, staffNumber: true, role: true, staffRole: true, accountStatus: true },
      orderBy: { name: "asc" },
    });
    const activeUsers = users.filter((user) => String(user.accountStatus).toUpperCase() === "ACTIVE");
    const admins = activeUsers
      .filter((user) => normalizeWardRole(user.role) === "Super admin")
      .map(({ id, name, email, staffNumber }) => ({ id, name, email, staffNumber }));
    const nurses = activeUsers
      .filter((user) => normalizeWardRole(user.role) !== "Super admin" && isClinicalNurse(user.role))
      .map(({ id, name, email, staffNumber, role }) => ({
        id,
        name,
        email,
        staffNumber,
        role: normalizeWardRole(role),
      }));

    let requests = [];
    let warning = "";
    if (!prisma.superAdminRemovalRequest) {
      warning = "Removal approvals are unavailable until the Super Admin removal migration and Prisma Client are updated.";
    } else {
      try {
        requests = await prisma.superAdminRemovalRequest.findMany({
          where: { wardUnit: actor.wardUnit, status: "PENDING" },
          orderBy: { requestedAt: "asc" },
        });
      } catch (error) {
        if (error?.code !== "P2021") throw error;
        console.error("Super Admin removal request table is missing; load its migration before using removal approvals:", error);
        warning = "The administrator list loaded, but removal approvals are unavailable until the Super Admin removal migration is applied.";
      }
    }

    const relatedIds = [...new Set(requests.flatMap((item) => [item.targetUserId, item.requestedById]))];
    const relatedUsers = relatedIds.length
      ? await prisma.user.findMany({
        where: { id: { in: relatedIds }, wardUnit: actor.wardUnit },
        select: { id: true, name: true, email: true },
      })
      : [];
    const userById = new Map(relatedUsers.map((user) => [user.id, user]));

    return NextResponse.json({
      admins,
      nurses,
      warning,
      pendingRemovals: requests.map((item) => ({
        id: item.id,
        requestedAt: item.requestedAt,
        target: userById.get(item.targetUserId) || { name: "Unknown user", email: "" },
        requestedBy: userById.get(item.requestedById) || { name: "Unknown user", email: "" },
      })),
    });
  } catch (error) {
    console.error("Unable to load Super Admin role management:", error);
    return NextResponse.json({ error: "Unable to load administrator roles." }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const actor = await getWardUser(request);
    if (actor?.wardRole !== "Super admin") {
      return NextResponse.json({ error: "Only a Super Admin can manage administrator roles." }, { status: actor ? 403 : 401 });
    }

    const body = await request.json();
    const targetUserId = typeof body.targetUserId === "string" ? body.targetUserId : "";
    if (!targetUserId || !["promote", "remove"].includes(body.action)) {
      return NextResponse.json({ error: "Select a valid administrator action and user." }, { status: 400 });
    }

    if (body.action === "promote") {
      const promoted = await prisma.$transaction(async (transaction) => {
        const target = await transaction.user.findUnique({
          where: { id: targetUserId },
          select: { id: true, name: true, role: true, accountStatus: true, wardUnit: true },
        });
        if (!target || target.wardUnit !== actor.wardUnit || target.accountStatus !== "ACTIVE" || !isClinicalNurse(target.role)) {
          const error = new Error("Only an active nurse who is not already a Super Admin can be promoted.");
          error.status = 400;
          throw error;
        }

        const updated = await transaction.user.updateMany({
          where: { id: target.id, wardUnit: actor.wardUnit, accountStatus: "ACTIVE", role: target.role },
          data: { role: "Super admin" },
        });
        if (updated.count !== 1) {
          const error = new Error("This user’s role changed. Refresh the page and try again.");
          error.status = 409;
          throw error;
        }
        await writeAudit(transaction, actor, request, "Super Admin promoted", target.id, { affectedUserId: target.id });
        return target;
      }, { isolationLevel: "Serializable" });

      return NextResponse.json({ message: `${promoted.name} is now a Super Admin.` });
    }

    const result = await prisma.$transaction(async (transaction) => {
      const target = await transaction.user.findUnique({
        where: { id: targetUserId, wardUnit: actor.wardUnit },
        select: { id: true, name: true, role: true, staffRole: true, accountStatus: true, wardUnit: true },
      });
      if (!target || target.accountStatus !== "ACTIVE" || normalizeWardRole(target.role) !== "Super admin") {
        const error = new Error("This active Super Admin account was not found.");
        error.status = 404;
        throw error;
      }
      if (target.id === actor.id) {
        const error = new Error("You cannot remove your own Super Admin access.");
        error.status = 400;
        throw error;
      }

      const activeUsers = await transaction.user.findMany({
        where: { wardUnit: actor.wardUnit, accountStatus: "ACTIVE" },
        select: { id: true, role: true },
      });
      const adminCount = activeUsers.filter((user) => normalizeWardRole(user.role) === "Super admin").length;
      if (adminCount <= 1) {
        const error = new Error("The last active Super Admin cannot be removed.");
        error.status = 409;
        throw error;
      }

      if (adminCount > 2) {
          if (!transaction.superAdminRemovalRequest) {
            const error = new Error("Removal approvals are unavailable until the Super Admin removal migration and Prisma Client are updated.");
            error.status = 503;
            throw error;
          }
        const existing = await transaction.superAdminRemovalRequest.findFirst({
          where: { targetUserId, wardUnit: actor.wardUnit, status: "PENDING" },
          select: { id: true },
        });
        if (existing) {
          const error = new Error("A removal request for this Super Admin is already awaiting approval.");
          error.status = 409;
          throw error;
        }

        const removalRequest = await transaction.superAdminRemovalRequest.create({
          data: { targetUserId, requestedById: actor.id, wardUnit: actor.wardUnit },
        });
        await writeAudit(transaction, actor, request, "Super Admin removal requested", removalRequest.id, {
          affectedUserId: target.id,
          removalRequestId: removalRequest.id,
        });
        return { pending: true, name: target.name };
      }

      const updated = await transaction.user.updateMany({
        where: { id: target.id, wardUnit: actor.wardUnit, accountStatus: "ACTIVE", role: target.role },
        data: { role: restoredNurseRole(target.staffRole) },
      });
      if (updated.count !== 1) {
        const error = new Error("This user’s role changed. Refresh the page and try again.");
        error.status = 409;
        throw error;
      }
      await writeAudit(transaction, actor, request, "Super Admin removed", target.id, {
        affectedUserId: target.id,
        remainingSuperAdmins: adminCount - 1,
        approvalRequired: false,
      });
      return { pending: false, name: target.name };
    }, { isolationLevel: "Serializable" });

    return NextResponse.json({
      message: result.pending
        ? `A second Super Admin must approve removing ${result.name}.`
        : `${result.name} is no longer a Super Admin.`,
      pending: result.pending,
    }, { status: result.pending ? 202 : 200 });
  } catch (error) {
    if (error?.status) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error?.code === "P2021") {
      return NextResponse.json({ error: "Removal approvals are unavailable until the Super Admin removal migration is applied." }, { status: 503 });
    }
    if (error?.code === "P2034") {
      return NextResponse.json({ error: "Administrator roles changed at the same time. Refresh the page and try again." }, { status: 409 });
    }
    console.error("Unable to update Super Admin roles:", error);
    return NextResponse.json({ error: "Unable to update administrator roles." }, { status: 500 });
  }
}
