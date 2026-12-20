// LionBet pre-launch preview lock.
//
// While PREVIEW_PASSWORD is set, the whole site (pages and API) is closed to the public: visitors see /coming-soon,
// and only people who enter the team password get in. Remove PREVIEW_PASSWORD on launch day to open the site.
// LionBet must not take bets or advertise betting to the public until it holds a Gambling Commission operating
// licence, so this lock stays on until then.
//
// The cookie holds an HMAC of the password (keyed with SESSION_SECRET), never the password itself. Changing the
// password or the session secret signs everyone out of the preview.

export const PREVIEW_COOKIE = 'lionbet_preview'
export const PREVIEW_COOKIE_MAX_AGE = 60 * 60 * 24 * 30 // 30 days

export function previewPassword(env: Record<string, string | undefined> = process.env): string | null {
  const value = env.PREVIEW_PASSWORD?.trim()
  return value ? value : null
}

/** Paths that stay reachable while locked: the coming-soon page, the unlock form, health checks and static files. */
export function isPreviewPublicPath(pathname: string): boolean {
  if (pathname === '/coming-soon' || pathname === '/api/preview-unlock') return true
  if (pathname === '/api/health' || pathname === '/api/ready') return true // Render health checks
  if (pathname === '/robots.txt' || pathname === '/favicon.ico' || pathname === '/favicon.svg' || pathname === '/apple-icon.png') return true
  if (pathname === '/manifest.webmanifest' || pathname === '/sw.js' || pathname === '/offline.html') return true
  if (pathname.startsWith('/_next/') || pathname.startsWith('/icons/')) return true
  return false
}

const encoder = new TextEncoder()

/** HMAC-SHA256(secret, "lionbet-preview:" + password) as hex. Uses Web Crypto so it runs in the proxy and in routes. */
export async function previewToken(secret: string, password: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(`lionbet-preview:${password}`))
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** Compares two strings in time that does not depend on where they first differ. */
export function constantTimeEqual(a: string, b: string): boolean {
  const left = encoder.encode(a), right = encoder.encode(b)
  let diff = left.length ^ right.length
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) diff |= (left[i] ?? 0) ^ (right[i] ?? 0)
  return diff === 0
}

export function sessionSecret(env: Record<string, string | undefined> = process.env): string {
  const secret = env.SESSION_SECRET
  if (!secret || secret.length < 32) throw new Error('SESSION_SECRET must be set (32+ characters) to use the preview lock')
  return secret
}

/** True when the request may see the site: no lock set, a public path, or a valid preview cookie. */
export async function previewAllowed(pathname: string, cookieValue: string | undefined, env: Record<string, string | undefined> = process.env): Promise<boolean> {
  const password = previewPassword(env)
  if (!password || isPreviewPublicPath(pathname)) return true
  if (!cookieValue) return false
  return constantTimeEqual(cookieValue, await previewToken(sessionSecret(env), password))
}
