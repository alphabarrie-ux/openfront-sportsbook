import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planPrices, referenceBookmaker, syncTheOddsApi, externalSelectionId, canonicalOdds } from './the-odds-api-sync'
import { normalizeCanonicalInTx } from './inbox-handler'
import type { FeedPrice } from './the-odds-api'

// Invented fixtures, for tests only. No real odds.
const NOW = new Date('2027-01-01T12:00:00Z')
const price = (over: Partial<FeedPrice> = {}): FeedPrice => ({ externalEventId: 'ev1', sport: 'soccer_epl', startsAt: '2027-01-01T15:00:00Z', home: 'Home FC', away: 'Away FC', bookmaker: 'refbook', market: 'h2h', selection: 'Home FC', decimalOdds: 2.5, updatedAt: '2027-01-01T11:58:00Z', ...over })

test('reference bookmaker must be configured explicitly', () => {
  assert.equal(referenceBookmaker('the-odds-api:refbook'), 'refbook')
  assert.equal(referenceBookmaker('the-odds-api:'), null)
  assert.equal(referenceBookmaker(''), null)
  assert.equal(referenceBookmaker('house:sports'), null)
})

test('odds pass through unchanged or are rejected', () => {
  assert.equal(canonicalOdds(2.5), '2.5')
  assert.equal(canonicalOdds(1), null)
  assert.equal(canonicalOdds(Number.NaN), null)
  assert.equal(canonicalOdds(1e21), null)
})

test('plan keeps only fresh, pre-start prices from the reference bookmaker', () => {
  const { planned, skipped } = planPrices([
    price(),
    price({ bookmaker: 'other' }),
    price({ selection: 'Draw', updatedAt: '2027-01-01T11:00:00Z' }),
    price({ externalEventId: 'ev2', startsAt: '2027-01-01T11:00:00Z' }),
    price({ selection: 'Away FC', updatedAt: 'yesterday' }),
  ], 'refbook', NOW)
  assert.deepEqual(planned, [{ externalSelectionId: 'ev1:h2h:Home FC', decimalOdds: '2.5', line: '', effectiveAt: '2027-01-01T11:58:00Z', startsAt: '2027-01-01T15:00:00Z' }])
  assert.deepEqual(skipped.map(s => s.reason).sort(), ['BAD_TIMESTAMP', 'OTHER_BOOKMAKER', 'STALE', 'STARTED'])
  assert.equal(externalSelectionId(price({ market: 'totals', selection: 'Over', line: 2.5 })), 'ev1:totals:Over:2.5')
})

// ---- Minimal in-memory Prisma double, enough for the sync and the real canonical normalizer. ----
function fakeDb() {
  const tables: Record<string, any[]> = { providerConnection: [], providerEntityMapping: [], priceSnapshot: [], rawEnvelope: [], inboxMessage: [], providerHealthSample: [], selection: [], market: [], feedHealthSnapshot: [], tradingStatusChange: [], audit: [] }
  let n = 0
  const matches = (row: any, where: any = {}): boolean => Object.entries(where).every(([k, v]: [string, any]) => {
    if (v && typeof v === 'object' && !(v instanceof Date)) {
      if ('in' in v) return v.in.includes(row[k])
      if ('equals' in v) return row[k] === v.equals
    }
    return row[k] === v
  })
  const model = (name: string) => ({
    findFirst: async ({ where, orderBy, include }: any = {}) => {
      let rows = tables[name].filter(r => matches(r, where))
      if (orderBy?.receivedAt === 'desc') rows = [...rows].sort((a, b) => b.receivedAt - a.receivedAt || b._n - a._n)
      const row = rows[0]
      if (!row) return null
      const out = { ...row }
      if (include?.providerConnection) out.providerConnection = tables.providerConnection.find(c => c.id === row.providerConnectionId)
      if (include?.market) out.market = tables.market.find(m => m.id === row.marketId)
      return out
    },
    findMany: async ({ where }: any = {}) => tables[name].filter(r => matches(r, where)),
    create: async ({ data }: any) => { const row = { id: `${name}-${++n}`, _n: n, ...data }; tables[name].push(row); return row },
    update: async ({ where, data }: any) => { const row = tables[name].find(r => r.id === where.id); Object.assign(row, data); return row },
    updateMany: async ({ where, data }: any) => { const rows = tables[name].filter(r => matches(r, where)); rows.forEach(r => Object.assign(r, { ...data, version: (r.version ?? 1) + 1 })); return { count: rows.length } },
  })
  const db: any = Object.fromEntries(Object.keys(tables).map(t => [t, model(t)]))
  db.$executeRaw = async () => 0
  db.$queryRaw = async () => []
  db.$transaction = async (fn: any) => fn(db)
  return { db, tables }
}

