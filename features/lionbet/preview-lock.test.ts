import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { constantTimeEqual, isPreviewPublicPath, previewAllowed, previewToken } from './preview-lock'

const env = { PREVIEW_PASSWORD: 'team-pass-123', SESSION_SECRET: 'x'.repeat(40) }

test('preview lock: off when PREVIEW_PASSWORD is not set', async () => {
  assert.equal(await previewAllowed('/', undefined, { SESSION_SECRET: env.SESSION_SECRET }), true)
  assert.equal(await previewAllowed('/api/graphql', undefined, { PREVIEW_PASSWORD: '  ', SESSION_SECRET: env.SESSION_SECRET }), true)
})

test('preview lock: pages and APIs closed without the cookie', async () => {
  for (const path of ['/', '/sports', '/betslip', '/account/auth', '/dashboard', '/dashboard/platform/roles', '/api/graphql', '/api/sportsbook/quote', '/api/metrics', '/api/webhooks/x'])
    assert.equal(await previewAllowed(path, undefined, env), false, path)
})

test('preview lock: coming-soon, unlock, health checks and static files stay open', async () => {
  for (const path of ['/coming-soon', '/api/preview-unlock', '/api/health', '/api/ready', '/_next/static/a.js', '/icons/icon-192.png', '/favicon.ico', '/robots.txt'])
    assert.equal(await previewAllowed(path, undefined, env), true, path)
  assert.equal(isPreviewPublicPath('/coming-soon-other'), false)
  assert.equal(isPreviewPublicPath('/api/healthz'), false)
})

test('preview lock: only the right cookie opens the site, and it never contains the password', async () => {
  const token = await previewToken(env.SESSION_SECRET, env.PREVIEW_PASSWORD)
  assert.match(token, /^[0-9a-f]{64}$/)
  assert.ok(!token.includes(env.PREVIEW_PASSWORD))
  assert.equal(await previewAllowed('/', token, env), true)
  assert.equal(await previewAllowed('/', token.replace(/.$/, (c) => (c === '0' ? '1' : '0')), env), false)
  assert.equal(await previewAllowed('/', env.PREVIEW_PASSWORD, env), false)
  // Changing the password signs everyone out.
  assert.equal(await previewAllowed('/', token, { ...env, PREVIEW_PASSWORD: 'new-pass' }), false)
})

test('preview lock: fails closed if SESSION_SECRET is missing', async () => {
  await assert.rejects(() => previewAllowed('/', 'anything', { PREVIEW_PASSWORD: 'p' }), /SESSION_SECRET/)
})

test('constantTimeEqual', () => {
  assert.equal(constantTimeEqual('abc', 'abc'), true)
  assert.equal(constantTimeEqual('abc', 'abd'), false)
  assert.equal(constantTimeEqual('abc', 'abcd'), false)
})

test('proxy runs the lock on API routes too, before anything else', () => {
  const proxy = readFileSync(join(__dirname, '../../proxy.ts'), 'utf8')
  assert.match(proxy, /"\/api\/:path\*"/)
  assert.ok(proxy.indexOf('previewAllowed(') < proxy.indexOf('getAuthenticatedUser(request)'), 'lock checked before auth')
})

test('coming-soon page does not invite betting and is not indexed', () => {
  const page = readFileSync(join(__dirname, '../../app/coming-soon/page.tsx'), 'utf8')
  assert.match(page, /not yet licensed and does not accept customers or bets/)
  assert.match(page, /index: false/)
  assert.ok(!/odds|bonus|free bet|sign up/i.test(page.replace(/\/\/.*$/gm, '')), 'no betting promotion')
})
