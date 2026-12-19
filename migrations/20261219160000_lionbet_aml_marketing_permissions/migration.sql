-- LionBet: separate AML (MLRO) and marketing permissions, matching the PML functions.
ALTER TABLE "Role" ADD COLUMN IF NOT EXISTS "canManageAml" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Role" ADD COLUMN IF NOT EXISTS "canManageMarketing" BOOLEAN NOT NULL DEFAULT false;

-- Nobody loses access when this runs: roles that could reach AML work through compliance keep it,
-- and roles that could run promotions through sportsbook settings keep that. Narrow them afterwards.
UPDATE "Role" SET "canManageAml" = true WHERE "canManageCompliance" = true;
UPDATE "Role" SET "canManageMarketing" = true WHERE "canManageSportsbook" = true;