function seeded(configReference = 'the-odds-api:refbook') {
  const f = fakeDb()
  f.tables.providerConnection.push({ id: 'conn1', tenantId: 't1', adapterId: 'the-odds-api', adapterVersion: '1', configReference, capabilities: { kind: 'sports' }, status: 'ACTIVE', certificationStatus: 'INTERNAL' })
  f.tables.market.push({ id: 'mkt1', tenantId: 't1', status: 'OPEN' })
  f.tables.selection.push({ id: 'sel-home', tenantId: 't1', marketId: 'mkt1' })
  f.tables.providerEntityMapping.push({ id: 'map1', tenantId: 't1', providerConnectionId: 'conn1', entityType: 'selection', externalId: 'ev1:h2h:Home FC', canonicalType: 'Selection', canonicalId: 'sel-home', status: 'APPROVED' })
  return f
}

const providerBody = (homeOdds: number) => [{ id: 'ev1', sport_key: 'soccer_epl', commence_time: '2027-01-01T15:00:00Z', home_team: 'Home FC', away_team: 'Away FC',
  bookmakers: [{ key: 'refbook', markets: [{ key: 'h2h', last_update: '2027-01-01T11:58:00Z', outcomes: [{ name: 'Home FC', price: homeOdds }, { name: 'Away FC', price: 3.1 }] }] }] }]
const fetchReturning = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status, headers: { 'x-requests-remaining': '480' } })) as typeof fetch
const deps = (fetchImpl: typeof fetch) => ({ normalize: normalizeCanonicalInTx, appendAudit: async (tx: any, ...args: unknown[]) => { await tx.audit.create({ data: { args } }) }, fetchImpl, apiKey: 'test-key', now: () => NOW })
const opts = { tenantId: 't1', connectionId: 'conn1', sport: 'soccer_epl', actorId: 'staff1' }

test('sync writes mapped prices through the real normalizer and reports unmapped ones', async () => {
  const { db, tables } = seeded()
  const summary = await syncTheOddsApi(db, opts, deps(fetchReturning(providerBody(2.5))))
  assert.equal(summary.applied, 1)
  assert.deepEqual(summary.unmapped, ['ev1:h2h:Away FC'])
  assert.equal(summary.status, 'DEGRADED')
  assert.equal(summary.creditsRemaining, '480')
  assert.equal(tables.priceSnapshot.length, 1)
  assert.deepEqual([tables.priceSnapshot[0].selectionId, tables.priceSnapshot[0].decimalOdds, tables.priceSnapshot[0].sequence], ['sel-home', '2.5', '1'])
  assert.equal(tables.inboxMessage[0].status, 'COMPLETED')
  assert.equal(tables.rawEnvelope[0].schemaVersion, 'the-odds-api.v1')
  assert.equal(tables.audit.length, 1)
  assert.equal(tables.providerHealthSample.length, 1)
  assert.equal(tables.market[0].status, 'OPEN')
})

test('an unchanged price is not re-appended; a changed one gets the next sequence', async () => {
  const { db, tables } = seeded()
  await syncTheOddsApi(db, opts, deps(fetchReturning(providerBody(2.5))))
  const again = await syncTheOddsApi(db, opts, deps(fetchReturning(providerBody(2.5))))
  assert.equal(again.unchanged, 1)
  assert.equal(tables.priceSnapshot.length, 1)
  const body = providerBody(2.6); body[0].bookmakers[0].markets[0].last_update = '2027-01-01T11:59:00Z'
  const moved = await syncTheOddsApi(db, opts, deps(fetchReturning(body)))
  assert.equal(moved.applied, 1)
  assert.deepEqual(tables.priceSnapshot.map(p => [p.sequence, p.decimalOdds]), [['1', '2.5'], ['2', '2.6']])
  assert.equal(tables.market[0].status, 'OPEN')
})

test('provider failure records DOWN health and writes no prices', async () => {
  const { db, tables } = seeded()
  const summary = await syncTheOddsApi(db, opts, deps(fetchReturning({}, 429)))
  assert.equal(summary.status, 'DOWN')
  assert.match(summary.error ?? '', /HTTP_429/)
  assert.equal(tables.priceSnapshot.length, 0)
  assert.equal(tables.providerHealthSample[0].status, 'DOWN')
})

test('refuses without a configured bookmaker or a matching installation', async () => {
  await assert.rejects(syncTheOddsApi(seeded('the-odds-api:').db, opts, deps(fetchReturning([]))), /REFERENCE_BOOKMAKER_NOT_CONFIGURED/)
  await assert.rejects(syncTheOddsApi(seeded().db, { ...opts, connectionId: 'nope' }, deps(fetchReturning([]))), /CONNECTION_NOT_ADMITTED/)
  await assert.rejects(syncTheOddsApi(seeded().db, { ...opts, sport: '../x' }, deps(fetchReturning([]))), /INVALID_SPORT_KEY/)
})
