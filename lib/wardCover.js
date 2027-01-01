import prisma from "@/lib/prisma";

export async function getAcceptedCoverHandoverIds(userId, wardUnit, database = prisma) {
  const records = await database.wardHandoverCoverRecord.findMany({
    where: {
      cover: { is: { coveringNurseId: userId, wardUnit, status: "ACCEPTED" } },
      handover: { is: { status: "IN_PROGRESS", deletedAt: null } },
    },
    select: { handoverId: true },
  });
  return records.map(({ handoverId }) => handoverId);
}

export async function hasAcceptedCoverForHandover(userId, wardUnit, handoverId, database = prisma) {
  const record = await database.wardHandoverCoverRecord.findFirst({
    where: {
      handoverId,
      cover: { is: { coveringNurseId: userId, wardUnit, status: "ACCEPTED" } },
      handover: { is: { status: "IN_PROGRESS", deletedAt: null } },
    },
    select: { handoverId: true },
  });
  return Boolean(record);
}
