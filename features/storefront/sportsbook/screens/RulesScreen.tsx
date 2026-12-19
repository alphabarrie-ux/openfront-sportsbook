'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import type { CustomerSessionSummary } from '@/features/sportsbook/customer/contracts'
import type { StorefrontRules } from '@/features/storefront/lib/data/rules'
import { CustomerShell } from '../../customer/components/CustomerShell'
import { PageTitle, Section } from '../../customer/components/kit'
import { formatMinor, useCustomerResource } from '../../customer/lib/customer-api'
import { GAMSTOP_URL, HELPLINE_NAME, HELPLINE_NUMBER, HELPLINE_TEL, HELPLINE_URL } from '@/features/storefront/customer/components/safer-gambling'

const structureNames: Record<string, string> = { STRAIGHT: 'single bets', PARLAY: 'parlays', SYSTEM: 'system bets', ROUND_ROBIN: 'round robins', TEASER: 'teasers', EACH_WAY: 'each-way bets' }
const list = (items: string[]) => items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
const link = 'font-semibold text-sb-ink underline underline-offset-4 hover:text-sb-brand'

function Rules({ children }: { children: ReactNode }) {
  return <ul className="max-w-prose list-disc space-y-2.5 pl-5 text-sm leading-relaxed text-sb-ink marker:text-sb-mute">{children}</ul>
}

/** The operator's house rules, terms and privacy notice, written from the settings the book actually runs on. */
export function RulesScreen({ rules }: { rules: StorefrontRules }) {
  const session = useCustomerResource<CustomerSessionSummary>('/api/sportsbook/session')
  const money = (minor: string) => formatMinor(minor, rules.currency, rules.currencyExponent)
  const betTypes = list(rules.structures.map(item => structureNames[item] ?? item.toLowerCase().replaceAll('_', ' ')))
  return <CustomerShell authenticated={Boolean(session.data?.authenticated)} accountReference={session.data?.accountReference}>
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:py-10">
      <PageTitle title="House rules and terms" meta={`${rules.brandName}${rules.termsVersion ? ` · version ${rules.termsVersion}` : ''}`} />
      <p className="mt-5 max-w-prose text-sm leading-relaxed text-sb-mute">These are the terms you accept when you create an account, and the rules every bet is taken and settled under.</p>

      <nav className="rule-links" aria-label="Rules sections">{[['account','Account'],['money','Money'],['bets','Betting'],['settlement','Settlement'],['safer-play','Safer play'],['privacy','Privacy'],['disputes','Disputes']].map(([id,title])=><a key={id} href={'#rules-'+id}>{title}</a>)}</nav>
      <Section title="Your account" id="rules-account">
        <Rules>
          <li>You must be {rules.minimumAge} or older to bet with {rules.brandName}.</li>
          <li>Before your first bet you declare your legal name, date of birth and country, and we check your age and country against these rules. We may ask for documents to confirm them. You do this once, on your <Link href="/account/profile" className={link}>profile</Link>.</li>
          <li>One account per person. Keep your password to yourself; bets placed while signed in to your account are yours.</li>
          <li>You can close your account at any time from <Link href="/account/security" className={link}>Security</Link>.</li>
        </Rules>
      </Section>

      <Section title="Money" id="rules-money">
        <Rules>
          <li>Your wallet is held in {rules.currency}.</li>
          <li>A single deposit or withdrawal is from {money(rules.fundingMinMinor)} to {money(rules.fundingMaxMinor)}.</li>
          <li>Winnings and returned stakes are paid into your wallet as soon as the bet settles.</li>
          <li>Withdrawals are requested from your <Link href="/account/wallet" className={link}>wallet</Link>. Some are reviewed by our staff before they are sent.</li>
        </Rules>
      </Section>

      <Section title="Placing a bet" id="rules-bets">
        <Rules>
          <li>We take {betTypes}. Prices are shown as decimal odds unless you choose another format on your profile: a stake of {money(String(10n ** BigInt(rules.currencyExponent) * 10n))} at 2.10 returns {money(String(10n ** BigInt(rules.currencyExponent) * 21n))}, stake included.</li>
          <li>The most you can stake on one bet is {money(rules.maxStakeMinor)}, and the most one bet can return is {money(rules.maxPayoutMinor)}.</li>
          <li>The bet slip quotes a price that is held for a few seconds. If the price moves before you confirm, the bet is placed only on the terms you chose: the exact price, a better price, or a small change.</li>
          {rules.liveDelaySeconds > 0 ? <li>Bets on events in play wait {rules.liveDelaySeconds} seconds before they are accepted, and are refused if the price or market changes in that time.</li> : null}
          {rules.partialAcceptance ? <li>If you allow it on the slip, we may accept part of a bet and refuse the rest. The refused part is never charged.</li> : null}
          <li>Once a bet is accepted it cannot be cancelled or changed.{rules.cashOut ? ' Where a cash-out offer is shown on My bets, you can take it to close the bet early.' : ''}</li>
        </Rules>
      </Section>

      <Section title="Settling a bet" id="rules-settlement">
        <Rules>
          <li>Bets are settled on the official result. Every result is entered by one member of staff and confirmed by a second before any bet is paid.</li>
          {rules.push ? <li>If a bet ties the line exactly (a push), your stake is returned.</li> : null}
          {rules.voids ? <li>If an event is abandoned or a selection is declared void, your stake on it is returned. In a parlay the void leg is removed and the rest stands.</li> : null}
          {rules.deadHeat ? <li>If two or more selections tie for a place (a dead heat), your stake is returned and the winnings are shared between the tied selections.</li> : null}
          <li>If a result is corrected after settlement, the bet is settled again on the corrected result and your wallet is adjusted.</li>
        </Rules>
      </Section>

      <Section title="Safer play" id="rules-safer-play">
        <Rules>
          <li>You can set deposit, stake, loss and session-time <Link href="/account/limits" className={link}>limits</Link> at any time.</li>
          <li>You can take a break or exclude yourself from <Link href="/account/responsible-play" className={link}>Safer play</Link>. While that is in force we take no bets and no deposits from you.</li>
          <li>Gambling problem? Call the {HELPLINE_NAME} free on <a href={HELPLINE_TEL} className={link}>{HELPLINE_NUMBER}</a> (24/7), or visit <a href={HELPLINE_URL} target="_blank" rel="noreferrer" className={link}>GamCare</a>. You can also block yourself from all UK-licensed gambling sites with <a href={GAMSTOP_URL} target="_blank" rel="noreferrer" className={link}>GAMSTOP</a>.</li>
        </Rules>
      </Section>

      <Section title="Privacy" id="rules-privacy">
        <Rules>
          <li>We keep your email, the identity details you gave us, your bets and your payments, because we need them to run your account and keep our records.</li>
          <li>Your identity details are stored encrypted and are shown only to staff who check accounts.</li>
          <li>We send marketing messages only if you tick the box for them. You can change that on your <Link href="/account/profile" className={link}>profile</Link>.</li>
          <li>You can ask for a copy of your data or a correction under Privacy requests on your profile.</li>
        </Rules>
      </Section>

      <Section title="Questions and disputes" id="rules-disputes">
        <Rules>
          <li>If you think a bet was settled wrongly or a payment is missing, open a case on the <Link href="/account/disputes" className={link}>Support</Link> page. We answer there and keep the full history with your account.</li>
        </Rules>
      </Section>
    </div>
  </CustomerShell>
}
