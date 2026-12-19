import { ImageResponse } from 'next/og'
import { getStorefrontBrand } from '@/features/storefront/lib/data/brand'

export const dynamic = 'force-dynamic'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const alt = 'LionBet'

/** Share image drawn from the operator's brand name, so links to the site carry a picture in chats and feeds. */
export default async function Image() {
  const name = (await getStorefrontBrand().catch(() => null))?.name || 'LionBet'
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: '#0b1f3a', borderBottom: '16px solid #d4af37', color: '#ffffff', padding: 80 }}>
        <div style={{ display: 'flex', fontSize: 34, color: '#d4af37', letterSpacing: 2 }}>SPORTS BETTING · 18+</div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 112, fontWeight: 700, lineHeight: 1.05 }}>{name}</div>
          <div style={{ display: 'flex', marginTop: 24, fontSize: 40, color: 'rgba(255,255,255,0.8)' }}>Live and upcoming prices. Bet slip, account and safer-gambling tools.</div>
        </div>
      </div>
    ),
    size,
  )
}
