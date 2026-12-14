'use client'

import { betReference } from '@/features/sportsbook/domain/references'
import { useState } from 'react'
import type { BetsResponse, CustomerSessionSummary } from '@/features/sportsbook/customer/contracts'
import {
  AccountPageHeader,
  AuthenticationRequired,
  ErrorPanel,
  LoadingPanel,
  isClosedError,
} from '../../components/AccountStates'
import { CustomerShell } from '../../components/CustomerShell'
import { Dot, Empty, Ledger, Notice, Pill, PillLink, Track, label, toneFor } from '../../components/kit'
import {
  customerApi,
  formatDate,
  formatMinor,
  formatOdds,
  partLabel,
  shortId,
  useCustomerResource,
  useFrozenSubmission,
  customerMessage,
  customerCopy,
} from '../../lib/customer-api'

type CashOffer = {
  offerId: string
  wagerId: string
  amountMinor: string
  currency: string
  portionNumerator: string
  portionDenominator: string
  feeMinor: string
  valuationHash: string
  expiresAt: string
}
export function BetsScreen() {
  const frozen = useFrozenSubmission()
  const session = useCustomerResource<CustomerSessionSummary>('/api/sportsbook/session')
  const [betView, setBetView] = useState<'All' | 'Open' | 'Settled'>('All')
  const [betCursors, setBetCursors] = useState<string[]>([])
  // Paged with a stable server cursor so older bets stay reachable.
  const bets = useCustomerResource<BetsResponse>(
    session.data?.authenticated
      ? `/api/sportsbook/bets${betCursors.length ? `?cursor=${encodeURIComponent(betCursors[betCursors.length - 1])}` : ''}`
      : null,
  )
  const signedOut = session.data?.authenticated === false
  const [cashOffers, setCashOffers] = useState<Record<string, CashOffer>>({}),
    [cashPending, setCashPending] = useState(''),
    [cashMessage, setCashMessage] = useState('')
  async function requestCashOut(wagerId: string, portionBps: number) {
    setCashPending(wagerId)
    setCashMessage('')
    try {
      const offer = await customerApi<CashOffer>('/api/sportsbook/cashout', {
        method: 'POST',
        body: JSON.stringify({ wagerId, portionBps }),
      })
      setCashOffers((current) => ({ ...current, [wagerId]: offer }))
    } catch (error) {
      setCashMessage(customerMessage(error, 'No cash-out offer is available right now.'))
    } finally {
      setCashPending('')
    }
  }
  async function acceptCashOut(wagerId: string) {
    const offer = cashOffers[wagerId]
    if (!offer) return
    setCashPending(wagerId)
    setCashMessage('')
    try {
      const result = await frozen.submit<{ amountMinor: string; currency: string; fullyClosed: boolean }>(
        `cashout:${offer.offerId}`,
        '/api/sportsbook/cashout',
        'PUT',
        (idempotencyKey) => ({ offerId: offer.offerId, idempotencyKey }),
        'cashout',
      )
      setCashMessage(
        `${result.fullyClosed ? 'Full' : 'Partial'} cash-out accepted for ${formatMinor(result.amountMinor, result.currency)}.`,
      )
      setCashOffers((current) => {
        const next = { ...current }
        delete next[wagerId]
        return next
      })
      bets.reload()
      session.reload()
    } catch (error) {
      setCashMessage(customerMessage(error, 'The cash-out wasn’t accepted. Get a new offer.'))
    } finally {
      setCashPending('')
    }
  }

  const pageBets =
    bets.data?.bets.filter(
      (bet) =>
        betView === 'All' ||
        (betView === 'Settled'
          ? bet.status === 'SETTLED'
          : ['ACCEPTED', 'OPEN', 'PARTIALLY_CASHED_OUT'].includes(bet.status)),
    ) ?? []
  return (
    <CustomerShell
      current="bets"
      authenticated={Boolean(session.data?.authenticated)}
      accountReference={session.data?.accountReference}
      closed={isClosedError(session.error)}
    >
      <AccountPageHeader title="My bets" meta={bets.data ? `${bets.data.bets.length} on this page` : undefined} />
      {(session.loading || bets.loading) && <LoadingPanel label="Loading your bets" />}
      {signedOut && <AuthenticationRequired message="Review your open bets, results and cash-outs." />}
      {bets.error && <ErrorPanel error={bets.error} retry={bets.reload} />}
      {bets.data && bets.data.bets.length === 0 && betCursors.length === 0 && (
        <div className="mt-6">
          <Empty>No bets yet</Empty>
          <div className="mt-4 flex justify-center">
            <Track>
              <PillLink href="/" variant="primary">
                Browse prices
              </PillLink>
            </Track>
          </div>
        </div>
      )}
      {cashMessage && <Notice className="mt-6">{cashMessage}</Notice>}
      {bets.data && bets.data.bets.length > 0 && (
        <>
          <div className="mt-6">
            <Track label="Filter this page">
              {(['All', 'Open', 'Settled'] as const).map((item) => (
                <Pill key={item} variant="flat" aria-pressed={betView === item} onClick={() => setBetView(item)}>
                  {item}
                </Pill>
              ))}
            </Track>
          </div>
          {!pageBets.length && <Empty>No {betView.toLowerCase()} bets on this page.</Empty>}
          <div className="bet-grid">
            {pageBets.map((bet) => {
              const open = ['ACCEPTED', 'OPEN', 'PARTIALLY_CASHED_OUT'].includes(bet.status),
                multi = bet.legs.length > 1
              return (
                <article key={bet.id} className="bet-record" data-open={open}>
                  <div className="px-5">
                    <div className="min-w-0 py-4 md:pr-5">
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        <span className="font-semibold  text-sb-mute">
                          {multi ? `${label(bet.structure)} · ${bet.legs.length} picks` : 'Single bet'}
                        </span>
                        <span className="tabular-nums text-sb-mute">{formatDate(bet.acceptedAt ?? bet.createdAt)}</span>
                        <span className="tabular-nums font-semibold text-sb-ink">{betReference(bet.id)}</span>
                      </p>
                      <h2 className="mt-1.5 break-words font-sb-display text-xl font-semibold leading-tight ">
                        <Dot tone={toneFor(bet.status)} />
                        {multi ? `${bet.legs.length}-pick ${label(bet.structure).toLowerCase()}` : bet.eventName}
                      </h2>
                      {multi ? (
                        bet.parts.length <= 1 && (
                          <p className="mt-1 break-words text-sm">
                            <span className="text-sb-mute">Combined price</span>{' '}
                            <span className="ml-1 tabular-nums font-semibold ">{formatOdds(bet.decimalOdds)}</span>
                          </p>
                        )
                      ) : (
                        <p className="mt-1 break-words text-sm">
                          <span className="font-semibold">{bet.selectionName}</span>{' '}
                          <span className="text-sb-mute">· {bet.marketName}</span>{' '}
                          <span className="ml-1 tabular-nums font-semibold ">@ {formatOdds(bet.decimalOdds)}</span>
                        </p>
                      )}
                      <p className="mt-2 text-xs font-semibold  text-sb-mute">{label(bet.status)}</p>
                      {bet.priceEvidenceSource === 'QUOTED' && (
                        <p className="mt-2 text-xs text-sb-mute">
                          {bet.status === 'REJECTED'
                            ? 'Quoted terms · no stake reserved'
                            : 'Quoted prices · accepted price per selection unavailable'}
                        </p>
                      )}
                      {multi && (
                        <ol className="mt-3 divide-y divide-sb-line border-l-2 border-sb-line pl-3.5">
                          {bet.legs.map((leg) => (
                            <li
                              key={`${leg.index}:${leg.priceSnapshotId}`}
                              className="flex items-start justify-between gap-3 py-2.5 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold">
                                  {leg.live && <Dot tone="live" />}
                                  {leg.index + 1}. {leg.selectionName}
                                </p>
                                <p className="mt-0.5 truncate text-sb-mute">
                                  {leg.eventName} · {leg.marketName}
                                  {leg.line ? ` · ${leg.line}` : ''}
                                </p>
                              </div>
                              <span className="shrink-0 tabular-nums text-sm font-semibold ">
                                {formatOdds(leg.decimalOdds)}
                              </span>
                            </li>
                          ))}
                        </ol>
                      )}
                      {bet.parts.length > 1 && (
                        <ul className="mt-3 space-y-1 tabular-nums text-xs">
                          {bet.parts.map((part, _i, all) => (
                            <li key={part.id} className="flex flex-wrap justify-between gap-2">
                              <span className="text-sb-mute">
                                <Dot tone={toneFor(part.status)} />
                                {partLabel(part.key, all.length)} · {formatMinor(part.stakeMinor, bet.currency)} @{' '}
                                {formatOdds(part.decimalOdds)}
                              </span>
                              <span>{formatMinor(part.potentialReturnMinor, bet.currency)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      {bet.cashOut && (
                        <p className="mt-3 text-xs font-semibold">
                          <Dot tone="win" />
                          Cash-out {bet.cashOut.acceptedPortion} ·{' '}
                          <span className="tabular-nums">{formatMinor(bet.cashOut.acceptedMinor, bet.currency)}</span>
                        </p>
                      )}
                      {bet.cashOutHistory.length > 0 && (
                        <div className="mt-3">
                          <p className="text-xs font-semibold  text-sb-mute">Cash-out history</p>
                          <ul className="mt-1.5 space-y-1 tabular-nums text-xs text-sb-mute">
                            {bet.cashOutHistory.map((item) => (
                              <li key={item.id} className="break-all">
                                {item.reversalOfId
                                  ? `Reversal of ${shortId(item.reversalOfId)}`
                                  : item.reversedById
                                    ? `Reversed by ${shortId(item.reversedById)}`
                                    : 'Accepted'}{' '}
                                · {formatMinor(item.amountMinor, item.currency)} · {formatDate(item.acceptedAt)}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {bet.rejectionCode && (
                        <p role="status" className="mt-3 text-xs font-semibold text-red-800">
                          <Dot tone="alert" />
                          {bet.rejectionCode === 'PARTIAL_ACCEPTANCE'
                            ? `Partly accepted · parts not accepted: ${bet.rejectedPartIndexes.map((index: number) => `#${Number(index) + 1}`).join(', ')}`
                            : `Not accepted. ${customerCopy[bet.rejectionCode] ?? 'No stake was taken.'}`}
                        </p>
                      )}
                    </div>
                    <dl className="grid grid-cols-2 gap-3 rounded-xl bg-sb-paper p-4 mb-4">
                      <div>
                        <dt className="text-xs font-semibold  text-sb-mute">Stake</dt>
                        <dd className="mt-0.5 tabular-nums text-lg font-semibold ">
                          {formatMinor(bet.stakeMinor, bet.currency)}
                        </dd>
                      </div>
                      {bet.status === 'VOID' ? (
                        <div>
                          <dt className="text-xs font-semibold  text-sb-mute">Stake returned</dt>
                          <dd className="mt-0.5 tabular-nums text-lg font-semibold ">
                            {formatMinor(bet.stakeMinor, bet.currency)}
                          </dd>
                        </div>
                      ) : (
                        <div>
                          <dt className="text-xs font-semibold  text-sb-mute">
                            {['SETTLED', 'CASHED_OUT', 'REJECTED'].includes(bet.status) ? 'Potential return' : 'Return'}
                          </dt>
                          <dd className="mt-0.5 tabular-nums text-lg font-semibold ">
                            {formatMinor(bet.potentialReturnMinor, bet.currency)}
                          </dd>
                        </div>
                      )}
                      {bet.netRemainingStakeMinor !== null && bet.status !== 'VOID' && (
                        <div>
                          <dt className="text-xs font-semibold  text-sb-mute">Stake after cash-out</dt>
                          <dd className="mt-0.5 tabular-nums font-semibold ">
                            {formatMinor(bet.netRemainingStakeMinor, bet.currency)}
                          </dd>
                        </div>
                      )}
                      {bet.payoutMinor !== null && (
                        <div>
                          <dt className="text-xs font-semibold  text-sb-mute">Paid</dt>
                          <dd className="mt-0.5 tabular-nums text-lg font-semibold  text-sb-win">
                            {formatMinor(bet.payoutMinor, bet.currency)}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </div>
                  {open && (
                    <div className="border-t border-sb-line px-4 py-3 sm:px-5">
                      {cashOffers[bet.id] ? (
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <p className="text-sm font-semibold">
                              <Dot tone="info" />
                              Cash-out offer ·{' '}
                              <span className="tabular-nums">
                                {formatMinor(cashOffers[bet.id].amountMinor, bet.currency)}
                              </span>
                            </p>
                            <p className="mt-0.5 tabular-nums text-xs text-sb-mute">
                              Expires {formatDate(cashOffers[bet.id].expiresAt)}
                            </p>
                          </div>
                          <Track>
                            <Pill
                              variant="primary"
                              size="sm"
                              onClick={() => acceptCashOut(bet.id)}
                              disabled={cashPending === bet.id}
                            >
                              {cashPending === bet.id ? 'Revalidating…' : 'Accept offer'}
                            </Pill>
                          </Track>
                        </div>
                      ) : (
                        <Track label="Cash out">
                          <Pill
                            size="sm"
                            onClick={() => requestCashOut(bet.id, 5000)}
                            disabled={cashPending === bet.id}
                          >
                            Cash out 50%
                          </Pill>
                          <Pill
                            size="sm"
                            onClick={() => requestCashOut(bet.id, 10000)}
                            disabled={cashPending === bet.id}
                          >
                            Cash out all
                          </Pill>
                        </Track>
                      )}
                    </div>
                  )}
                  <details className="border-t border-sb-line px-4 text-xs text-sb-mute sm:px-5 [&[open]]:pb-3">
                    <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-sb-ink">
                      Bet details
                    </summary>
                    <Ledger
                      className="mt-2 text-xs"
                      rows={[
                        ['Bet reference', betReference(bet.id)],
                        ...(bet.settlementEvidence
                          ? ([
                              ['Settlement', label(bet.settlementOutcome ?? bet.settlementEvidence.outcome)],
                              [
                                'Payout',
                                formatMinor(
                                  bet.settlementEvidence.payoutMinor,
                                  bet.currency,
                                  bet.settlementEvidence.currencyExponent,
                                ),
                              ],
                            ] as Array<[string, string]>)
                          : bet.status === 'SETTLED' && bet.settlementOutcome
                            ? ([
                                ['Settlement', label(bet.settlementOutcome)],
                                ...(bet.payoutMinor !== null
                                  ? [['Payout', formatMinor(bet.payoutMinor, bet.currency)]]
                                  : []),
                              ] as Array<[string, string]>)
                            : []),
                      ]}
                    />
                  </details>
                  {['ACCEPTED', 'OPEN', 'GRADED', 'SETTLED', 'VOID', 'PARTIALLY_CASHED_OUT', 'CASHED_OUT'].includes(
                    bet.status,
                  ) && <div className="sr-only">Accepted bet {betReference(bet.id)}</div>}
                </article>
              )
            })}
          </div>
        </>
      )}
      {bets.data && (betCursors.length > 0 || bets.data.nextCursor) && (
        <nav aria-label="Bet pages" className="mt-4">
          <Track>
            <Pill
              size="sm"
              disabled={betCursors.length === 0 || bets.loading}
              onClick={() => setBetCursors((current) => current.slice(0, -1))}
            >
              Newer
            </Pill>
            <Pill
              size="sm"
              disabled={!bets.data.nextCursor || bets.loading}
              onClick={() => {
                const next = bets.data?.nextCursor
                if (next) setBetCursors((current) => [...current, next])
              }}
            >
              Older
            </Pill>
          </Track>
        </nav>
      )}
    </CustomerShell>
  )
}
