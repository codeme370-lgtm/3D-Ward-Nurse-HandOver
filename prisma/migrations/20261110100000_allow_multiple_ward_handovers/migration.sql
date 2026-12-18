DROP INDEX "WardHandover_handoverDate_shift_key";

CREATE INDEX "WardHandover_handoverDate_shift_createdAt_idx"
  ON "WardHandover"("handoverDate", "shift", "createdAt");
