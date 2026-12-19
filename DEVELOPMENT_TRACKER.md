# LionBet development tracker (19 Dec 2026)

## Completed (tested where stated)
- Openfront first-pass audit: MIT licence, 79/79 existing tests passed. See OPENFRONT_AUDIT.md.
- Real-money lock: Stripe test keys only, Authorize.net sandbox only. 1 test.
- Navy and gold theme, plus homepage banner saying the site is unlicensed. Not viewed on screen.
- The Odds API adapter: normalises h2h odds, rejects bad payloads, handles missing key and HTTP 429. 2 tests. Not run against the live service.
- Regulatory dependencies register (REGULATORY_DEPENDENCIES.md).
- Test result: 82/82 passing on branch lionbet/dev (Openfront commit ad8f001).

## In progress
- Handoff to Claude Code (CLAUDE_CODE_HANDOFF.md). Waiting on you: GitHub fork and Claude plan.

## Outstanding
- Run the app with PostgreSQL and review it on mobile and desktop.
- Lion-head logo; store name set to LionBet.
- Connect the odds adapter to the catalogue; scheduler, freshness and provider health checks, fallback provider.
- Providers B and C (UK Odds API, Odds-API.io) not yet investigated.
- Accumulators: not confirmed in Openfront. Cash-out: not confirmed.
- GAMSTOP, age/ID verification provider, sanctions screening.
- Admin roles check against the seven required roles.
- Security review, performance and mobile tests, deployment and environment separation.
- Remaining documents from your list (architecture, schema, API, security, testing, deployment and others).

## Blocked
- Anything real-money: operating licence pending, software licensing question open (register item 2).
- Live odds testing: needs your own API key.

## Known defects
- 158 TypeScript errors in the base code (none in files I changed). Untriaged.
- npm audit reports vulnerabilities. Untriaged.
- Live payment routes beyond Stripe and Authorize.net, such as retail cage, are not covered by the lock.
