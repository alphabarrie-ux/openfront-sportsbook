# Admin roles check (19 Dec 2026)

Openfront has no fixed staff roles. A role is a named set of 14 permission flags (`Role` in `schema.prisma`),
created by anyone with `canManageRoles`. The first admin (`bootstrapOperatorAdmin`) gets every flag.

The "seven required roles" are taken here as the seven key functions that need a personal management
licence (PML), from the Lion Bet UK launch briefing. Confirm this is the list you meant.

## Good
- Dual control is enforced: sensitive actions need an approval, and the approver must be a different
  person from the requester (`DUAL_CONTROL_REQUIRED` in `approval-control.ts`).
- Audit reading is its own permission (`canReadAudit`).

## Mapping
| PML function | Openfront permissions that fit | Gap |
|---|---|---|
| 1. Overall management | `canManageSportsbook`, `canManagePeople`, `canAccessDashboard` | None |
| 2. Finance | `canManageFinance` | None |
| 3. Trading / operations | `canTrade`, `canManageRisk` | None |
| 4. Marketing | Promotions need `canManageSportsbook` or `canManageRisk`; marketing consent needs `canManageCompliance` | **No marketing permission.** Marketing staff would need trading or compliance rights to run promotions |
| 5. Compliance | `canManageCompliance` | Shared with AML, see 6 |
| 6. AML (MLRO) | `canManageCompliance` (AML cases, sanctions screening) | **No separate AML permission.** Anyone in compliance can see AML cases. Suspicious-activity work should be limited to the MLRO and deputies (tipping-off risk) |
| 7. IT / security | `canManageIntegrations`, `canManageRoles`, `canReadAudit` | No separate security role; integrations and role management are in different flags, which is fine |

## Recommended changes (need a database migration, so not done yet)
1. Add `canManageMarketing` and move promotions and marketing consent to it.
2. Add `canManageAml` and move AML cases, sanctions hits and screening to it.
3. Seed seven preset roles matching the table, so no one gets the all-flags bootstrap admin by default.
4. After setup, move the bootstrap admin's flags to named people and keep the all-flags account locked away.
