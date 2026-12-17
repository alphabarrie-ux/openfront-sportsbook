import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assertTestStripeKey } from './real-money-guard'

test('only Stripe test keys pass', () => {
  assert.doesNotThrow(() => assertTestStripeKey('sk_test_x'))
  for (const k of ['sk_live_x', 'rk_live_x', '', 'abc']) assert.throws(() => assertTestStripeKey(k), /REAL_MONEY_DISABLED/)
})
