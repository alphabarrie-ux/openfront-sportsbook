import { mcpKeystoneContext as keystoneContext } from '@/features/keystone/mcp-context'
import { preflight } from '@/features/keystone/mcp-oauth/http'
import { tokenPOST } from '@/features/keystone/mcp-oauth/routes'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  return tokenPOST(keystoneContext, request)
}

export function OPTIONS() {
  return preflight()
}
