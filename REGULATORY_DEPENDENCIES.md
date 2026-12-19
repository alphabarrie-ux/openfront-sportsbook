# LionBet regulatory dependencies register (draft for legal review)
Date: 19 Dec 2026. Not legal advice. "Verified" means checked against a source during this project; everything else needs your lawyer or an official check.

| # | Dependency | Status | Source / note | Blocks |
|---|---|---|---|---|
| 1 | Remote General Betting Standard (Real Event) operating licence | Pending (per your brief) | Lion Bet UK briefing, Aug 2026 | Any real-money bet |
| 2 | Gambling software licence, or a lawful way to use Openfront | **Open question, high priority** | Gambling Commission pages on gambling software and linked licences: adapting or making software may need its own licence. Ask: does LionBet's modification of Openfront, or its contractor's, need one? | Production use of the forked code |
| 3 | Personal management licences (PML) for key roles | Not tracked here | Briefing section 1 | Licence grant |
| 4 | Remote Gambling and Software Technical Standards, independent testing by an approved test house | Not started | Briefing section 3 | Go-live |
| 5 | GAMSTOP integration | **Not built.** None found in Openfront | Mandatory for GB licensees (briefing section 1) | Go-live |
| 6 | Age and identity verification provider | Not selected | Openfront has KYC models; no provider connected | Go-live |
| 7 | Payment provider approval (card, open banking) | Sandbox only. Code now refuses live keys | Provider's own gambling-merchant approval needed | Real deposits |
| 8 | Odds/data feed rights for taking bets | The Odds API terms allow commercial display, not resale of data. Whether that covers pricing real bets is unconfirmed | the-odds-api.com terms, last updated 31 Aug 2026 | Real-money pricing |
| 9 | Customer funds protection disclosure | Not built | Briefing section 1 (disclosure categories since 31 Oct 2025) | Go-live |
| 10 | Deposit limit before first deposit; financial risk checks | Openfront has limit models; flow untested | Briefing section 1 | Go-live |
| 11 | AML: MLRO, risk assessment, MLR 2017 / POCA 2002 | Models exist; no policies or sanctions screening provider | Briefing section 1 | Go-live |
| 12 | UK GDPR registration and privacy notice | Not started | Check ICO guidance | Collecting real customer data |
| 13 | Taxes and levies: General Betting Duty rises to 25% from 1 Apr 2027; Statutory Levy 1.1% of GGY | Planning only | Briefing section 2; re-verify with HMRC | Financial model |
| 14 | Security review of the fork (158 type errors, npm audit findings untriaged) | Open | Engineering task | Go-live |

## Rules enforced in code so far
- Stripe: test keys only. Authorize.net: sandbox only.
- No odds are invented: the adapter rejects bad payloads and has no sample data in production code.
