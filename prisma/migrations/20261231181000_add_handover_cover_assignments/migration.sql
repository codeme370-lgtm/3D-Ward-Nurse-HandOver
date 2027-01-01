CREATE TABLE "WardHandoverCover" (
  "id" TEXT NOT NULL,
  "wardUnit" TEXT NOT NULL,
  "assignedById" TEXT NOT NULL,
  "coveringNurseId" TEXT NOT NULL,
  "acceptedById" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "respondedAt" TIMESTAMP(3),
  "endedAt" TIMESTAMP(3),
  CONSTRAINT "WardHandoverCover_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WardHandoverCover_assignedById_fkey"
    FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "WardHandoverCover_coveringNurseId_fkey"
    FOREIGN KEY ("coveringNurseId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "WardHandoverCover_acceptedById_fkey"
    FOREIGN KEY ("acceptedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "WardHandoverCover_wardUnit_status_assignedAt_idx"
  ON "WardHandoverCover"("wardUnit", "status", "assignedAt");
CREATE INDEX "WardHandoverCover_assignedById_status_idx"
  ON "WardHandoverCover"("assignedById", "status");
CREATE INDEX "WardHandoverCover_coveringNurseId_status_idx"
  ON "WardHandoverCover"("coveringNurseId", "status");

CREATE TABLE "WardHandoverCoverRecord" (
  "coverId" TEXT NOT NULL,
  "handoverId" TEXT NOT NULL,
  CONSTRAINT "WardHandoverCoverRecord_pkey" PRIMARY KEY ("coverId", "handoverId"),
  CONSTRAINT "WardHandoverCoverRecord_coverId_fkey"
    FOREIGN KEY ("coverId") REFERENCES "WardHandoverCover"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "WardHandoverCoverRecord_handoverId_fkey"
    FOREIGN KEY ("handoverId") REFERENCES "WardHandover"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "WardHandoverCoverRecord_handoverId_idx"
  ON "WardHandoverCoverRecord"("handoverId");
