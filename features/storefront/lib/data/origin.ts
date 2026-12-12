import { headers } from 'next/headers'

/** The storefront's public origin: PUBLIC_APP_URL when the deployment sets it, else the host being served. */
export async function storefrontOrigin() {
  const configured = process.env.PUBLIC_APP_URL
  if (configured) { try { return new URL(configured).origin } catch {} }
  // APP_URL, else the Host this request arrived on; X-Forwarded-* is never read.
  const { originFromHeaders } = await import('@/features/keystone/mcp-oauth/core')
  return originFromHeaders(await headers()) ?? 'http://localhost'
}
