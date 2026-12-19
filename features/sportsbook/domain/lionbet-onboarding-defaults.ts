// LionBet: UK defaults applied when an operator is first set up (applySportsbookOnboarding).
// Kept in one place so tests can pin them. Changing any of these is a product and compliance decision.
//
// - Locale: British English.
// - Bet types: singles, accumulators (PARLAY, settled under UK rules) and each-way only. No US-style
//   teasers, round robins or "system" bets until UK full-cover bets (Trixie, Yankee, Lucky 15) are built.
// - Cash-out: OFF. The current valuation is a placeholder (flat share of stake, ignores current odds),
//   so it must not be offered to customers until price-based valuation exists.
// - Partial acceptance: OFF, so a customer is never surprised by a bet accepted at a lower stake.
// - Retail cage (cash at the counter) deposits: onboarding never creates the `manual` payment connection
//   that switches them on; LionBet launches online-only.

export const LIONBET_DEFAULT_LOCALE = 'en-GB'

export const LIONBET_WAGER_STRUCTURES = ['STRAIGHT', 'PARLAY', 'EACH_WAY'] as const

/** Value of the tenant `houseRules` config created at onboarding. */
export const LIONBET_HOUSE_RULES_CONFIG = Object.freeze({
  straightFixedOdds: true,
  inPlay: true,
  parlay: true,
  system: false,
  roundRobin: false,
  teaser: false,
  eachWay: true,
  cashOut: false,
  partialAcceptance: false,
})

/** Rules of the default `house-rules` HouseRuleVersion created at onboarding. */
export function lionbetDefaultHouseRules(currencyExponent: number) {
  return {
    structures: [...LIONBET_WAGER_STRUCTURES],
    cashOut: false,
    deadHeat: true,
    push: true,
    void: true,
    partialAcceptance: false,
    taxPolicy: 'NONE',
    currencyExponent: Number(currencyExponent),
  }
}

/** Feature flags created at onboarding and whether each starts enabled. */
export const LIONBET_ONBOARDING_FEATURE_FLAGS = [
  { key: 'wagering.full-structures', description: 'Accumulator and each-way wagers', enabled: true },
  { key: 'wagering.cashout', description: 'Customer cash-out offers (off until price-based valuation is built)', enabled: false },
  { key: 'wagering.promotions', description: 'Restricted-value promotions', enabled: true },
] as const
