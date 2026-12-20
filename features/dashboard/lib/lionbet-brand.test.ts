import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { customStaffLogo, staffBrandName, staffTotpUri, STAFF_MFA_ISSUER } from './lionbet-brand'

const read = (file: string) => readFileSync(path.join(process.cwd(), file), 'utf8')

test('staff authenticator entries are labelled LionBet Staff, not Openfront', () => {
  const uri = new URL(staffTotpUri('ops@lionbet.test', 'JBSWY3DPEHPK3PXP'))
  assert.equal(uri.protocol, 'otpauth:')
  assert.equal(uri.searchParams.get('issuer'), STAFF_MFA_ISSUER)
  assert.ok(decodeURIComponent(uri.href).startsWith(`otpauth://totp/${STAFF_MFA_ISSUER}:ops@lionbet.test?`))
  assert.equal(uri.searchParams.get('digits'), '6')
  assert.doesNotMatch(uri.href, /openfront/i)
})

test('the enrolment mutation builds its address with the LionBet helper', () => {
  const source = read('features/keystone/mutations/sportsbook-full.ts')
  assert.match(source, /staffTotpUri\(user\.email,secret\)/)
  assert.doesNotMatch(source, /Openfront Sportsbook/)
})

test('staff logo: the lion unless Store Settings holds a logo of the operator\'s own', () => {
  const stock = '<svg>stock</svg>'
  assert.equal(customStaffLogo(undefined, stock), null)
  assert.equal(customStaffLogo('', stock), null)
  assert.equal(customStaffLogo(stock, stock), null)
  assert.equal(customStaffLogo('<svg>own</svg>', stock), '<svg>own</svg>')
})

test('staff name falls back to LionBet, never the stock "Sportsbook"', () => {
  assert.equal(staffBrandName(null), 'LionBet')
  assert.equal(staffBrandName('  '), 'LionBet')
  assert.equal(staffBrandName('Sportsbook'), 'LionBet')
  assert.equal(staffBrandName('LionBet UK'), 'LionBet UK')
})

test('staff screens carry no Openfront name or red Openfront mark', () => {
  for (const file of [
    'features/dashboard/components/Logo.tsx',
    'features/dashboard/components/Sidebar.tsx',
    'features/dashboard/components/StaffBrand.tsx',
  ]) {
    const source = read(file)
    assert.doesNotMatch(source, /Openfront|open<span/, file)
    assert.doesNotMatch(source, /#e11d48|text-rose-600/, file)
  }
})
