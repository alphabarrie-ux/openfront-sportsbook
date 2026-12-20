import type { Metadata } from 'next'
import { LionMark } from '@/features/dashboard/components/LionMark'

// Public holding page while the preview lock is on. It must not advertise or invite betting:
// LionBet is not yet licensed, so it only says the site is coming and lets the team sign in to the preview.
export const metadata: Metadata = {
  title: 'LionBet: coming soon',
  robots: { index: false, follow: false },
}

export default async function ComingSoon({ searchParams }: { searchParams: Promise<{ wrong?: string }> }) {
  const { wrong } = await searchParams
  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#0b1b3a', color: '#f5e6b8', padding: '2rem' }}>
      <div style={{ maxWidth: 420, width: '100%', textAlign: 'center' }}>
        <div style={{ width: 120, height: 120, margin: '0 auto 1.5rem', color: '#d4af37' }}>
          <LionMark className="h-full w-full" />
        </div>
        <h1 style={{ fontSize: '2.25rem', fontWeight: 700, letterSpacing: '0.02em', margin: 0 }}>LionBet</h1>
        <p style={{ fontSize: '1.125rem', margin: '0.75rem 0 0' }}>Coming soon.</p>
        <p style={{ fontSize: '0.875rem', opacity: 0.8, margin: '0.75rem 0 2.5rem' }}>
          LionBet is not yet licensed and does not accept customers or bets.
        </p>
        <details style={{ fontSize: '0.875rem', opacity: 0.9 }} open={wrong === '1'}>
          <summary style={{ cursor: 'pointer' }}>Team preview</summary>
          <form method="post" action="/api/preview-unlock" style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
            <label htmlFor="preview-password" style={{ position: 'absolute', left: -9999 }}>Preview password</label>
            <input id="preview-password" name="password" type="password" required autoComplete="current-password"
              placeholder="Preview password"
              style={{ flex: 1, minHeight: 44, borderRadius: 6, border: '1px solid #d4af37', background: '#0f2550', color: '#f5e6b8', padding: '0 0.75rem' }} />
            <button type="submit" style={{ minHeight: 44, borderRadius: 6, border: 0, background: '#d4af37', color: '#0b1b3a', fontWeight: 600, padding: '0 1rem' }}>
              Enter
            </button>
          </form>
          {wrong === '1' ? <p role="alert" style={{ color: '#ffb4a8', marginTop: '0.75rem' }}>That password is not right.</p> : null}
        </details>
      </div>
    </main>
  )
}
