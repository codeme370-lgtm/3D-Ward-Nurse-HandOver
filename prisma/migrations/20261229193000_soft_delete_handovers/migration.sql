ALTER TABLE "WardHandover" ADD COLUMN "deletedAt" TIMESTAMP(3);

CREATE INDEX "WardHandover_wardUnit_deletedAt_handoverDate_idx"
  ON "WardHandover"("wardUnit", "deletedAt", "handoverDate");
