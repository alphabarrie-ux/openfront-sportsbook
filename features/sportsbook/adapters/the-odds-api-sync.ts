import { fetchOdds, type FeedPrice } from './the-odds-api'
import { providerInstallationRevision } from './installation-revision'
import { evidenceHash } from '../domain/engine'

/**
 * Pull-based price sync from The Odds API into the canonical price pipeline.
 *
 * Runs only when staff trigger it (AGENTS.md: no cron or worker services). Each changed price is written as a
 * RawEnvelope + InboxMessage and passed through the same normalizer as signed provider webhooks, so sequence
 * checks, quarantine and market suspension behave exactly as for any other feed.
 *
 * Never invents odds: a price is taken verbatim from the one bookmaker named in the connection's config, and only
 * for selections staff have mapped (ProviderEntityMapping APPROVED). Unmapped outcomes are reported, never created.
 */

export const THE_ODDS_API_ADAPTER_ID = 'the-odds-api'
export const THE_ODDS_API_ENVELOPE_SCHEMA = 'the-odds-api.v1'
export const SELECTION_ENTITY_TYPE = 'selection'
const DEFAULT_MAX_AGE_MS = 10 * 60_000
const BOOKMAKER_KEY = /^[a-z0-9_]{1,64}$/
const SPORT_KEY = /^[a-z0-9_]{1,64}$/

/** Stable external id for one outcome: event, market and outcome name (plus line when the market has one). */
export const externalSelectionId = (p: Pick<FeedPrice, 'externalEventId' | 'market' | 'selection' | 'line'>) =>
  [p.externalEventId, p.market, p.selection, ...(p.line === undefined || p.line === null ? [] : [String(p.line)])].join(':')

/** configReference must be `the-odds-api:<bookmakerKey>`; there is deliberately no default bookmaker. */
export function referenceBookmaker(configReference: string | null | undefined): string | null {
  const match = /^the-odds-api:(.+)$/.exec(configReference ?? '')
  return match && BOOKMAKER_KEY.test(match[1]) ? match[1] : null
}

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/
const instant = (value: unknown) => (typeof value === 'string' && ISO_INSTANT.test(value) && !Number.isNaN(new Date(value).getTime()) ? new Date(value) : null)

/** Decimal odds as the provider sent them, as a string the canonical normalizer accepts; null if it cannot be represented exactly. */
export function canonicalOdds(value: number): string | null {
  if (!Number.isFinite(value) || value <= 1) return null
  const text = String(value)
  return /^\d{1,12}(\.\d{1,8})?$/.test(text) ? text : null
}

export type PlannedPrice = { externalSelectionId: string; decimalOdds: string; line: string; effectiveAt: string; startsAt: string }
export type SkippedPrice = { externalSelectionId: string; reason: 'OTHER_BOOKMAKER' | 'STALE' | 'STARTED' | 'BAD_TIMESTAMP' | 'BAD_ODDS' }

/** Pure: choose the reference bookmaker's prices and drop anything stale, already started or not exactly representable. */
export function planPrices(prices: FeedPrice[], bookmaker: string, now: Date, maxAgeMs = DEFAULT_MAX_AGE_MS) {
  const planned: PlannedPrice[] = [], skipped: SkippedPrice[] = []
  for (const p of prices) {
    const id = externalSelectionId(p)
    if (p.bookmaker !== bookmaker) { skipped.push({ externalSelectionId: id, reason: 'OTHER_BOOKMAKER' }); continue }
    const updated = instant(p.updatedAt), starts = instant(p.startsAt)
    if (!updated || !starts || updated.getTime() > now.getTime() + 60_000) { skipped.push({ externalSelectionId: id, reason: 'BAD_TIMESTAMP' }); continue }
    if (starts.getTime() <= now.getTime()) { skipped.push({ externalSelectionId: id, reason: 'STARTED' }); continue }
    if (now.getTime() - updated.getTime() > maxAgeMs) { skipped.push({ externalSelectionId: id, reason: 'STALE' }); continue }
    const odds = canonicalOdds(p.decimalOdds)
    if (!odds) { skipped.push({ externalSelectionId: id, reason: 'BAD_ODDS' }); continue }
    planned.push({ externalSelectionId: id, decimalOdds: odds, line: p.line === undefined || p.line === null ? '' : String(p.line), effectiveAt: p.updatedAt, startsAt: p.startsAt })
  }
  return { planned, skipped }
}

export type SyncSummary = {
  status: 'HEALTHY' | 'DEGRADED' | 'DOWN'
  fetched: number; applied: number; unchanged: number; duplicate: number; quarantined: number; failed: number
  unmapped: string[]; skipped: Record<string, number>; creditsRemaining: string | null; error?: string
}

type Normalize = (tx: any, job: { id: string; tenantId: string; type: string; rawEnvelopeId: string }) => Promise<{ action: string; targetType: string; targetId: string; details: Record<string, unknown> }>
type Audit = (tx: any, tenantId: string, actorId: string, action: string, targetType: string, targetId: string, reason: string, payload: unknown) => Promise<unknown>
export type SyncDeps = { normalize: Normalize; appendAudit: Audit; fetchImpl?: typeof fetch; apiKey?: string; now?: () => Date; maxAgeMs?: number }

