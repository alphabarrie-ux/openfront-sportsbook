import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import {
  LIONBET_DEFAULT_LOCALE,
  LIONBET_HOUSE_RULES_CONFIG,
  LIONBET_ONBOARDING_FEATURE_FLAGS,
  LIONBET_WAGER_STRUCTURES,
  lionbetDefaultHouseRules,
} from './lionbet-onboarding-defaults'
import { buildOnboardingFixture } from './onboarding'

const onboardingSource = readFileSync(join(__dirname, '../../keystone/mutations/sportsbook.ts'), 'utf8')

test('LionBet onboarding: cash-out is off everywhere until price-based valuation exists', () => {
  assert.equal(LIONBET_HOUSE_RULES_CONFIG.cashOut, false)
  assert.equal(lionbetDefaultHouseRules(2).cashOut, false)
  const flag = LIONBET_ONBOARDING_FEATURE_FLAGS.find(f => f.key === 'wagering.cashout')
  assert.ok(flag, 'cash-out feature flag is still created so staff can see it')
  assert.equal(flag.enabled, false)
})

test('LionBet onboarding: UK bet types only (singles, accumulators, each-way)', () => {
  assert.deepEqual([...LIONBET_WAGER_STRUCTURES], ['STRAIGHT', 'PARLAY', 'EACH_WAY'])
  const rules = lionbetDefaultHouseRules(2)
  assert.deepEqual(rules.structures, ['STRAIGHT', 'PARLAY', 'EACH_WAY'])
  for (const usOnly of ['TEASER', 'ROUND_ROBIN', 'SYSTEM']) assert.ok(!rules.structures.includes(usOnly as never), `${usOnly} must not be offered`)
  assert.equal(LIONBET_HOUSE_RULES_CONFIG.teaser, false)
  assert.equal(LIONBET_HOUSE_RULES_CONFIG.roundRobin, false)
  assert.equal(LIONBET_HOUSE_RULES_CONFIG.system, false)
  assert.equal(LIONBET_HOUSE_RULES_CONFIG.parlay, true)
  assert.equal(LIONBET_HOUSE_RULES_CONFIG.eachWay, true)
})

test('LionBet onboarding: no partial acceptance and currency exponent carried through', () => {
  assert.equal(LIONBET_HOUSE_RULES_CONFIG.partialAcceptance, false)
  const rules = lionbetDefaultHouseRules(2)
  assert.equal(rules.partialAcceptance, false)
  assert.equal(rules.currencyExponent, 2)
})

test('LionBet onboarding: British English locale', () => {
  assert.equal(LIONBET_DEFAULT_LOCALE, 'en-GB')
  assert.ok(!onboardingSource.includes("'en-US'"), 'onboarding must not hard-code en-US')
})

test('LionBet onboarding: the setup mutation uses these defaults and no teaser rule', () => {
  assert.match(onboardingSource, /\['houseRules',\{\.\.\.LIONBET_HOUSE_RULES_CONFIG\},'JSON'\]/)
  assert.match(onboardingSource, /rules:lionbetDefaultHouseRules\(args\.currencyExponent\)/)
  assert.match(onboardingSource, /for\(const flag of LIONBET_ONBOARDING_FEATURE_FLAGS\)/)
  assert.match(onboardingSource, /enabled:flag\.enabled/)
  assert.ok(!onboardingSource.includes("name:'teaser:"), 'no teaser pricing rule is seeded')
})

test('LionBet onboarding: retail cage deposits stay off (no manual payment connection is created)', () => {
  const fixture = buildOnboardingFixture({ slug: 'lionbet', operatorName: 'LionBet', brandName: 'LionBet', domain: 'lionbet.test', currency: 'GBP', currencyExponent: 2, jurisdictionCode: 'GB', timezone: 'Europe/London' } as never)
  const adapterIds = (fixture.providers as Array<{ adapterId: string }>).map(p => p.adapterId)
  assert.ok(!adapterIds.includes('manual'), `onboarding providers must not include manual: ${adapterIds.join(', ')}`)
  assert.ok(!/adapterId:\s*'manual'/.test(onboardingSource.replace(/\/\/.*$/gm, '')), 'onboarding must not create a manual connection directly')
})
