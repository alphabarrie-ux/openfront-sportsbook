import { test } from 'node:test'
import assert from 'node:assert/strict'
import { materializeCombination, settleCombinationPart, multiplyOdds } from './combination'

// LionBet: confirms Openfront's accumulator ("PARLAY") behaviour against UK settlement expectations,
// and records current conventions that differ from UK norms (see docs/lionbet/BET_TYPES_AND_CASHOUT.md).
// All odds and stakes are invented test values. Stakes are in minor units (pence).

const legs = (...odds: string[]) => odds.map((decimalOdds, i) => ({ id: `leg${i}`, decimalOdds }))

test('accumulator: odds multiply exactly, with no floating-point drift', () => {
  const [part] = materializeCombination({ structure: 'PARLAY', legs: legs('2', '1.5', '3', '1.8'), stakeMinor: 1000n })
  assert.equal(part.decimalOdds, '16.2')
  assert.equal(part.potentialReturnMinor, 16200n)
  assert.equal(multiplyOdds(['1.1', '1.1', '1.1']), '1.331')
})

test('accumulator: 2 to 12 legs accepted, 1 or 13 rejected', () => {
  assert.throws(() => materializeCombination({ structure: 'PARLAY', legs: legs('2'), stakeMinor: 100n }), /PARLAY_REQUIRES_TWO_LEGS/)
  assert.equal(materializeCombination({ structure: 'PARLAY', legs: legs(...Array(12).fill('1.5')), stakeMinor: 100n }).length, 1)
  assert.throws(() => materializeCombination({ structure: 'PARLAY', legs: legs(...Array(13).fill('1.5')), stakeMinor: 100n }), /INVALID_COMBINATION/)
})

test('accumulator: a void leg drops out and the rest stands (UK rule)', () => {
  const settled = settleCombinationPart({ stakeMinor: 1000n, legs: [{ decimalOdds: '2', outcome: 'WIN' }, { decimalOdds: '3', outcome: 'VOID' }, { decimalOdds: '1.5', outcome: 'WIN' }] })
  assert.equal(settled.payoutMinor, 3000n)
})

test('accumulator: one losing leg loses the whole bet', () => {
  const settled = settleCombinationPart({ stakeMinor: 1000n, legs: [{ decimalOdds: '2', outcome: 'WIN' }, { decimalOdds: '3', outcome: 'LOSS' }] })
  assert.equal(settled.payoutMinor, 0n)
})

test('accumulator: a dead-heat leg pays at the reduced factor', () => {
  // Two-way dead heat at 3.0: 1 + (3 - 1) x 1/2 = 2.0; doubled with a 2.0 winner gives 4.0.
  const settled = settleCombinationPart({ stakeMinor: 1000n, legs: [{ decimalOdds: '2', outcome: 'WIN' }, { decimalOdds: '3', outcome: 'DEAD_HEAT', factorNumerator: 1n, factorDenominator: 2n }] })
  assert.equal(settled.payoutMinor, 4000n)
})

test('records current convention: SYSTEM is one size only, so a 3-leg system is 3 doubles, not a Trixie', () => {
  const parts = materializeCombination({ structure: 'SYSTEM', legs: legs('2', '3', '4'), stakeMinor: 1000n })
  assert.deepEqual(parts.map(p => p.legIndexes), [[0, 1], [0, 2], [1, 2]])
})

test('records current convention: stake is a total split across lines, not a UK unit stake per line', () => {
  const parts = materializeCombination({ structure: 'SYSTEM', legs: legs('2', '3', '4'), stakeMinor: 1000n })
  assert.deepEqual(parts.map(p => p.stakeMinor), [334n, 333n, 333n])
  const eachWay = materializeCombination({ structure: 'EACH_WAY', legs: legs('5'), stakeMinor: 1000n, eachWayPlaceFraction: { numerator: 1n, denominator: 4n } })
  assert.deepEqual(eachWay.map(p => [p.key, p.stakeMinor, p.decimalOdds]), [['EACH_WAY:WIN', 500n, '5'], ['EACH_WAY:PLACE', 500n, '2']])
})

test('records current convention: each-way is singles only', () => {
  assert.throws(() => materializeCombination({ structure: 'EACH_WAY', legs: legs('5', '4'), stakeMinor: 1000n }), /EACH_WAY_REQUIRES_ONE_LEG/)
})
