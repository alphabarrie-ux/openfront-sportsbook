import type { MetadataRoute } from 'next'
import { getStorefrontBrand } from '@/features/storefront/lib/data/brand'

export const dynamic = 'force-dynamic'

const LIONBET_NAVY = '#0b1f3a'

/** Home-screen install details for the LionBet web app, named after the operator's brand (Store Settings). */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const name = (await getStorefrontBrand().catch(() => null))?.name || 'LionBet'
  return {
    id: '/',
    name,
    short_name: name.length > 12 ? name.slice(0, 12) : name,
    description: 'Sports betting, bet slip, account and safer-gambling tools. 18+ only.',
    lang: 'en-GB',
    start_url: '/?source=app',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: LIONBET_NAVY,
    theme_color: LIONBET_NAVY,
    categories: ['sports'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
    shortcuts: [
      { name: 'Sports', url: '/sports', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Bet slip', url: '/betslip', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'My account', url: '/account', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
    ],
  }
}
