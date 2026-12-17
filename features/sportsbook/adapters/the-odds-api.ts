// Provider-neutral shape, so another odds supplier only needs its own adapter.
export interface FeedPrice { externalEventId: string; sport: string; startsAt: string; home: string; away: string; bookmaker: string; market: string; selection: string; line?: number; decimalOdds: number; updatedAt: string }

export function normaliseOdds(body: unknown): FeedPrice[] {
  if (!Array.isArray(body)) throw new Error('BAD_PROVIDER_PAYLOAD')
  return body.flatMap((e: any) => (e.bookmakers ?? []).flatMap((b: any) => (b.markets ?? []).flatMap((m: any) =>
    (m.outcomes ?? []).filter((o: any) => Number.isFinite(o.price) && o.price > 1).map((o: any) => ({
      externalEventId: e.id, sport: e.sport_key, startsAt: e.commence_time, home: e.home_team, away: e.away_team,
      bookmaker: b.key, market: m.key, selection: o.name, line: o.point,
      decimalOdds: o.price, updatedAt: m.last_update ?? b.last_update,
    })))))
}

export async function fetchOdds(sport: string, apiKey = process.env.THE_ODDS_API_KEY, get: typeof fetch = fetch) {
  if (!apiKey) throw new Error('ODDS_API_KEY_MISSING')
  const url = `https://api.the-odds-api.com/v4/sports/${encodeURIComponent(sport)}/odds/?regions=uk&markets=h2h&oddsFormat=decimal`
  const res = await get(url, { headers: { 'x-api-key': apiKey }, signal: AbortSignal.timeout(10_000) })
  if (!res.ok) throw new Error(`ODDS_API_HTTP_${res.status}`)
  return { prices: normaliseOdds(await res.json()), creditsRemaining: res.headers.get('x-requests-remaining') }
}
