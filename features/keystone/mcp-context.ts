import { keystoneContext } from './context'
import { operatorSessionTenant } from './index'
import { runWithTenantScope } from './tenant-scope'

/**
 * The Keystone context the MCP OAuth kit runs on. Sportsbook rows are tenant-isolated (row-level security), so
 * resolving a session (which reads the signed-in user's own row) must happen inside that user's tenant scope, exactly
 * as /api/graphql does. Everything else on the context is passed through unchanged.
 */
export const mcpKeystoneContext: typeof keystoneContext = new Proxy(keystoneContext, {
  get(target, property, receiver) {
    if (property !== 'withRequest') return Reflect.get(target, property, receiver)
    return async (req: any, res?: any) => {
      const tenantId = await operatorSessionTenant(req, target.prisma).catch(() => null)
      return runWithTenantScope(tenantId, () => (target as any).withRequest(req, res))
    }
  },
})
