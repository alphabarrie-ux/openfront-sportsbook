import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import seed from '../../platform/onboarding/lib/seed.json'

const read = (file: string) => readFileSync(join(__dirname, '../../..', file), 'utf8')

test('LionBet catalogue: sports use UK names, with the feed-compatible keys unchanged', () => {
  const names = Object.fromEntries(seed.catalog.sports.map(sport => [sport.key, sport.name]))
  // The key stays "soccer": odds feed sport keys (soccer_epl) and the pitch artwork rely on it.
  assert.equal(names.soccer, 'Football')
  assert.equal(names.football, 'American football')
  assert.ok(!Object.values(names).includes('Soccer'))
})

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

test('LionBet customer theme: gold, readable on every surface, and distinct from the waiting mark', () => {
  const css = read('app/sportsbook.css')
  const token = (name: string) => css.match(new RegExp(`--color-sb-${name}: (#[0-9a-f]{6});`))?.[1] ?? assert.fail(`missing ${name}`)
  assert.equal(token('brand'), '#d4af37')
  assert.equal(token('flood'), '#d4af37')
  assert.ok(!/#e3fc69/i.test(css), 'no upstream lime left')
  for (const surface of ['paper', 'card', 'well', 'night', 'board', 'soft']) assert.ok(contrast(token('brand'), token(surface)) >= 4.5, `gold on ${surface}`)
  // Price boxes on hover.
  for (const hover of ['#3b3f48', '#3f424d']) {
    assert.ok(css.includes(hover))
    assert.ok(contrast(token('brand'), hover) >= 4.5, `gold on ${hover}`)
  }
  assert.match(read('features/storefront/customer/components/kit.tsx'), /info: 'bg-sb-info'/)
})
