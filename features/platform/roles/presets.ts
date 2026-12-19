/**
 * LionBet preset roles: one per personal management licence (PML) function in the UK launch briefing.
 * Staff create them through the normal role request, so each still needs a second person's approval.
 * Separation of duties: only the MLRO role sees AML work, only Management manages roles and people,
 * and only Marketing runs promotions.
 */
export type RolePreset = { name: string; pmlFunction: string; reason: string; capabilities: Record<string, boolean> }

const base = { canAccessDashboard: true }

export const LIONBET_ROLE_PRESETS: RolePreset[] = [
  { name: 'Management', pmlFunction: 'Overall management', reason: 'PML: overall management. People, roles, sportsbook settings and onboarding; approves sensitive actions.',
    capabilities: { ...base, canReadOperations: true, canManageSportsbook: true, canManageOnboarding: true, canManagePeople: true, canManageRoles: true, canApproveSensitiveActions: true, canReadAudit: true } },
  { name: 'Finance', pmlFunction: 'Finance', reason: 'PML: finance. Ledger, payments and settlement finance.',
    capabilities: { ...base, canManageFinance: true, canReadAudit: true } },
  { name: 'Trading', pmlFunction: 'Trading / operations', reason: 'PML: trading and operations strategy. Prices, markets and risk.',
    capabilities: { ...base, canTrade: true, canManageRisk: true } },
  { name: 'Marketing', pmlFunction: 'Marketing', reason: 'PML: marketing. Promotions and campaigns only.',
    capabilities: { ...base, canManageMarketing: true } },
  { name: 'Compliance', pmlFunction: 'Compliance', reason: 'PML: compliance. Customers, verification, safer gambling, disputes and reports; no AML cases.',
    capabilities: { ...base, canManageCompliance: true, canApproveSensitiveActions: true, canReadAudit: true } },
  { name: 'MLRO', pmlFunction: 'AML (MLRO)', reason: 'PML: money laundering reporting officer. AML cases and sanctions screening, plus the customer screens they need.',
    capabilities: { ...base, canManageCompliance: true, canManageAml: true, canApproveSensitiveActions: true, canReadAudit: true } },
  { name: 'IT and security', pmlFunction: 'IT / security', reason: 'PML: IT and security. Integrations and provider connections; reads the audit log.',
    capabilities: { ...base, canManageIntegrations: true, canReadAudit: true } },
]
