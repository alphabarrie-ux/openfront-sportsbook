import { cache } from 'react'
import { headers } from 'next/headers'
import { keystoneContext } from '@/features/keystone/context'
import { runWithTenantScope } from '@/features/keystone/tenant-scope'
import { resolvePublicBrand, resolvePublicTenant } from '@/features/sportsbook/api/public-tenant'
import { resolveCustomerPolicy } from '@/features/sportsbook/customer/policy'
import type { StorefrontBrand } from '@/features/storefront/customer/components/StorefrontBrand'

type DisplayBrand = { tenantId: string; name: string; logoIcon: string; logoColor: string }

/**
 * The operator brand this storefront displays. Display only (header, logo, titles, which records a page may
 * show); customer actions keep the customer API's own tenant resolution. Order: the public storefront domain
 * (else the install's single operator-owned brand), then a brand whose domain is the host being served.
 */
export const getStorefrontDisplayBrand = cache(async function (): Promise<DisplayBrand | null> {
  const prisma: any = keystoneContext.prisma
  const display = async (domain?: string | null) => {
    const tenant = domain === undefined ? await resolvePublicTenant(prisma) : await resolvePublicTenant(prisma, domain)
    const brand = await runWithTenantScope(tenant.id, () => resolvePublicBrand(prisma, tenant.id, domain ?? undefined))
    return { tenantId: tenant.id, name: brand.name, logoIcon: brand.logoIcon, logoColor: brand.logoColor }
  }
  try { return await display() } catch {}
  try {
    const host = ((await headers()).get('host') ?? '').toLowerCase().replace(/:\d+$/, '')
    return host ? await display(host) : null
  } catch {
    return null
  }
})

/** The storefront's Store Settings (brand name, logo and hue). Read-only; null when no brand is configured. */
export const getStorefrontBrand = cache(async function (): Promise<StorefrontBrand | null> {
  const brand = await getStorefrontDisplayBrand()
  if (!brand) return null
  // The minimum age shown beside the helpline is the one identity checks enforce.
  const minimumAge = await runWithTenantScope(brand.tenantId, () => resolveCustomerPolicy(keystoneContext.prisma, brand.tenantId)).then(policy => policy.minimumAge).catch(() => undefined)
  return { name: brand.name || '', logoIcon: brand.logoIcon || '', logoColor: brand.logoColor || '0', minimumAge: minimumAge && Number.isFinite(minimumAge) ? minimumAge : undefined }
})

/** Page title with the brand's name, e.g. "My bets · Northline". */
export async function storefrontTitle(page?: string) {
  const name = (await getStorefrontBrand())?.name || 'LionBet'
  return page ? `${page} · ${name}` : name
}
