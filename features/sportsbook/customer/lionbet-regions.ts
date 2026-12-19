// LionBet: the regions a licence can cover, and the location rules that go with them.
//
// - GB: ISO code for the United Kingdom. A Gambling Commission licence covers Great Britain (England, Scotland,
//   Wales) but not Northern Ireland, which has its own gambling law. So "GB" alone refuses Northern Ireland
//   postcodes (BT...). Northern Ireland opens only if a licence also lists "GB-NIR".
// - Any other country can be named on a licence. Ticking it on an ACTIVE licence is what opens it to customers.

/** All ISO 3166-1 alpha-2 country codes (249). */
const ISO_COUNTRY_CODES = `
  AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE
  BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD
  CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM
  DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF
  GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU
  ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN
  KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME
  MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA
  NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM
  PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI
  SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK
  TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI
  VN VU WF WS YE YT ZA ZM ZW
`.trim().split(/\s+/)

const countryLabel = (code: string) => {
  try { return new Intl.DisplayNames(['en-GB'], { type: 'region' }).of(code) ?? code } catch { return code }
}

/**
 * Every country a licence can name, plus Northern Ireland on its own (GB-NIR), sorted by name.
 * Offering a country here opens nothing: customers are admitted only from regions on an ACTIVE, unexpired licence.
 */
export const LIONBET_LICENCE_REGIONS: ReadonlyArray<{ code: string; label: string }> = [
  ...ISO_COUNTRY_CODES.map((code) => ({ code, label: code === 'GB' ? 'United Kingdom (Great Britain; not Northern Ireland)' : countryLabel(code) })),
  { code: 'GB-NIR', label: 'Northern Ireland (separate from a Great Britain licence)' },
].sort((a, b) => a.label.localeCompare(b.label, 'en-GB'))

export const LIONBET_LICENCE_REGION_CODES: readonly string[] = LIONBET_LICENCE_REGIONS.map((region) => region.code)

/**
 * Postcodes are required only where the location check uses them: GB (to spot Northern Ireland, BT...) and
 * US (ZIP code must match the state). Elsewhere, including the many countries without postcodes such as
 * Sierra Leone, the customer may leave it blank.
 */
export const POSTCODE_REQUIRED_COUNTRIES: readonly string[] = ['GB', 'US']

export const postcodeOptional = (countryCode: string) => !POSTCODE_REQUIRED_COUNTRIES.includes(countryCode.trim().toUpperCase())

/** Northern Ireland postcodes all start with BT followed by a digit. */
export const isNorthernIrelandPostcode = (postalCode: string) => /^BT\d/i.test(postalCode.replace(/\s+/g, ''))

/** Normalises a licence's region list and refuses anything outside LIONBET_LICENCE_REGIONS (e.g. the typo "UK"). */
export function parseLicenceRegions(raw: string | string[]): string[] {
  const list = (Array.isArray(raw) ? raw : raw.split(/[\s,]+/)).map((code) => String(code).trim().toUpperCase()).filter(Boolean)
  const unknown = list.filter((code) => !LIONBET_LICENCE_REGION_CODES.includes(code))
  if (unknown.length) throw new Error(`UNSUPPORTED_REGION:${unknown.join(',')}`)
  return [...new Set(list)]
}
