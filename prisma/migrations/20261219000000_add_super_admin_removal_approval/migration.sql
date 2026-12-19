CREATE TABLE "SuperAdminRemovalRequest" (
    "id" TEXT NOT NULL,
    "targetUserId" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "approvedById" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "SuperAdminRemovalRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SuperAdminRemovalRequest_status_requestedAt_idx"
    ON "SuperAdminRemovalRequest"("status", "requestedAt");

CREATE INDEX "SuperAdminRemovalRequest_targetUserId_status_idx"
    ON "SuperAdminRemovalRequest"("targetUserId", "status");
