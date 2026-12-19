import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { LIONBET_ROLE_PRESETS } from './presets'
import { definableRoleCapabilities } from './capabilities'

const read = (path: string) => readFileSync(path, 'utf8')
const holders = (key: string) => LIONBET_ROLE_PRESETS.filter((preset) => preset.capabilities[key]).map((preset) => preset.name)

test('seven presets, one per PML function, using only permissions a role request accepts', () => {
  assert.equal(LIONBET_ROLE_PRESETS.length, 7)
  assert.equal(new Set(LIONBET_ROLE_PRESETS.map((preset) => preset.name)).size, 7)
  const definable = new Set<string>(definableRoleCapabilities.map((capability) => capability.key))
  const serverKeys = /const roleCapabilityKeys=\[([^\]]+)\]/.exec(read('features/keystone/mutations/sportsbook.ts'))![1]
  for (const preset of LIONBET_ROLE_PRESETS) for (const key of Object.keys(preset.capabilities)) {
    assert.ok(definable.has(key), `${preset.name}: ${key} not in the role editor`)
    assert.ok(serverKeys.includes(`'${key}'`), `${preset.name}: ${key} refused by requestRoleDefinition`)
  }
})

test('separation of duties in the presets', () => {
  assert.deepEqual(holders('canManageAml'), ['MLRO'])
  assert.deepEqual(holders('canManageMarketing'), ['Marketing'])
  assert.deepEqual(holders('canManageRoles'), ['Management'])
  assert.deepEqual(holders('canManagePeople'), ['Management'])
  assert.deepEqual(holders('canManageFinance'), ['Finance'])
  assert.deepEqual(holders('canTrade'), ['Trading'])
})

test('promotions need the marketing permission and AML work needs the AML permission', () => {
  const full = read('features/keystone/mutations/sportsbook-full.ts'), core = read('features/keystone/mutations/sportsbook.ts')
  const resolver = (src: string, name: string) => { const start = src.indexOf(`${name}:async(`); assert.ok(start >= 0, name); return src.slice(start, src.indexOf(':async(', start + name.length + 7)) }
  for (const name of ['createPromotionCampaign', 'requestPromotionActivation', 'applyPromotionActivation']) {
    assert.match(resolver(full, name), /'canManageMarketing'/); assert.doesNotMatch(resolver(full, name), /'canManageSportsbook'/)
  }
  assert.match(resolver(full, 'recordComplianceScreening'), /'canManageAml'/)
  assert.match(resolver(core, 'reviewAMLCase'), /'canManageAml'/)
  assert.match(read('features/keystone/models/SportsbookP0.ts'), /export const AMLCase=list\(\{access:scopedAccess\('canManageAml'\)/)
  assert.match(read('features/keystone/models/SportsbookFull.ts'), /export const ScreeningHit = scoped\('canManageAml',/)
})

test('the migration adds both permissions and keeps everyone\'s current access', () => {
  const sql = read('migrations/20261219160000_lionbet_aml_marketing_permissions/migration.sql')
  assert.match(sql, /ADD COLUMN IF NOT EXISTS "canManageAml" BOOLEAN NOT NULL DEFAULT false/)
  assert.match(sql, /ADD COLUMN IF NOT EXISTS "canManageMarketing" BOOLEAN NOT NULL DEFAULT false/)
  assert.match(sql, /SET "canManageAml" = true WHERE "canManageCompliance" = true/)
  assert.match(sql, /SET "canManageMarketing" = true WHERE "canManageSportsbook" = true/)
  assert.match(read('schema.prisma'), /canManageAml\s+Boolean\s+@default\(false\)/)
})

test('every staff permission counts as a staff account, so holders can enrol in two-factor sign-in', () => {
  const source = read('features/keystone/mutations/sportsbook-full.ts')
  const enrolment = source.split('\n').find((line) => line.includes('beginOperatorMfaEnrollment:async'))
  assert.ok(enrolment, 'two-factor enrolment resolver found')
  const lists = [...enrolment.matchAll(/\[((?:'can[A-Za-z]+',?)+)\]/g)].map((m) => m[1].split(',').map((k) => k.replace(/'/g, '')))
  assert.ok(lists.length >= 2, 'begin and complete enrolment both check staff permissions')
  const staffKeys = definableRoleCapabilities.map((c: { key: string }) => c.key).filter((key: string) => key !== 'canAccessDashboard')
  for (const list of lists) for (const key of staffKeys) assert.ok(list.includes(key), `${key} must allow two-factor enrolment`)
  for (const preset of LIONBET_ROLE_PRESETS) assert.ok(Object.keys(preset.capabilities).some((key) => key !== 'canAccessDashboard' && lists[0].includes(key)), `${preset.name} preset can enrol in two-factor`)
})
