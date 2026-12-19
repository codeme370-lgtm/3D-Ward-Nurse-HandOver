ALTER TABLE "WardAccessRequest"
  ADD COLUMN "approverUserId" TEXT;

CREATE INDEX "WardAccessRequest_status_approverUserId_requestedAt_idx"
  ON "WardAccessRequest"("status", "approverUserId", "requestedAt");
