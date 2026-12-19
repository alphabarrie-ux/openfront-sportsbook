import { cache } from 'react'
import { keystoneContext } from '@/features/keystone/context'
import { runWithTenantScope } from '@/features/keystone/tenant-scope'
import { resolveTenantCurrency } from '@/features/sportsbook/customer/currency'
import { resolveCustomerTerms } from '@/features/sportsbook/customer/credentials'
import { fundingBoundsMinor } from '@/features/sportsbook/customer/funding'
import { resolveCustomerPolicy } from '@/features/sportsbook/customer/policy'
import { getStorefrontDisplayBrand } from './brand'

export type StorefrontRules = {
  brandName: string
  minimumAge: number
  currency: string
  currencyExponent: number
  fundingMinMinor: string
  fundingMaxMinor: string
  maxStakeMinor: string
  maxPayoutMinor: string
  liveDelaySeconds: number
  structures: string[]
  cashOut: boolean
  push: boolean
  voids: boolean
  deadHeat: boolean
  partialAcceptance: boolean
  termsVersion: string
}

/**
 * The rules a customer bets under, read from the operator's own settings: the same policy values, wallet currency,
 * funding bounds and in-force house rule that quoting, acceptance and settlement apply. Null when no operator is set up.
 */
export const getStorefrontRules = cache(async function (): Promise<StorefrontRules | null> {
  const brand = await getStorefrontDisplayBrand()
  if (!brand) return null
  const prisma: any = keystoneContext.prisma
  return runWithTenantScope(brand.tenantId, async () => { try {
    const now = new Date()
    const [policy, currency, rules, terms] = await Promise.all([
      resolveCustomerPolicy(prisma, brand.tenantId),
      resolveTenantCurrency(prisma, brand.tenantId),
      prisma.houseRuleVersion.findMany({ where: { tenantId: brand.tenantId, status: 'ACTIVE', effectiveFrom: { lte: now }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] }, orderBy: [{ version: 'desc' }, { id: 'desc' }], take: 100 }),
      resolveCustomerTerms(prisma, brand.tenantId).catch(() => null),
    ])
    // The book-wide rule: not a teaser price list and not narrowed to one sport or market.
    const general = (rules as any[]).filter(rule => !String(rule.name).startsWith('teaser:') && Array.isArray(rule.rules?.structures))
    const wide = (key: string) => !key || key === '*'
    const rule = general.find(item => wide(item.sportKey) && wide(item.marketDefinitionKey)) ?? general[0]
    const bounds = fundingBoundsMinor(currency.exponent)
    return {
      brandName: brand.name || 'LionBet',
      minimumAge: policy.minimumAge,
      currency: currency.code,
      currencyExponent: currency.exponent,
      fundingMinMinor: String(bounds.minMinor),
      fundingMaxMinor: String(bounds.maxMinor),
      maxStakeMinor: String(policy.maxStakeMinor),
      maxPayoutMinor: String(policy.maxPayoutMinor),
      liveDelaySeconds: Math.round(policy.liveDelayMs / 100) / 10,
      structures: rule ? (rule.rules.structures as unknown[]).map(String) : ['STRAIGHT'],
      cashOut: Boolean(rule?.rules?.cashOut),
      push: rule ? rule.rules.push !== false : true,
      voids: rule ? rule.rules.void !== false : true,
      deadHeat: Boolean(rule?.rules?.deadHeat),
      partialAcceptance: Boolean(rule?.rules?.partialAcceptance),
      termsVersion: terms?.termsVersion ?? '',
    }
  } catch {
    return null
  } })
})
