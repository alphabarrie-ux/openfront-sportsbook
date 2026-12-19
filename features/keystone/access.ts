import { hasOperatorMfaAssurance } from './session-assurance'

export type Session = {
  itemId: string
  listKey: string
  operatorMfaAssurance?: { issuedAt: number; expiresAt: number; nonce: string }
  data: {
    name: string
    tenant?: { id: string } | null
    role: {
      id: string
      name: string
      canSeeOtherPeople: boolean
      canEditOtherPeople: boolean
      canManagePeople: boolean
      canManageRoles: boolean
      canAccessDashboard: boolean
      canManageSportsbook: boolean
      canTrade: boolean
      canManageRisk: boolean
      canManageCompliance: boolean
      canManageAml: boolean
      canManageMarketing: boolean
      canReadOperations: boolean
      canManageFinance: boolean
      canManageIntegrations: boolean
      canApproveSensitiveActions: boolean
      canReadAudit: boolean
    }
  }
}

type AccessArgs = {
  session?: Session
  context?: any
}

export function isSignedIn({ session }: AccessArgs) {
  return Boolean(session)
}

export const isOperatorSessionAssured = (session: AccessArgs['session']) => hasOperatorMfaAssurance(session)

async function currentUser({ session, context }: AccessArgs) {
  if (!session?.itemId || !context?.prisma) return null
  return context.prisma.user.findUnique({ where: { id: session.itemId }, include: { role: true } })
}

export const currentOperatorPermission = (capability: string) => async (args: AccessArgs) => {
  if (!isOperatorSessionAssured(args.session)) return false
  const user = await currentUser(args)
  return Boolean(user?.role?.[capability])
}

export const currentCapability = (capability: string) => async (args: AccessArgs) => {
  if (!isOperatorSessionAssured(args.session)) return false
  const user = await currentUser(args)
  return Boolean(user?.tenantId && user.role?.[capability])
}

// LionBet: areas that read-only oversight (canReadOperations, the Management preset) may read but never change.
// AML (canManageAml) is deliberately absent: AML cases stay with the MLRO.
export const OVERSIGHT_READABLE_CAPABILITIES = ['canManageFinance', 'canTrade', 'canManageRisk', 'canManageCompliance'] as const
export const canReadWithOversight = (role: Record<string, unknown> | null | undefined, capability: string) =>
  Boolean(role?.[capability] || (role?.canReadOperations && (OVERSIGHT_READABLE_CAPABILITIES as readonly string[]).includes(capability)))

/** Read access: the capability itself, or read-only oversight for the areas listed above. Use only for queries. */
export const currentReadCapability = (capability: string) => async (args: AccessArgs) => {
  if (!isOperatorSessionAssured(args.session)) return false
  const user = await currentUser(args)
  return Boolean(user?.tenantId && canReadWithOversight(user.role, capability))
}

export const currentTenantId = async (args: AccessArgs) => {
  const user = await currentUser(args)
  return user?.tenantId ?? null
}

export const currentTenantScope = async (args: AccessArgs) => {
  const tenantId = await currentTenantId(args)
  return tenantId ? { tenant: { id: { equals: tenantId } } } : false
}

export const currentTenantItemScope = async (args: AccessArgs) => {
  const tenantId = await currentTenantId(args)
  return tenantId ? { id: { equals: tenantId } } : false
}

const assuredPermission = (capability: string) => ({ session }: AccessArgs) =>
  isOperatorSessionAssured(session) && Boolean(session?.data.role?.[capability as keyof Session['data']['role']])

// Cached session permissions are used only for UI hints. Authorization paths below
// re-read the current role so revocation takes effect immediately.
export const permissions = {
  canManagePeople: assuredPermission('canManagePeople'),
  canManageRoles: assuredPermission('canManageRoles'),
  canManageSportsbook: assuredPermission('canManageSportsbook'),
  canTrade: assuredPermission('canTrade'),
  canManageRisk: assuredPermission('canManageRisk'),
  canManageCompliance: assuredPermission('canManageCompliance'),
  canManageAml: assuredPermission('canManageAml'),
  canManageMarketing: assuredPermission('canManageMarketing'),
  canManageFinance: assuredPermission('canManageFinance'),
  canManageIntegrations: assuredPermission('canManageIntegrations'),
  canApproveSensitiveActions: assuredPermission('canApproveSensitiveActions'),
  canReadAudit: assuredPermission('canReadAudit'),
}

export const rules = {
  sameTenant: ({ session }: AccessArgs) =>
    session?.data.tenant?.id ? { tenant: { id: { equals: session.data.tenant.id } } } : false,
  canReadPeople: async (args: AccessArgs) => {
    const { session } = args
    if (!session) return false
    const user = await currentUser(args)
    if (isOperatorSessionAssured(session) && user?.tenantId && user.role?.canSeeOtherPeople) {
      return { OR: [{ id: { equals: session.itemId } }, { tenant: { id: { equals: user.tenantId } } }] }
    }
    return { id: { equals: session.itemId } }
  },
  canUpdatePeople: async (args: AccessArgs) => {
    const { session } = args
    if (!session) return false
    const user = await currentUser(args)
    if (isOperatorSessionAssured(session) && user?.tenantId && user.role?.canEditOtherPeople) {
      return { OR: [{ id: { equals: session.itemId } }, { tenant: { id: { equals: user.tenantId } } }] }
    }
    return { id: { equals: session.itemId } }
  },
  canDeletePeople: async (args: AccessArgs) => {
    const { session } = args
    if (!session || !isOperatorSessionAssured(session)) return false
    const user = await currentUser(args)
    if (!user?.tenantId || !user.role?.canManagePeople) return false
    return { AND: [{ tenant: { id: { equals: user.tenantId } } }, { id: { not: { equals: session.itemId } } }] }
  },
}
