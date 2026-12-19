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

test('Management has read-only oversight; no other preset does', () => {
  assert.deepEqual(holders('canReadOperations'), ['Management'])
})

test('read-only oversight reads finance, trading, risk and compliance, never AML or anything else', async () => {
  const { canReadWithOversight, OVERSIGHT_READABLE_CAPABILITIES } = await import('../../keystone/access')
  assert.deepEqual([...OVERSIGHT_READABLE_CAPABILITIES], ['canManageFinance', 'canTrade', 'canManageRisk', 'canManageCompliance'])
  const oversight = { canReadOperations: true }
  for (const area of OVERSIGHT_READABLE_CAPABILITIES) assert.equal(canReadWithOversight(oversight, area), true, area)
  for (const other of ['canManageAml', 'canManageMarketing', 'canManageIntegrations', 'canManageSportsbook', 'canManageRoles', 'canManagePeople'])
    assert.equal(canReadWithOversight(oversight, other), false, `${other} must not be readable through oversight`)
  assert.equal(canReadWithOversight({}, 'canManageFinance'), false)
  assert.equal(canReadWithOversight({ canManageFinance: true }, 'canManageFinance'), true)
})

test('oversight only widens reads: model writes stay denied and screens hide actions without the area permission', () => {
  for (const file of ['features/keystone/models/Sportsbook.ts', 'features/keystone/models/SportsbookFull.ts', 'features/keystone/models/SportsbookP0.ts']) {
    const source = read(file).replace(/\s+/g, '')
    assert.match(source, /scopedAccess=\(capability:string\)=>\(\{operation:\{query:currentReadCapability\(capability\),create:denyAll,update:denyAll,delete:denyAll\}/, file)
  }
  const finance = read('features/platform/finance/FinanceScreen.tsx')
  assert.match(finance, /forms=\{canFinance \? forms :/)
  const risk = read('features/platform/risk/RiskScreen.tsx')
  assert.match(risk, /canRisk && activeProfile \? <MutationForm title="Add risk limit"/)
  assert.match(risk, /\{canRisk \? <div className="grid gap-4 xl:grid-cols-2"><MutationForm compact title="Request correlation rule"/)
  const trading = read('features/platform/trading/screens/TradingPageClient.tsx')
  assert.match(trading, /\{data\.canAct \? <section aria-labelledby="trading-controls"/)
  assert.match(read('features/platform/trading/TradingScreen.tsx'), /canAct: operator\.capabilities\.canTrade/)
  const compliance = read('features/platform/compliance/ComplianceScreen.tsx')
  for (const title of ['Decide verification', 'Process privacy request', 'Open verification case'])
    assert.match(compliance, new RegExp(`\\{canCompliance && <MutationForm[^\\n]*title="${title}"`), title)
  const customer = read('features/platform/customers/CustomerDetailScreen.tsx')
  assert.match(customer, /pendingCases\.length > 0 && canCompliance/)
  assert.match(customer, /\{canCompliance && <MutationForm title="Open verification case"/)
})

test('payments page: Finance, Compliance and IT can open it, and each section is limited to its own role', () => {
  const page = read('features/platform/payments/PaymentsScreen.tsx')
  assert.match(page, /getOperatorReadContext\('canManageCompliance','canManageFinance','canManageIntegrations'\)/)
  assert.match(page, /can\.canManageCompliance\?<PaymentsControls kind="licence"\/>/)
  assert.match(page, /can\.canManageIntegrations\?<PaymentsControls kind="provider"\/>/)
  assert.match(page, /canSettle=\{manual&&canMarkWithdrawalPaid\(can\)\} canCheck=\{can\.canManageFinance&&/)
  assert.match(page, /\{can\.canManageFinance\?<MutationForm title="Confirm cash received"/)
  const nav = read('features/platform/lib/navigation.ts')
  assert.match(nav, /href: '\/platform\/payments', capabilities: \['canManageCompliance', 'canManageFinance', 'canManageIntegrations', 'canReadOperations'\]/)
  // Server actions keep their own checks, whatever the page shows.
  const actions = read('features/platform/payments/actions/index.ts')
  assert.match(actions, /saveOperatorLicence[\s\S]{0,200}getOperatorContext\('canManageCompliance'\)/)
  assert.match(actions, /savePaymentProvider[\s\S]{0,200}getOperatorContext\('canManageIntegrations'\)/)
  assert.match(actions, /settleOperatorWithdrawal[\s\S]{0,200}getOperatorContext\('canManageFinance'\)/)
})
