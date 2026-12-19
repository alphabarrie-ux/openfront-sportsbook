// Where the operator may take bets: the permitted regions on its active, unexpired licences
// (OperatorLicence.permittedRegions, e.g. "US-NJ" for one state or "GB" for a whole country).
// Customer location declarations and every committing wager are checked against this list.
import { isNorthernIrelandPostcode, postcodeOptional } from './lionbet-regions'

type Db = any

/** US ZIP code first-three-digit ranges by state (USPS sectional centres). */
const US_ZIP3: Array<[number, number, string]> = [
  [5, 5, 'NY'], [6, 7, 'PR'], [8, 8, 'VI'], [9, 9, 'PR'], [10, 27, 'MA'], [28, 29, 'RI'], [30, 38, 'NH'], [39, 49, 'ME'],
  [50, 54, 'VT'], [55, 55, 'MA'], [56, 59, 'VT'], [60, 69, 'CT'], [70, 89, 'NJ'], [100, 149, 'NY'], [150, 196, 'PA'],
  [197, 199, 'DE'], [200, 200, 'DC'], [201, 201, 'VA'], [202, 205, 'DC'], [206, 219, 'MD'], [220, 246, 'VA'], [247, 268, 'WV'],
  [270, 289, 'NC'], [290, 299, 'SC'], [300, 319, 'GA'], [320, 349, 'FL'], [350, 369, 'AL'], [370, 385, 'TN'], [386, 397, 'MS'],
  [398, 399, 'GA'], [400, 427, 'KY'], [430, 459, 'OH'], [460, 479, 'IN'], [480, 499, 'MI'], [500, 528, 'IA'], [530, 549, 'WI'],
  [550, 567, 'MN'], [569, 569, 'DC'], [570, 577, 'SD'], [580, 588, 'ND'], [590, 599, 'MT'], [600, 629, 'IL'], [630, 658, 'MO'],
  [660, 679, 'KS'], [680, 693, 'NE'], [700, 714, 'LA'], [716, 729, 'AR'], [730, 749, 'OK'], [750, 799, 'TX'], [800, 816, 'CO'],
  [820, 831, 'WY'], [832, 838, 'ID'], [840, 847, 'UT'], [850, 865, 'AZ'], [870, 884, 'NM'], [885, 885, 'TX'], [889, 898, 'NV'],
  [900, 961, 'CA'], [967, 968, 'HI'], [970, 979, 'OR'], [980, 994, 'WA'], [995, 999, 'AK'],
]

export function usStateForZip(postalCode: string): string | null {
  const match = /^(\d{5})(?:-\d{4})?$/.exec(postalCode.trim())
  if (!match) return null
  const prefix = Number(match[1].slice(0, 3))
  return US_ZIP3.find(([from, to]) => prefix >= from && prefix <= to)?.[2] ?? null
}

/** Union of permitted regions on the operator's active licences, upper-cased. Empty when none is in force. */
export async function licensedRegions(db: Db, tenantId: string, now = new Date()): Promise<string[]> {
  const licences = await db.operatorLicence.findMany({ where: { tenantId, status: 'ACTIVE', expiresAt: { gt: now } }, select: { permittedRegions: true } })
  const regions = new Set<string>()
  for (const licence of licences) for (const region of Array.isArray(licence.permittedRegions) ? licence.permittedRegions : []) {
    const code = String(region).trim().toUpperCase()
    if (/^[A-Z]{2}(-[A-Z0-9]{1,3})?$/.test(code)) regions.add(code)
  }
  return [...regions].sort()
}

export type LocationRefusal = 'GEO_BLOCKED' | 'REGION_REQUIRED' | 'POSTAL_REGION_MISMATCH' | 'INVALID_LOCATION'

/**
 * Checks one declared location against the licensed regions. A whole-country entry ("GB") admits the country;
 * when a country has state-level entries the declared state must be one of them ("US-NJ"). For the US the ZIP code must
 * belong to that state.
 */
export function checkLocation(regions: string[], input: { countryCode: string; region?: string | null; postalCode: string }): LocationRefusal | null {
  const country = input.countryCode.trim().toUpperCase(), region = String(input.region ?? '').trim().toUpperCase()
  const postal = input.postalCode.trim()
  // LionBet: countries without postcodes (Sierra Leone) may leave it blank; elsewhere it is required.
  const postalOk = postal.length >= 3 && postal.length <= 16 || (postal.length === 0 && postcodeOptional(country))
  if (!/^[A-Z]{2}$/.test(country) || !postalOk) return 'INVALID_LOCATION'
  if (region && !/^[A-Z0-9]{1,3}$/.test(region)) return 'INVALID_LOCATION'
  if (country === 'US' && region) {
    const zipState = usStateForZip(input.postalCode)
    if (!zipState) return 'INVALID_LOCATION'
    if (zipState !== region) return 'POSTAL_REGION_MISMATCH'
  }
  // State-level entries are more specific than a bare country entry for the same country: licences in the US are
  // state by state, so "US" listed beside "US-NJ" does not open the whole country.
  // LionBet: UK customers are placed by postcode. Northern Ireland (BT...) needs GB-NIR on a licence; the rest of the
  // UK needs GB (a Great Britain licence). The two are independent, so listing both never asks for a "state".
  if (country === 'GB') return (isNorthernIrelandPostcode(postal) ? regions.includes('GB-NIR') : regions.includes('GB')) ? null : 'GEO_BLOCKED'
  const countryRegions = regions.filter(code => code.startsWith(`${country}-`))
  if (!countryRegions.length) return regions.includes(country) ? null : 'GEO_BLOCKED'
  if (!region) return 'REGION_REQUIRED'
  return countryRegions.includes(`${country}-${region}`) ? null : 'GEO_BLOCKED'
}

/** A stored location decision still counts only while its declared place is inside the licensed area. */
export function evidenceInLicensedArea(regions: string[], evidence: unknown): boolean {
  const value = evidence && typeof evidence === 'object' ? evidence as Record<string, unknown> : {}
  const country = typeof value.countryCode === 'string' ? value.countryCode.toUpperCase() : ''
  const region = typeof value.region === 'string' ? value.region.toUpperCase() : ''
  if (!country) return false
  if (regions.some(code => code.startsWith(`${country}-`))) return Boolean(region) && regions.includes(`${country}-${region}`)
  return regions.includes(country)
}
