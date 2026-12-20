/**
 * LionBet staff-side branding. Browser-safe: no server imports.
 * The customer site uses the same lion (public/icons) unless the operator uploads a custom logo.
 */
export const LIONBET_NAME = 'LionBet'
export const LIONBET_NAVY = '#0b1f3a'
export const LIONBET_GOLD = '#d4af37'

/** Square lion mark: gold line art on a rounded navy tile. */
export const LIONBET_MARK_SRC = '/icons/lionbet-mark.svg'

/** Name shown as the issuer in staff authenticator apps (Google Authenticator, Authy and so on). */
export const STAFF_MFA_ISSUER = 'LionBet Staff'

/** otpauth:// address for staff two-factor enrolment, labelled with the LionBet issuer. */
export function staffTotpUri(email: string, secret: string): string {
  const issuer = encodeURIComponent(STAFF_MFA_ISSUER)
  return `otpauth://totp/${issuer}:${encodeURIComponent(email)}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`
}

/** A Store Settings logo counts as the operator's own only if it is set and is not the stock placeholder. */
export function customStaffLogo(logoIcon: string | null | undefined, stockIcon: string): string | null {
  return logoIcon && logoIcon !== stockIcon ? logoIcon : null
}

/** Staff display name: the Store Settings name, else LionBet. Never the stock "Sportsbook". */
export function staffBrandName(name: string | null | undefined): string {
  const trimmed = (name ?? '').trim()
  return trimmed && trimmed !== 'Sportsbook' ? trimmed : LIONBET_NAME
}
