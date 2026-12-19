'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  House,
  ShieldCheck,
  Volleyball,
  BadgeHelp,
  Gauge,
  Gift,
  LifeBuoy,
  LockKeyhole,
  LogOut,
  Menu,
  TicketCheck,
  UserRound,
  WalletCards,
  X,
} from 'lucide-react'
import { customerApi } from '../lib/customer-api'
import { DEFAULT_STORE_LOGO_ICON } from '@/features/platform/store-settings/lib/store-logo'
import { brandHue, useAgeLine, useStorefrontBrand } from './StorefrontBrand'
import { InstallAppBanner } from './InstallAppBanner'
import { GAMBLERS_ANONYMOUS_URL, GAMSTOP_URL, HELPLINE_NUMBER, HELPLINE_TEL, HELPLINE_URL } from './safer-gambling'
import { Track, pillClass } from './kit'
import { ClosedPanel } from './AccountStates'

const accountLinks = [
  { href: '/account/profile', label: 'Profile', icon: UserRound, key: 'profile' },
  { href: '/account/wallet', label: 'Wallet', icon: WalletCards, key: 'wallet' },
  { href: '/account/bets', label: 'My bets', icon: TicketCheck, key: 'bets' },
  { href: '/account/promotions', label: 'Promotions', icon: Gift, key: 'promotions' },
  { href: '/account/limits', label: 'Limits', icon: Gauge, key: 'limits' },
  { href: '/account/responsible-play', label: 'Safer play', icon: LifeBuoy, key: 'responsible-play' },
  { href: '/account/disputes', label: 'Support', icon: BadgeHelp, key: 'disputes' },
  { href: '/account/security', label: 'Security', icon: LockKeyhole, key: 'security' },
]

const primaryLinks = [
  { href: '/', label: 'Board', icon: House },
  { href: '/sports', label: 'Sports', icon: Volleyball },
  accountLinks[2],
  { ...accountLinks[3], href: '/promotions' },
  { ...accountLinks[5], icon: ShieldCheck },
]
export function CustomerShell({
  children,
  current,
  authenticated = false,
  accountReference,
  closed = false,
}: {
  children: ReactNode
  current?: string
  authenticated?: boolean
  accountReference?: string
  /** The customer API is switched off: every page shows the same closed state. */
  closed?: boolean
}) {
  const sections = useRef<HTMLElement>(null)
  useEffect(() => {
    const row = sections.current
    const active = row?.querySelector<HTMLElement>('[aria-current]')
    if (row && active) row.scrollLeft = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2
  }, [current])
  const pathname = usePathname() ?? '/'
  const [menuOpen, setMenuOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const brand = useStorefrontBrand()
  const ageLine = useAgeLine()
  const brandFilter = { filter: `hue-rotate(${brandHue(brand)}deg)` }
  const brandName = brand?.name || 'LionBet'
  // LionBet: the lion mark unless staff upload their own logo in Store Settings.
  const customLogo = brand?.logoIcon && brand.logoIcon !== DEFAULT_STORE_LOGO_ICON ? brand.logoIcon : null
  const isCurrent = (href: string) =>
    href === '/'
      ? pathname === '/' || pathname.startsWith('/events') || pathname.startsWith('/betslip')
      : href === '/sports'
        ? pathname.startsWith('/sports')
        : pathname === href

  async function signOut() {
    setSigningOut(true)
    try {
      await customerApi('/api/sportsbook/session', { method: 'DELETE', body: '{}' })
      window.location.assign('/')
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <div className="sb-site">
      <a href="#main-content" className="sr-only focus:not-sr-only">
        Skip to content
      </a>
      <header className="mast">
        <div className="frame">
          <Link href="/" data-testid="nav-store-link" className="identity">
            {customLogo
              ? <span style={brandFilter} aria-hidden="true" dangerouslySetInnerHTML={{ __html: customLogo }} />
              : <span aria-hidden="true"><Image src="/icons/header-lion.png" alt="" width={36} height={36} priority style={{ width: '100%', height: '100%', objectFit: 'contain' }} /></span>}
            <strong>{brandName}</strong>
          </Link>
          <nav aria-label="Primary navigation" className="primary">
            {primaryLinks.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} aria-current={isCurrent(href) ? 'page' : undefined}>
                <Icon aria-hidden="true" />
                {label}
              </Link>
            ))}
          </nav>
          {authenticated ? (
            <>
              <Link className="user" href="/account/profile" title={accountReference}>
                <UserRound size={17} />
                Account
              </Link>
              <button
                className="icon"
                aria-label={signingOut ? 'Signing out' : 'Sign out'}
                disabled={signingOut}
                onClick={signOut}
              >
                <LogOut size={18} />
              </button>
            </>
          ) : (
            <Link className="user" href="/account/auth?mode=login">
              <UserRound size={17} />
              Sign in
            </Link>
          )}
          <button
            className="icon"
            aria-expanded={menuOpen}
            aria-controls="customer-navigation"
            aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X /> : <Menu />}
          </button>
        </div>
        <nav
          id="customer-navigation"
          hidden={!menuOpen}
          aria-label="All sections"
          className="menu frame"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setMenuOpen(false)
          }}
        >
          {[
            ...primaryLinks.slice(0, 2),
            ...accountLinks,
            { href: '/rules', label: 'Rules and terms', icon: BadgeHelp },
            { href: '/betslip', label: 'Bet slip', icon: TicketCheck },
          ].map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} onClick={() => setMenuOpen(false)}>
              <Icon size={18} />
              {label}
            </Link>
          ))}
        </nav>
      </header>
      <InstallAppBanner />
      <main id="main-content" className={current ? 'cabinet' : ''}>
        {current && (
          <nav ref={sections} aria-label="Account sections" className="sections sb-scroll">
            {accountLinks.map(({ href, label, icon: Icon, key }) => (
              <Link key={href} aria-current={current === key ? 'page' : undefined} href={href}>
                <Icon size={18} />
                {label}
              </Link>
            ))}
          </nav>
        )}
        {closed ? (
          <div className="mx-auto max-w-3xl p-4">
            <ClosedState />
          </div>
        ) : (
          children
        )}
      </main>
      <footer className="frame">
        <p>{ageLine}</p>
        <Link href="/rules">Rules and terms</Link>
        <Link href="/account/responsible-play">Safer play</Link>
        <Link href="/account/disputes">Support</Link>
        <a href={HELPLINE_URL} target="_blank" rel="noreferrer">
          GamCare
        </a>
        <a href={GAMSTOP_URL} target="_blank" rel="noreferrer">
          GAMSTOP self-exclusion
        </a>
      </footer>
    </div>
  )
}
function ClosedState() {
  return (
    <>
      <ClosedPanel />
      <div className="mt-4">
        <Track label="Independent help">
          <a
            href={HELPLINE_TEL}
            className={pillClass('raised', 'sm')}
          >
            Call {HELPLINE_NUMBER} (free, 24/7)
          </a>
          <a
            href={GAMSTOP_URL}
            target="_blank"
            rel="noreferrer"
            className={pillClass('raised', 'sm')}
          >
            GAMSTOP self-exclusion
          </a>
          <a
            href={GAMBLERS_ANONYMOUS_URL}
            target="_blank"
            rel="noreferrer"
            className={pillClass('raised', 'sm')}
          >
            Gamblers Anonymous
          </a>
        </Track>
      </div>
    </>
  )
}

export const customerAccountLinks = accountLinks
