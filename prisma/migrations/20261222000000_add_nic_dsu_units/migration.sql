ALTER TABLE "User"
  ADD COLUMN "wardUnit" TEXT NOT NULL DEFAULT 'NIC';

ALTER TABLE "WardAccessRequest"
  ADD COLUMN "wardUnit" TEXT NOT NULL DEFAULT 'NIC';

ALTER TABLE "WardHandover"
  ADD COLUMN "wardUnit" TEXT NOT NULL DEFAULT 'NIC';

ALTER TABLE "WardAuditEvent"
  ADD COLUMN "wardUnit" TEXT NOT NULL DEFAULT 'NIC';

ALTER TABLE "SuperAdminRemovalRequest"
  ADD COLUMN "wardUnit" TEXT NOT NULL DEFAULT 'NIC';

CREATE INDEX "User_wardUnit_idx" ON "User"("wardUnit");
CREATE INDEX "WardAccessRequest_wardUnit_status_requestedAt_idx"
  ON "WardAccessRequest"("wardUnit", "status", "requestedAt");
CREATE INDEX "WardHandover_wardUnit_handoverDate_idx"
  ON "WardHandover"("wardUnit", "handoverDate");
CREATE INDEX "WardAuditEvent_wardUnit_createdAt_idx"
  ON "WardAuditEvent"("wardUnit", "createdAt");
CREATE INDEX "SuperAdminRemovalRequest_wardUnit_status_requestedAt_idx"
  ON "SuperAdminRemovalRequest"("wardUnit", "status", "requestedAt");
