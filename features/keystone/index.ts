import { createAuth } from "@keystone-6/auth";
import { config } from "@keystone-6/core";
import "dotenv/config";
import { models } from "./models";
import { withCreateAwareUi, withDeleteAwareUi, withItemViewAwareUi } from "./ui-create-access";
import { statelessSessions } from "@keystone-6/core/session";
import { extendGraphqlSchema } from "./mutations";
import { extendSportsbookPrismaSchema } from "./prisma-contract";
import { tenantScopedPrisma } from './tenant-scope';
import { bootstrapOperatorIdentity } from './identity-bootstrap';
import { pooledDatabaseUrl } from './database-url';
import { withMcpBearerSessions } from './mcp-oauth/session';
import { bearerToken, digestToken, isMcpAccessToken } from './mcp-oauth/core';

const databaseURL=process.env.DATABASE_URL
if(!databaseURL)throw new Error('DATABASE_URL is required')
// SESSION_SECRET signs sessions, MCP tokens and consent tickets: required (32+) everywhere, no built-in fallback.
function requiredEnv(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is required`)
  return value
}
const sessionSecret = requiredEnv("SESSION_SECRET")
if (sessionSecret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters long')

const sessionConfig = {
  maxAge: 60 * 60 * 24 * 30,
  secret: sessionSecret,
};

/**
 * Stateless sessions carry their issuance time so a completed password reset
 * (User.passwordResetRedeemedAt) revokes every session — including elevated MFA
 * sessions — that was sealed before the reset.
 */
// An MCP OAuth bearer token becomes the session of the person who approved it; cookies go to the wrapped strategy.
const cookieSession = statelessSessions(sessionConfig);
const baseSession = withMcpBearerSessions(cookieSession);
const sessionStrategy: typeof baseSession = {
  ...baseSession,
  async start(args) {
    return baseSession.start({ ...args, data: { ...(args.data as any), issuedAt: Date.now() } });
  },
  async get(args) {
    const session: any = await baseSession.get(args);
    if (!session?.itemId) return session;
    // Pre-tenant bootstrap read of the sealed user's row only (works under non-bypass row-level security).
    const user = await bootstrapOperatorIdentity((args.context as any).prisma, String(session.itemId));
    if (!user) return undefined;
    const resetAt = user.passwordResetRedeemedAt ? new Date(user.passwordResetRedeemedAt).getTime() : 0;
    // An MCP token is not a cookie: it carries no issue time and is revoked from Connected apps.
    if (!session.mcp && resetAt && !(Number(session.issuedAt) > resetAt)) return undefined;
    return session;
  },
};

/**
 * The tenant of the operator whose signed session cookie accompanies this request, resolved through the narrow
 * bootstrap boundary (no global user discovery). Request handlers run the rest of the request in this tenant's scope.
 */
export async function operatorSessionTenant(req: any, prisma: any): Promise<string | null> {
  let session: any = null;
  const bearer = bearerToken(req?.headers?.authorization);
  if (isMcpAccessToken(bearer)) {
    // The token row has no tenant of its own; it names the approving user, whose tenant scopes the request.
    // The real session lookup (revoked, expired, suspended app) still runs inside that scope.
    const row = await prisma.oAuthToken.findUnique({ where: { token: digestToken(bearer) }, select: { userId: true } }).catch(() => null);
    session = row?.userId ? { itemId: String(row.userId), issuedAt: Number.MAX_SAFE_INTEGER } : null;
  } else {
    session = await cookieSession.get({ context: { req } as any });
  }
  if (!session?.itemId) return null;
  const user = await bootstrapOperatorIdentity(prisma, String(session.itemId));
  const resetAt = user?.passwordResetRedeemedAt ? new Date(user.passwordResetRedeemedAt).getTime() : 0;
  if (!user || (resetAt && !(Number(session.issuedAt) > resetAt))) return null;
  return user.tenantId;
}

const { withAuth } = createAuth({
  listKey: "User",
  identityField: "email",
  secretField: "password",
  sessionData: `
    name
    email
    tenant { id }
    role {
      id
      name
      canSeeOtherPeople
      canEditOtherPeople
      canManagePeople
      canManageRoles
      canAccessDashboard
      canManageSportsbook
      canTrade
      canManageRisk
      canManageCompliance
      canManageAml
      canManageMarketing
      canReadOperations
      canManageFinance
      canManageIntegrations
      canApproveSensitiveActions
      canReadAudit
    }
  `,
});

export default withAuth(
  config({
    db: {
      provider: "postgresql",
      url: pooledDatabaseUrl(databaseURL, 'web')!,
      extendPrismaSchema: extendSportsbookPrismaSchema,
      extendPrismaClient: (client) => tenantScopedPrisma(client),
    },
    lists: withItemViewAwareUi(withDeleteAwareUi(withCreateAwareUi(models))),
    ui: {
      isAccessAllowed: ({ session }) => session?.data.role?.canAccessDashboard ?? false,
    },
    session: sessionStrategy,
    graphql: {
      extendGraphqlSchema,
    },
  })
);