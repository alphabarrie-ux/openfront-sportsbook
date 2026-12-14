'use client'

import { Arena } from './Arena'
import { LoaderCircle, RefreshCw } from 'lucide-react'
import type { ReactNode } from 'react'
import type { CustomerApiError } from '../lib/customer-api'
import { Dot, Pill, PillLink, PageTitle, Track, type Tone } from './kit'
import { useAgeLine } from './StorefrontBrand'

export function AccountPageHeader({
  title,
  tone,
  meta,
  aside,
}: {
  title: string
  tone?: Tone
  meta?: ReactNode
  aside?: ReactNode
}) {
  return <PageTitle title={title} tone={tone} meta={meta} aside={aside} />
}

export function LoadingPanel({ label = 'Loading' }: { label?: string }) {
  return (
    <div
      role="status"
      className="mt-6 flex min-h-40 items-center justify-center border-t border-sb-line text-sm text-sb-mute"
    >
      <LoaderCircle aria-hidden="true" className="mr-2 size-5 animate-spin motion-reduce:animate-none" />
      {label}
    </div>
  )
}

/** Operator readiness failures are surfaced as normal service errors. */
export const isClosedError = (error: CustomerApiError | null | undefined) =>
  Boolean(error && ['OPERATOR_NOT_LICENSED', 'PAYMENTS_NOT_CONFIGURED', 'GEO_BLOCKED'].includes(error.code))

export function ClosedPanel({ coupon = false }: { coupon?: boolean }) {
  const ageLine = useAgeLine()
  const actions = (
    <div className="mt-5">
      <Track>
        {coupon ? (
          <>
            <PillLink href="/sports" size="sm" variant="primary">
              Browse sports
            </PillLink>
            <PillLink href="/account/responsible-play" size="sm">
              Safer play
            </PillLink>
          </>
        ) : (
          <>
            <PillLink href="/" size="sm" variant="primary">
              Back to the board
            </PillLink>
            <PillLink href="/sports" size="sm">
              Browse sports
            </PillLink>
          </>
        )}
      </Track>
    </div>
  )
  return (
    <div role="status" className="mt-6 rounded-xl bg-sb-card px-5 py-6 ring-1 ring-sb-ink/15 sm:px-6">
      <p className="font-sb-display text-2xl font-semibold leading-none text-sb-ink">
        <Dot tone="off" />
        Betting closed
      </p>
      <p className="mt-3 max-w-prose text-sm leading-relaxed text-sb-ink">Betting is currently unavailable.</p>
      <p className="mt-2 max-w-prose text-sm leading-relaxed text-sb-mute">{ageLine}</p>
      {actions}
    </div>
  )
}

export function ErrorPanel({ error, retry }: { error: CustomerApiError; retry: () => void }) {
  if (error.status === 401) return <AuthenticationRequired />
  if (isClosedError(error)) return <ClosedPanel />
  return (
    <div role="alert" className="mt-6 rounded-xl bg-red-50 p-5 text-sm text-red-950 ring-1 ring-red-200">
      <p className="font-semibold">
        <Dot tone="alert" />
        Couldn’t load this page
      </p>
      <div className="mt-4">
        <Track>
          <Pill size="sm" onClick={retry}>
            <RefreshCw aria-hidden="true" />
            Retry
          </Pill>
        </Track>
      </div>
    </div>
  )
}

export function AuthenticationRequired({
  message = 'Sign in to manage your account and view your activity.',
}: {
  message?: string
}) {
  const age = useAgeLine()
  return (
    <div className="gate">
      <Arena sport="basketball" />
      <div>
        <h2>{message}</h2>
        <p>{age}</p>
        <Track>
          <PillLink href="/account/auth?mode=login" variant="primary">
            Sign in
          </PillLink>
          <PillLink href="/account/auth">Create account</PillLink>
        </Track>
      </div>
    </div>
  )
}
