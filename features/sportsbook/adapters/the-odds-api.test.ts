import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fetchOdds, normaliseOdds } from './the-odds-api'

// Invented fixture, for tests only.
const body = [{ id: 'e1', sport_key: 'soccer_epl', commence_time: '2027-01-01T15:00:00Z', home_team: 'A', away_team: 'B',
  bookmakers: [{ key: 'bk', markets: [{ key: 'h2h', last_update: 't', outcomes: [{ name: 'A', price: 2.5 }, { name: 'B', price: 1 }] }] }] }]

test('normalises and drops invalid prices', () => {
  const out = normaliseOdds(body)
  assert.equal(out.length, 1)
  assert.equal(out[0].decimalOdds, 2.5)
  assert.throws(() => normaliseOdds({}), /BAD_PROVIDER_PAYLOAD/)
})

test('handles missing key and rate limit', async () => {
  await assert.rejects(fetchOdds('soccer_epl', ''), /KEY_MISSING/)
  const limited = (async () => new Response('', { status: 429 })) as typeof fetch
  await assert.rejects(fetchOdds('soccer_epl', 'k', limited), /HTTP_429/)
})
