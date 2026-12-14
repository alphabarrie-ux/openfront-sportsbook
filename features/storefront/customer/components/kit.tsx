import Link from 'next/link'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type Tone = 'live' | 'win' | 'wait' | 'alert' | 'info' | 'off'

const toneClass: Record<Tone, string> = {
  live: 'bg-sb-live',
  win: 'bg-sb-win',
  wait: 'bg-sb-wait',
  alert: 'bg-sb-live',
  info: 'bg-sb-brand',
  off: 'bg-sb-mute/60',
}

/** Inline dot that sits on the title line, before the title text. */
export function Dot({ tone, className }: { tone: Tone; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'mr-2 inline-block size-2 shrink-0 rounded-full align-[0.2em]',
        tone === 'live' && 'motion-safe:animate-pulse',
        toneClass[tone],
        className,
      )}
    />
  )
}

/** Status values from the API, mapped to a dot tone. Unknown values are neutral, never "good". */
export function toneFor(status: string | null | undefined): Tone {
  const value = String(status ?? '').toUpperCase()
  if (['LIVE', 'IN_PLAY'].includes(value)) return 'live'
  if (
    [
      'ACTIVE',
      'APPROVED',
      'ACCEPTED',
      'OPEN',
      'SUCCEEDED',
      'SETTLED',
      'ALLOW',
      'COMPLETED',
      'RESOLVED',
      'CLAIMED',
      'AWARDED',
      'CASHED_OUT',
      'ELIGIBLE',
      'CURRENT',
      'VERIFIED',
      'WON',
      'WIN',
    ].includes(value)
  )
    return 'win'
  if (
    [
      'PENDING',
      'IN_PROGRESS',
      'PROCESSING',
      'VERIFYING',
      'TRIAGED',
      'WAITING_CUSTOMER',
      'WAITING_OPERATOR',
      'PARTIALLY_ACCEPTED',
      'PARTIALLY_CASHED_OUT',
      'GRADED',
      'REQUESTED',
      'SUSPENDED',
      'REVIEW',
      'EXPIRED',
    ].includes(value)
  )
    return 'wait'
  if (['REJECTED', 'FAILED', 'DENY', 'DENIED', 'BLOCKED', 'RESTRICTED', 'LOST', 'LOSE', 'REVOKED'].includes(value))
    return 'alert'
  return 'off'
}

export const label = (value: string | null | undefined) => {
  const text = String(value ?? '')
    .replaceAll('_', ' ')
    .toLowerCase()
  return text ? text[0].toUpperCase() + text.slice(1) : '—'
}

export function Track({
  children,
  className,
  label: ariaLabel,
  block = false,
  dark = false,
}: {
  children: ReactNode
  className?: string
  label?: string
  block?: boolean
  dark?: boolean
}) {
  return (
    <div
      role={ariaLabel ? 'group' : undefined}
      aria-label={ariaLabel}
      className={cn(
        'max-w-full flex-wrap items-center gap-2',
        dark ? 'border-white/20' : 'border-sb-line',
        block ? 'flex w-full [&>*]:flex-1' : 'inline-flex',
        className,
      )}
    >
      {children}
    </div>
  )
}

export type PillVariant = 'raised' | 'primary' | 'flat' | 'danger' | 'flatDark'

export function pillClass(variant: PillVariant = 'raised', size: 'sm' | 'md' | 'lg' = 'md') {
  return cn(
    'inline-flex min-w-0 select-none items-center justify-center gap-1.5 whitespace-nowrap font-semibold transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
    size === 'sm'
      ? 'min-h-11 min-w-11 px-3 text-xs md:min-h-9 md:min-w-0'
      : size === 'lg'
        ? 'min-h-12 px-6 text-sm'
        : 'min-h-11 px-4 text-sm md:min-h-10',
    (variant === 'raised' || variant === 'primary' || variant === 'danger') && 'rounded-xl border',
    variant === 'raised' && 'border-sb-ink/25 bg-sb-card text-sb-ink hover:border-sb-ink',
    variant === 'primary' && 'border-sb-brand bg-sb-brand text-sb-paper hover:brightness-110',
    variant === 'danger' && 'border-sb-live/50 bg-sb-card text-sb-live hover:border-sb-live',
    variant === 'flat' &&
      'rounded-lg bg-sb-well text-sb-mute hover:text-sb-ink aria-pressed:bg-sb-soft aria-pressed:text-sb-brand aria-selected:text-sb-brand aria-[current=page]:text-sb-brand',
    variant === 'flatDark' &&
      '-mb-px border-b-2 border-transparent text-white/65 hover:text-white aria-pressed:border-white aria-pressed:text-white aria-[current=page]:border-white aria-[current=page]:text-white',
  )
}

export function Pill({
  variant = 'raised',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: PillVariant; size?: 'sm' | 'md' | 'lg' }) {
  return <button type={type} className={cn(pillClass(variant, size), className)} {...props} />
}

