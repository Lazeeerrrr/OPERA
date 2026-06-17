-- Добавляет поля планирования выездов и крайнего срока к заявкам.
ALTER TABLE "Request"
  ADD COLUMN IF NOT EXISTS "scheduledAt" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "deadlineAt" TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS "Request_tenantId_scheduledAt_idx"
  ON "Request" ("tenantId", "scheduledAt")
  WHERE "scheduledAt" IS NOT NULL AND "deletedAt" IS NULL;

CREATE INDEX IF NOT EXISTS "Request_tenantId_deadlineAt_idx"
  ON "Request" ("tenantId", "deadlineAt")
  WHERE "deadlineAt" IS NOT NULL AND "deletedAt" IS NULL;