/** Staff-triggered sync of one sport for one installed The Odds API connection. */
export async function syncTheOddsApi(prisma: any, opts: { tenantId: string; connectionId: string; sport: string; actorId: string }, deps: SyncDeps): Promise<SyncSummary> {
  const { tenantId, connectionId, sport, actorId } = opts
  if (!SPORT_KEY.test(sport)) throw new Error('INVALID_SPORT_KEY')
  const connection = await prisma.providerConnection.findFirst({ where: { id: connectionId, tenantId, adapterId: THE_ODDS_API_ADAPTER_ID, status: { in: ['ACTIVE', 'DEGRADED'] } } })
  if (!connection || String((connection.capabilities as any)?.kind ?? '') !== 'sports') throw new Error('ODDS_CONNECTION_NOT_ADMITTED')
  const bookmaker = referenceBookmaker(connection.configReference)
  if (!bookmaker) throw new Error('ODDS_REFERENCE_BOOKMAKER_NOT_CONFIGURED')

  const now = (deps.now ?? (() => new Date()))
  const summary: SyncSummary = { status: 'HEALTHY', fetched: 0, applied: 0, unchanged: 0, duplicate: 0, quarantined: 0, failed: 0, unmapped: [], skipped: {}, creditsRemaining: null }
  const started = Date.now()
  let prices: FeedPrice[]
  try {
    const result = await fetchOdds(sport, deps.apiKey ?? process.env.THE_ODDS_API_KEY, deps.fetchImpl ?? fetch)
    prices = result.prices; summary.creditsRemaining = result.creditsRemaining
  } catch (error) {
    summary.status = 'DOWN'; summary.error = error instanceof Error ? error.message : 'FETCH_FAILED'
    await recordHealth(prisma, tenantId, connection.id, summary, Date.now() - started, sport, now())
    return summary
  }
  const latencyMs = Date.now() - started
  summary.fetched = prices.length
  const { planned, skipped } = planPrices(prices, bookmaker, now(), deps.maxAgeMs)
  for (const s of skipped) summary.skipped[s.reason] = (summary.skipped[s.reason] ?? 0) + 1

  const mappings: Array<{ externalId: string; canonicalId: string }> = planned.length ? await prisma.providerEntityMapping.findMany({
    where: { tenantId, providerConnectionId: connection.id, entityType: SELECTION_ENTITY_TYPE, canonicalType: 'Selection', status: 'APPROVED', externalId: { in: planned.map(p => p.externalSelectionId) } },
  }) : []
  const selectionFor = new Map(mappings.map(m => [m.externalId, m.canonicalId]))
  const revision = providerInstallationRevision(connection)

  for (const price of planned) {
    const selectionId = selectionFor.get(price.externalSelectionId)
    if (!selectionId) { summary.unmapped.push(price.externalSelectionId); continue }
    try {
      const outcome: 'applied' | 'unchanged' | 'duplicate' | 'quarantined' = await prisma.$transaction(async (tx: any) => {
        // Same lock the normalizer takes, held from the sequence read through the append, so the next sequence is exact.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`price:${tenantId}:${selectionId}`}))`
        const latest = await tx.priceSnapshot.findFirst({ where: { tenantId, selectionId }, orderBy: { receivedAt: 'desc' } })
        if (latest && latest.providerConnectionId === connection.id && latest.decimalOdds === price.decimalOdds && (latest.line ?? '') === price.line) return 'unchanged' as const
        const messageKey = `${connection.id}:${price.externalSelectionId}:${price.effectiveAt}`
        if (await tx.inboxMessage.findFirst({ where: { tenantId, messageKey } })) return 'duplicate' as const
        const previous = latest && /^\d{1,30}$/.test(latest.sequence) ? BigInt(latest.sequence) : 0n
        const event = { id: messageKey, type: 'sports.price.v1', occurredAt: price.effectiveAt, payload: { selectionId, sequence: String(previous + 1n), decimalOdds: price.decimalOdds, line: price.line, effectiveAt: price.effectiveAt, source: { bookmaker, externalSelectionId: price.externalSelectionId } } }
        const envelope = await tx.rawEnvelope.create({ data: { tenantId, providerConnectionId: connection.id, direction: 'INBOUND', externalId: messageKey, schemaVersion: THE_ODDS_API_ENVELOPE_SCHEMA, installationRevision: revision, payload: event, payloadHash: evidenceHash(event), receivedAt: now() } })
        const inbox = await tx.inboxMessage.create({ data: { tenantId, rawEnvelopeId: envelope.id, messageKey, type: event.type, status: 'PROCESSING', attempts: 1, availableAt: now() } })
        const result = await deps.normalize(tx, { id: inbox.id, tenantId, type: event.type, rawEnvelopeId: envelope.id })
        await deps.appendAudit(tx, tenantId, actorId, result.action, result.targetType, result.targetId, 'ODDS_FEED_SYNC', { inboxMessageId: inbox.id, rawEnvelopeId: envelope.id, ...result.details })
        await tx.inboxMessage.update({ where: { id: inbox.id }, data: { status: 'COMPLETED' } })
        return result.action === 'sports.price_normalized' ? 'applied' as const : result.action.includes('quarantine') ? 'quarantined' as const : 'duplicate' as const
      }, { isolationLevel: 'Serializable' })
      summary[outcome]++
    } catch {
      summary.failed++
    }
  }
  if (summary.failed || summary.quarantined || summary.unmapped.length) summary.status = 'DEGRADED'
  await recordHealth(prisma, tenantId, connection.id, summary, latencyMs, sport, now())
  return summary
}

async function recordHealth(prisma: any, tenantId: string, connectionId: string, summary: SyncSummary, latencyMs: number, sport: string, checkedAt: Date) {
  const attempted = summary.applied + summary.failed + summary.quarantined
  await prisma.providerHealthSample.create({ data: {
    tenantId, providerConnectionId: connectionId, capability: 'sports', status: summary.status, latencyMs,
    errorRateBasisPoints: attempted ? Math.round((summary.failed + summary.quarantined) * 10_000 / attempted) : 0,
    checkedAt, details: { sport, ...summary, unmapped: summary.unmapped.slice(0, 50), unmappedCount: summary.unmapped.length },
  } })
}
