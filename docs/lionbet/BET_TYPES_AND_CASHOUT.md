# Bet types and cash-out: what Openfront actually does (19 Dec 2026)

Checked by reading `features/sportsbook/domain/combination.ts`, `customer/combination-wagering.ts`,
`customer/cashout.ts` and `domain/cashout-economics.ts`. Accumulator behaviour is pinned by
`features/sportsbook/domain/lionbet-bet-types.test.ts` (8 tests).

## Accumulators: confirmed
- Called `PARLAY` in the code. 2 to 12 legs.
- Odds are multiplied as exact fractions, so there is no rounding drift (1.1 x 1.1 x 1.1 = 1.331 exactly).
- Settlement follows UK practice: a void leg drops out and the rest stands; one losing leg loses the bet;
  a dead-heat leg pays at the reduced factor.
- Two selections from the same event are refused unless staff have approved that market pair (correlation rule).
- Payouts round down to the penny.

## Gaps against UK norms (decisions needed)
| # | What UK customers expect | What the code does | Suggested fix |
|---|---|---|---|
| 1 | Full-cover bets: Patent, Trixie, Yankee, Lucky 15/31/63, Canadian, Heinz | `SYSTEM` takes one size only (a 3-leg system is 3 doubles, no treble). No named bets | Add full-cover structures as a set of sizes, with UK names |
| 2 | Stake is per line (a £1 Yankee costs £11) | Stake is a total split across lines, with odd pennies on the first lines | Change to unit stake per line, or show the split very clearly |
| 3 | Each-way doubles and accumulators (common in racing) | Each-way is singles only | Add each-way multiples |
| 4 | Each-way £5 means £10 total | £10 entered means £5 win + £5 place | Same as item 2 |
| 5 | Rule 4 deductions when a horse is withdrawn | Not found anywhere in the code | Needed before taking racing bets |
| 6 | Place terms set per race (places paid, fraction) | Fraction defaults to 1/4 if not given | Make place terms required on racing markets |

## Cash-out: exists, but the value is a placeholder
- Full and partial cash-out (10% to 100% of the bet), offers expire after 20 seconds, acceptance is
  idempotent, and every offer and acceptance is audited.
- Blocked when any market is suspended or has `cashOutEnabled` off, when there is no open price, for
  bonus bets, and for settled bets.
- **The offer ignores current odds.** It is always 85% of the stake being cashed out, capped at that part's
  potential return. The code labels this a house placeholder until a proper pricing service exists.
  Example: an acca with three of four legs already won would still be offered 85% of the stake.
- **Stops once any leg's event ends.** Cash-out is allowed while every event is scheduled (before its start
  time) or marked live, and refused once any event has ended, or has passed its start time without staff marking
  it live. So an accumulator can't be cashed out after its first leg finishes, which is when UK customers most
  expect to use it.

Recommendation: keep `cashOutEnabled` off on all markets until a fair, price-based valuation is built and
signed off. A fixed 85%-of-stake offer could look unfair to customers and to the Gambling Commission.
