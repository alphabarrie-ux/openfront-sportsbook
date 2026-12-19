-- LionBet: read-only oversight for Management (finance, trading, risk, compliance, customers, payments; never AML).
-- Reads only: every change in those areas still needs the area's own permission, and approvals still go through
-- the approval inbox (canApproveSensitiveActions).
ALTER TABLE "Role" ADD COLUMN IF NOT EXISTS "canReadOperations" BOOLEAN NOT NULL DEFAULT false;

-- Give it to roles created from the Management preset before this change.
UPDATE "Role" SET "canReadOperations" = true WHERE "name" = 'Management';
