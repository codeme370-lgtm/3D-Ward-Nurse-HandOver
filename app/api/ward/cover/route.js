import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getWardUser, hasWardRole, normalizeWardRole, parseHandoverDate, writeWardAudit } from "@/lib/wardAuth";
import { getAcceptedCoverHandoverIds } from "@/lib/wardCover";

const coverRoles = ["NIC", "Ward staff"];
const activeCoverStatuses = ["PENDING", "ACCEPTED"];

function canParticipateInCover(user) {
  return hasWardRole(user, ["NIC", "Ward staff", "All access"]);
}

function getUserClinicalRole(user) {
  const wardRole = normalizeWardRole(user.role);
  return wardRole === "Super admin" || wardRole === "All access"
    ? normalizeWardRole(user.staffRole) || wardRole
    : wardRole;
}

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

export async function GET(request) {
  try {
    const user = await getWardUser(request);
    if (!canParticipateInCover(user)) {
      return NextResponse.json({ error: "Only active ward nurses can manage handover cover." }, { status: user ? 403 : 401 });
    }
    const todayText = new URL(request.url).searchParams.get("date");
    const today = parseHandoverDate(todayText);
    if (!today) return NextResponse.json({ error: "Use a valid YYYY-MM-DD date for the profile summary." }, { status: 400 });
    const acceptedHandoverIds = await getAcceptedCoverHandoverIds(user.id, user.wardUnit);
    const profileWhere = {
      wardUnit: user.wardUnit,
      deletedAt: null,
      OR: [
        { nurseInChargeId: user.id },
        { id: { in: acceptedHandoverIds } },
      ],
    };

    const [assignments, wardUsers, ownOpenHandovers, recentRecords, openRecords, total, openTotal, completedToday] = await Promise.all([
      prisma.wardHandoverCover.findMany({
        where: {
          wardUnit: user.wardUnit,
          OR: [{ assignedById: user.id }, { coveringNurseId: user.id }],
        },
        include: assignmentInclude,
        orderBy: [{ assignedAt: "desc" }, { id: "desc" }],
        take: 50,
      }),
      prisma.user.findMany({
        where: { wardUnit: user.wardUnit, accountStatus: "ACTIVE" },
        select: { id: true, name: true, staffNumber: true, staffRole: true, role: true },
        orderBy: { name: "asc" },
        take: 250,
      }),
      prisma.wardHandover.findMany({
        where: {
          wardUnit: user.wardUnit,
          nurseInChargeId: user.id,
          status: "IN_PROGRESS",
          deletedAt: null,
        },
        select: { id: true },
      }),
      prisma.wardHandover.findMany({
        where: profileWhere,
        select: { id: true, handoverDate: true, shift: true, status: true, createdAt: true, updatedAt: true, signedOffAt: true },
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        take: 25,
      }),
      prisma.wardHandover.findMany({
        where: { ...profileWhere, status: "IN_PROGRESS" },
        select: { id: true, handoverDate: true, shift: true, status: true, createdAt: true, updatedAt: true },
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        take: 10,
      }),
      prisma.wardHandover.count({ where: profileWhere }),
      prisma.wardHandover.count({ where: { ...profileWhere, status: "IN_PROGRESS" } }),
      prisma.wardHandover.count({
        where: {
          wardUnit: user.wardUnit,
          deletedAt: null,
          handoverDate: today,
          status: "SIGNED_OFF",
          OR: [{ nurseInChargeId: user.id }, { outgoingNicId: user.id }],
        },
      }),
    ]);
    const activeCoverLinks = ownOpenHandovers.length
      ? await prisma.wardHandoverCoverRecord.findMany({
          where: {
            handoverId: { in: ownOpenHandovers.map(({ id }) => id) },
            cover: { is: { wardUnit: user.wardUnit, status: { in: activeCoverStatuses } } },
          },
          select: { handoverId: true },
        })
      : [];
    const assignedHandoverIds = new Set(activeCoverLinks.map(({ handoverId }) => handoverId));

    return NextResponse.json({
      assignments,
      coverableOpenCount: ownOpenHandovers.filter(({ id }) => !assignedHandoverIds.has(id)).length,
      profileSummary: { recentRecords, openRecords, total, openTotal, completedToday },
      candidates: wardUsers
        .map((candidate) => ({
          id: candidate.id,
          name: candidate.name,
          staffNumber: candidate.staffNumber,
          role: getUserClinicalRole(candidate),
        }))
        .filter((candidate) => candidate.id !== user.id && coverRoles.includes(candidate.role)),
    });
  } catch (error) {
    console.error("Unable to load Ward 3D cover assignments:", error);
    return NextResponse.json({ error: "Unable to load handover cover." }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const user = await getWardUser(request);
    if (!canParticipateInCover(user)) {
      return NextResponse.json({ error: "Only active ward nurses can request handover cover." }, { status: user ? 403 : 401 });
    }

    const body = await request.json();
    const coveringNurseId = typeof body.coveringNurseId === "string" ? body.coveringNurseId.trim() : "";
    if (!coveringNurseId || coveringNurseId === user.id) {
      return NextResponse.json({ error: "Choose another active nurse to cover your handovers." }, { status: 400 });
    }

    const assignment = await prisma.$transaction(async (transaction) => {
      const coveringNurse = await transaction.user.findFirst({
        where: { id: coveringNurseId, wardUnit: user.wardUnit, accountStatus: "ACTIVE" },
        select: { id: true, name: true, staffRole: true, role: true },
      });
      if (!coveringNurse || !coverRoles.includes(getUserClinicalRole(coveringNurse))) {
        return { error: "Choose an active nurse from your ward.", status: 400 };
      }

      const openHandovers = await transaction.wardHandover.findMany({
        where: {
          wardUnit: user.wardUnit,
          nurseInChargeId: user.id,
          status: "IN_PROGRESS",
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!openHandovers.length) {
        return { error: "You do not have any open handovers to assign for cover.", status: 409 };
      }

      const activeAssignments = await transaction.wardHandoverCoverRecord.findMany({
        where: {
          handoverId: { in: openHandovers.map(({ id }) => id) },
          cover: { is: { wardUnit: user.wardUnit, status: { in: activeCoverStatuses } } },
        },
        select: { handoverId: true },
      });
      const alreadyAssigned = new Set(activeAssignments.map(({ handoverId }) => handoverId));
      const unassignedHandovers = openHandovers.filter(({ id }) => !alreadyAssigned.has(id));
      if (!unassignedHandovers.length) {
        return { error: "All of your open handovers already have a pending or accepted cover request.", status: 409 };
      }

      const savedAssignment = await transaction.wardHandoverCover.create({
        data: {
          wardUnit: user.wardUnit,
          assignedById: user.id,
          coveringNurseId,
          handovers: {
            create: unassignedHandovers.map(({ id }) => ({ handover: { connect: { id } } })),
          },
        },
        include: assignmentInclude,
      });
      await transaction.wardAuditEvent.create({
        data: {
          actorUserId: user.id,
          actorEmail: user.email,
          action: "Cover assigned",
          wardUnit: user.wardUnit,
          device: request.headers.get("user-agent")?.slice(0, 250) || "Unknown device",
          details: {
            assignmentId: savedAssignment.id,
            coveringNurseId,
            coveringNurseName: coveringNurse.name,
            handoverCount: unassignedHandovers.length,
          },
        },
      });
      return { assignment: savedAssignment };
    }, { isolationLevel: "Serializable" });

    if (assignment.error) {
      return NextResponse.json({ error: assignment.error }, { status: assignment.status });
    }
    return NextResponse.json({ assignment: assignment.assignment }, { status: 201 });
  } catch (error) {
    if (error?.code === "P2034") {
      return NextResponse.json({ error: "A handover changed while cover was being assigned. Refresh the profile and try again." }, { status: 409 });
    }
    console.error("Unable to assign Ward 3D handover cover:", error);
    return NextResponse.json({ error: "Unable to assign handover cover." }, { status: 500 });
  }
}
