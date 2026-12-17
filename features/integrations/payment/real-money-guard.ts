// LionBet pre-licensing lock: live payment credentials are refused.
// Deliberately no env override: enabling real money needs a reviewed code change.
export function assertTestStripeKey(key: string): void {
  if (!/^(sk|rk)_test_/.test(key)) throw new Error('REAL_MONEY_DISABLED')
}
