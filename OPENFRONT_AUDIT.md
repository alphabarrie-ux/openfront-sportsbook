# Openfront Sportsbook audit (first pass), 17 Dec 2026

**Recommendation: adopt as the development base, subject to the licensing question below.**

## Checked
- Commit ad8f001 (14 Dec 2026). LICENSE file and package.json: MIT. The README's "no license file" note is out of date.
- Next.js, KeystoneJS, Prisma. Existing tests: 79/79 passed.
- Present: double-entry journals, holds, settlement and corrections; models for limits, self-exclusion, AML cases, KYC checks, approvals, audit.

## Gaps and unverified
- No GAMSTOP integration found by keyword search.
- No Odds API adapter found. "Accumulator" not found; combination wagers are described in the README but not tested by me.
- npm audit reports vulnerabilities; not yet triaged.
- Not reviewed: security, database constraints, concurrency, settlement correctness, running the app.

## Regulatory dependencies (for your lawyer)
- Gambling Act 2005: manufacturing or adapting gambling software needs a Gambling Commission software licence. An operator developing for its own use may need a linked or supplementary one. Ask about this before further adaptation.
  https://www.gamblingcommission.gov.uk/licensees-and-businesses/print/what-is-gambling-software
- Remote betting operating licence: not yet issued.
- RTS testing, GAMSTOP, payment provider approval, data redistribution rights.

## LionBet changes (branch lionbet/dev)
- Stripe accepts test keys only; Authorize.net is sandbox only. Live payments on other routes (e.g. retail cage) are not covered.
