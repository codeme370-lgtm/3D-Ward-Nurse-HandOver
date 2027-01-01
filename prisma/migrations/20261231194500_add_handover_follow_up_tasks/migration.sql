CREATE TABLE "WardHandoverFollowUp" (
  "id" TEXT NOT NULL,
  "wardUnit" TEXT NOT NULL,
  "sourceHandoverId" TEXT NOT NULL,
  "assignedToId" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "dueAt" TIMESTAMP(3),
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "acknowledgedById" TEXT,
  "acknowledgedAt" TIMESTAMP(3),
  "completedById" TEXT,
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WardHandoverFollowUp_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WardHandoverFollowUp_sourceHandoverId_fkey"
    FOREIGN KEY ("sourceHandoverId") REFERENCES "WardHandover"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "WardHandoverFollowUp_assignedToId_fkey"
    FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "WardHandoverFollowUp_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "WardHandoverFollowUp_acknowledgedById_fkey"
    FOREIGN KEY ("acknowledgedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "WardHandoverFollowUp_completedById_fkey"
    FOREIGN KEY ("completedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "WardHandoverFollowUp_wardUnit_status_dueAt_idx"
  ON "WardHandoverFollowUp"("wardUnit", "status", "dueAt");
CREATE INDEX "WardHandoverFollowUp_sourceHandoverId_createdAt_idx"
  ON "WardHandoverFollowUp"("sourceHandoverId", "createdAt");
CREATE INDEX "WardHandoverFollowUp_assignedToId_status_idx"
  ON "WardHandoverFollowUp"("assignedToId", "status");
CREATE INDEX "WardHandoverFollowUp_createdById_status_idx"
  ON "WardHandoverFollowUp"("createdById", "status");