export function PillLink({
  href,
  variant = 'raised',
  size = 'md',
  className,
  children,
  current,
}: {
  href: string
  variant?: PillVariant
  size?: 'sm' | 'md' | 'lg'
  className?: string
  children: ReactNode
  current?: boolean
}) {
  return (
    <Link href={href} aria-current={current ? 'page' : undefined} className={cn(pillClass(variant, size), className)}>
      {children}
    </Link>
  )
}

/** Page title in display type, with an optional status dot on the title line. */
export function PageTitle({
  title,
  tone,
  meta,
  aside,
}: {
  title: ReactNode
  tone?: Tone
  meta?: ReactNode
  aside?: ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="break-words font-sb-display text-3xl font-semibold leading-none tracking-tight text-sb-ink sm:text-4xl">
          {tone ? <Dot tone={tone} className="size-2.5 align-[0.35em]" /> : null}
          {title}
        </h1>
        {meta ? <p className="mt-2 text-sm tabular-nums text-sb-mute">{meta}</p> : null}
      </div>
      {aside}
    </div>
  )
}

export function Section({
  title,
  tone,
  count,
  actions,
  children,
  id,
  className,
}: {
  title: ReactNode
  tone?: Tone
  count?: ReactNode
  actions?: ReactNode
  children: ReactNode
  id?: string
  className?: string
}) {
  return (
    <section aria-labelledby={id} className={cn('module', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sb-line pb-3">
        <h2 id={id} className="font-sb-display text-lg font-semibold  text-sb-ink">
          {tone ? <Dot tone={tone} /> : null}
          {title}
          {count !== undefined ? (
            <span className="ml-2 text-sm font-normal tabular-nums text-sb-mute">{count}</span>
          ) : null}
        </h2>
        {actions}
      </div>
      <div className="pt-4">{children}</div>
    </section>
  )
}

export function Readouts({
  items,
  className,
}: {
  items: Array<{ label: string; value: ReactNode; tone?: Tone; sub?: ReactNode }>
  className?: string
}) {
  return (
    <dl
      className={cn(
        'readouts grid grid-cols-2 gap-3',
        items.length >= 4 ? 'lg:grid-cols-4' : items.length === 3 ? 'sm:grid-cols-3' : '',
        className,
      )}
    >
      {items.map((item) => (
        <div key={item.label} className="min-w-0 rounded-xl bg-sb-well p-4">
          <dt className="truncate text-xs font-semibold text-sb-mute">
            {item.tone ? <Dot tone={item.tone} /> : null}
            {item.label}
          </dt>
          <dd className="mt-1 truncate text-xl font-semibold tabular-nums text-sb-ink sm:text-2xl">{item.value}</dd>
          {item.sub ? <dd className="mt-0.5 text-pretty break-words text-xs text-sb-mute">{item.sub}</dd> : null}
        </div>
      ))}
    </dl>
  )
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('min-w-0 rounded-md bg-sb-card ring-1 ring-sb-line', className)}>{children}</div>
}

export function Notice({
  tone = 'status',
  children,
  className,
}: {
  tone?: 'status' | 'alert' | 'ok'
  children: ReactNode
  className?: string
}) {
  return (
    <div
      role={tone === 'alert' ? 'alert' : 'status'}
      className={cn(
        'rounded-xl px-3.5 py-2.5 text-sm',
        tone === 'alert'
          ? 'bg-red-50 text-red-900 ring-1 ring-red-200'
          : tone === 'ok'
            ? 'bg-emerald-50 text-emerald-950 ring-1 ring-emerald-200'
            : 'bg-sb-well text-sb-ink',
        className,
      )}
    >
      <Dot tone={tone === 'alert' ? 'alert' : tone === 'ok' ? 'win' : 'info'} />
      {children}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="border-t border-sb-line py-6 text-sm text-sb-mute">{children}</p>
}

/** Key/value rows with mono values. */
export function Ledger({ rows, className }: { rows: Array<[ReactNode, ReactNode]>; className?: string }) {
  return (
    <dl className={cn('divide-y divide-sb-line text-sm', className)}>
      {rows.map(([key, value], index) => (
        <div key={index} className="flex min-w-0 items-baseline justify-between gap-4 py-2">
          <dt className="shrink-0 text-sb-mute">{key}</dt>
          <dd className="min-w-0 break-all text-right font-medium tabular-nums text-sb-ink">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export const fieldClass =
  'min-h-11 w-full min-w-0 rounded-lg border border-sb-ink/25 bg-sb-paper px-3 text-base text-sb-ink md:text-sm placeholder:text-sb-mute/70 focus-visible:border-sb-brand disabled:opacity-60'
export const labelClass = 'grid min-w-0 gap-1.5 text-xs font-semibold text-sb-mute'
// A 44px tap area drawn as a 20px box: negative margins keep the row layout the same as a 20px checkbox.
export const checkClass =
  '-mx-3 -mb-3 -mt-2.5 size-11 shrink-0 cursor-pointer appearance-none rounded-lg bg-[url(/check-off.svg)] bg-center bg-no-repeat checked:bg-[url(/check-on.svg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sb-brand disabled:cursor-not-allowed disabled:opacity-50'
