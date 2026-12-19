import assert from 'node:assert/strict'
import test from 'node:test'
import { checkLocation } from './licensed-area'
import { LIONBET_LICENCE_REGION_CODES, LIONBET_LICENCE_REGIONS, parseLicenceRegions, postcodeOptional } from './lionbet-regions'

test('licence regions: every ISO country plus Northern Ireland, each with an English name', () => {
  assert.equal(LIONBET_LICENCE_REGION_CODES.length, 250)
  for (const code of ['GB', 'SL', 'IE', 'NG', 'GH', 'KE', 'ZA', 'US', 'GB-NIR']) assert.ok(LIONBET_LICENCE_REGION_CODES.includes(code), code)
  assert.equal(LIONBET_LICENCE_REGIONS.find((r) => r.code === 'SL')?.label, 'Sierra Leone')
  assert.match(LIONBET_LICENCE_REGIONS.find((r) => r.code === 'GB')!.label, /United Kingdom.*not Northern Ireland/)
  for (const region of LIONBET_LICENCE_REGIONS) assert.ok(region.label && region.label !== region.code, `${region.code} has a name`)
})

test('saving a licence refuses unknown codes such as the typo "UK"', () => {
  assert.deepEqual(parseLicenceRegions('gb, sl'), ['GB', 'SL'])
  assert.deepEqual(parseLicenceRegions(['GB', 'GB', 'GB-NIR']), ['GB', 'GB-NIR'])
  assert.throws(() => parseLicenceRegions('UK'), /UNSUPPORTED_REGION:UK/)
  assert.throws(() => parseLicenceRegions('GB, XX'), /UNSUPPORTED_REGION:XX/)
})

test('a Great Britain licence admits Great Britain but not Northern Ireland', () => {
  assert.equal(checkLocation(['GB'], { countryCode: 'GB', postalCode: 'EC1A 1BB' }), null)
  assert.equal(checkLocation(['GB'], { countryCode: 'GB', postalCode: 'BT1 1AA' }), 'GEO_BLOCKED')
  assert.equal(checkLocation(['GB-NIR'], { countryCode: 'GB', postalCode: 'BT1 1AA' }), null)
  assert.equal(checkLocation(['GB-NIR'], { countryCode: 'GB', postalCode: 'EC1A 1BB' }), 'GEO_BLOCKED')
  assert.equal(checkLocation(['GB', 'GB-NIR'], { countryCode: 'GB', postalCode: 'EC1A 1BB' }), null, 'both listed never asks for a state')
  assert.equal(checkLocation(['GB', 'GB-NIR'], { countryCode: 'GB', postalCode: 'BT1 1AA' }), null)
  assert.equal(checkLocation(['GB'], { countryCode: 'GB', postalCode: '' }), 'INVALID_LOCATION', 'UK postcode required')
})

test('Sierra Leone: admitted when licensed, postcode optional', () => {
  assert.equal(checkLocation(['SL'], { countryCode: 'SL', postalCode: '' }), null)
  assert.equal(checkLocation(['SL'], { countryCode: 'SL', postalCode: 'FREETOWN' }), null)
  assert.equal(checkLocation(['GB'], { countryCode: 'SL', postalCode: '' }), 'GEO_BLOCKED')
  assert.equal(postcodeOptional('SL'), true)
  assert.equal(postcodeOptional('GB'), false)
  assert.equal(postcodeOptional('US'), false)
})
