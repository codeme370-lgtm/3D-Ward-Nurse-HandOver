ALTER TABLE "User" ALTER COLUMN "wardUnit" SET DEFAULT '3D';
ALTER TABLE "WardAccessRequest" ALTER COLUMN "wardUnit" SET DEFAULT '3D';
ALTER TABLE "WardHandover" ALTER COLUMN "wardUnit" SET DEFAULT '3D';
ALTER TABLE "WardAuditEvent" ALTER COLUMN "wardUnit" SET DEFAULT '3D';
ALTER TABLE "SuperAdminRemovalRequest" ALTER COLUMN "wardUnit" SET DEFAULT '3D';

UPDATE "User" SET "wardUnit" = '3D' WHERE "wardUnit" = 'NIC';
UPDATE "WardAccessRequest" SET "wardUnit" = '3D' WHERE "wardUnit" = 'NIC';
UPDATE "WardHandover" SET "wardUnit" = '3D' WHERE "wardUnit" = 'NIC';
UPDATE "WardAuditEvent" SET "wardUnit" = '3D' WHERE "wardUnit" = 'NIC';
UPDATE "SuperAdminRemovalRequest" SET "wardUnit" = '3D' WHERE "wardUnit" = 'NIC';
