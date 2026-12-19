import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { ageLine, HELPLINE_NUMBER } from './components/safer-gambling'

// Runs the real public/sw.js in a sandbox with fake browser objects.
function loadServiceWorker() {
  const listeners: Record<string, (event: any) => void> = {}
  const cached = new Map<string, string>()
  const opened: string[] = []
  const network: string[] = []
  const caches = {
    open: async (name: string) => { opened.push(name); return { addAll: async (urls: string[]) => urls.forEach(u => cached.set(u, `cached:${u}`)) } },
    keys: async () => [...new Set(opened)],
    delete: async () => true,
    match: async (request: any) => cached.get(typeof request === 'string' ? request : new URL(request.url).pathname),
  }
  const sandbox: any = {
    self: { addEventListener: (type: string, fn: any) => { listeners[type] = fn }, location: { origin: 'https://lionbet.test' }, skipWaiting: async () => {}, clients: { claim: async () => {} } },
    caches, URL, Promise,
    fetch: async (request: any) => { network.push(request.url); if (request.offline) throw new Error('offline'); return `network:${request.url}` },
  }
  vm.runInNewContext(readFileSync(path.join(process.cwd(), 'public', 'sw.js'), 'utf8'), sandbox)
  const fire = async (request: any) => {
    let responded: Promise<unknown> | undefined
    listeners.fetch({ request: { method: 'GET', mode: 'cors', ...request }, respondWith: (p: Promise<unknown>) => { responded = p } })
    return responded === undefined ? 'BROWSER_DEFAULT' : await responded
  }
  return { listeners, cached, network, fire }
}

test('service worker precaches only the offline page and icons', async () => {
  const sw = loadServiceWorker()
  let done: Promise<unknown> = Promise.resolve()
  sw.listeners.install({ waitUntil: (p: Promise<unknown>) => { done = p } })
  await done
  assert.deepEqual([...sw.cached.keys()].sort(), ['/favicon.svg', '/icons/icon-192.png', '/icons/icon-512.png', '/offline.html'])
})

test('service worker never answers API, GraphQL, odds or bet requests from cache', async () => {
  const sw = loadServiceWorker()
  for (const url of ['/api/graphql', '/api/customer/betslip', '/api/customer/wallet', '/events/abc', '/_next/data/x.json']) {
    assert.equal(await sw.fire({ url: `https://lionbet.test${url}` }), 'BROWSER_DEFAULT', url)
  }
  assert.equal(await sw.fire({ url: 'https://lionbet.test/api/graphql', method: 'POST' }), 'BROWSER_DEFAULT')
  assert.equal(await sw.fire({ url: 'https://api.the-odds-api.com/v4/sports' }), 'BROWSER_DEFAULT')
})

test('page loads go to the network, and fall back to the offline page only when it fails', async () => {
  const sw = loadServiceWorker()
  sw.cached.set('/offline.html', 'cached:/offline.html')
  assert.equal(await sw.fire({ url: 'https://lionbet.test/sports', mode: 'navigate' }), 'network:https://lionbet.test/sports')
  assert.equal(await sw.fire({ url: 'https://lionbet.test/sports', mode: 'navigate', offline: true }), 'cached:/offline.html')
})

test('UK age and helpline line: never below 18, UK helpline, no US number', () => {
  assert.equal(ageLine(), `18+. Gambling problem? Call the National Gambling Helpline free on ${HELPLINE_NUMBER}.`)
  assert.match(ageLine(16), /^18\+/)
  assert.match(ageLine(21), /^21\+/)
  assert.doesNotMatch(ageLine(), /1-800|GAMBLER/)
})

import { installMode } from './components/install-mode'

const IPHONE_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const IPHONE_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1'
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'

test('install help: browser prompt where offered, iPhone steps in Safari only, nothing once installed or dismissed', () => {
  const base = { standalone: false, hasPrompt: false, dismissed: false }
  assert.equal(installMode({ ...base, userAgent: ANDROID, hasPrompt: true }), 'prompt')
  assert.equal(installMode({ ...base, userAgent: ANDROID }), null)
  assert.equal(installMode({ ...base, userAgent: IPHONE_SAFARI }), 'ios')
  assert.equal(installMode({ ...base, userAgent: IPHONE_CHROME }), null)
  assert.equal(installMode({ ...base, userAgent: IPHONE_SAFARI, standalone: true }), null)
  assert.equal(installMode({ ...base, userAgent: ANDROID, hasPrompt: true, dismissed: true }), null)
})
