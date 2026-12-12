import { OperatorShell, TenantRequired } from '../components/OperatorShell'
import { EXPORT_NAMES, type ExportType } from '../../sportsbook/operations/data-export'
import { approvalTitle, dateTime, jsonText, statusText } from '../lib/format'
import { getOperatorContext, notFoundWhenForbidden, platformPrisma as prisma } from '../lib/operator'
import { allowedParam, pageFrom, PLATFORM_PAGE_SIZE, type PlatformSearchParams } from '../lib/paging'
import { dateRangeFrom, rangeWhere } from '../lib/dateRange'
import { ApprovalsPageClient } from './screens/ApprovalsPageClient'

const approvalStatuses = ['PENDING', 'APPROVED', 'REJECTED', 'EXPIRED'] as const

/**
 * The inbox is gated on canApproveSensitiveActions, but the ApprovalRequest list's
 * Keystone query access is canManageRoles, so a GraphQL read would show an
 * independent approver (who normally lacks role management) an empty inbox. Until
 * the backend grants approvers a scoped read, this stays a bounded, tenant-filtered,
 * server-only read (never a client-callable action); the client screen renders it.
 */
async function getApprovalInbox(tenantId: string, pendingPage: number, historyPage: number, status?: string, range: { gte?: Date; lt?: Date } = {}) {
  const order = [{ createdAt: 'desc' }, { id: 'desc' }]
  const historyWhere = { tenantId, ...(status ? { status } : {}), ...(range.gte || range.lt ? { createdAt: rangeWhere(range) } : {}) }
  const [pending, pendingTotal, history, historyTotal, approved, rejected, selfDecisions] = await Promise.all([
    prisma.approvalRequest.findMany({ where: { tenantId, status: 'PENDING' }, orderBy: order, take: PLATFORM_PAGE_SIZE, skip: (pendingPage - 1) * PLATFORM_PAGE_SIZE }),
    prisma.approvalRequest.count({ where: { tenantId, status: 'PENDING' } }),
    prisma.approvalRequest.findMany({ where: historyWhere, orderBy: order, take: PLATFORM_PAGE_SIZE, skip: (historyPage - 1) * PLATFORM_PAGE_SIZE }),
    prisma.approvalRequest.count({ where: historyWhere }),
    prisma.approvalRequest.count({ where: { tenantId, status: 'APPROVED' } }),
    prisma.approvalRequest.count({ where: { tenantId, status: 'REJECTED' } }),
    prisma.approvalRequest.count({ where: { tenantId, approverId: { not: '', equals: prisma.approvalRequest.fields.requesterId } } }),
  ])
  const actorIds = [...new Set([...pending, ...history].flatMap((item: any) => [item.requesterId, item.approverId, item.consumedById]).filter(Boolean))]
  const actors = actorIds.length ? await prisma.user.findMany({ where: { tenantId, id: { in: actorIds } }, select: { id: true, name: true } }) : []
  return { pending, pendingTotal, history, historyTotal, approved, rejected, selfDecisions, actors }
}

/** Server screen: authorizes the approver, loads the paged inbox and history and hands formatted rows to the client screen. */
export async function ApprovalsScreen({ searchParams }: { searchParams?: PlatformSearchParams } = {}) {
  const params = (await searchParams) ?? {}
  const historyPage = pageFrom(params)
  const pendingPage = pageFrom({ page: params.ppage })
  const status = allowedParam(params, 'status', approvalStatuses)
  // Approvers decide here. Staff who manage roles can already read approval requests, so they see the same page
  // without the decision form: they can follow what they asked for. Deciding stays checked on the server.
  const context = await getOperatorContext()
  const operator = context && (context.capabilities.canApproveSensitiveActions || context.capabilities.canManageRoles) ? context : null
  if (!operator) await notFoundWhenForbidden();
  if (!operator) return <OperatorShell active="Approvals" eyebrow="Independent control" title="Approval inbox"><TenantRequired /></OperatorShell>
  const range = dateRangeFrom(params)
  const inbox = await getApprovalInbox(operator.tenantId, pendingPage, historyPage, status, range)
  // Result requests: the approver reads the event and each outcome in words; the exact record stays below it.
  const resultEventIds = [...new Set(inbox.pending.map((item: any) => item.requestPayload?.result?.eventId).filter((id: unknown): id is string => typeof id === 'string' && id.length > 0))]
  const resultEvents = resultEventIds.length ? await prisma.event.findMany({ where: { tenantId: operator.tenantId, id: { in: resultEventIds } }, select: { id: true, name: true, from_Market_event: { select: { id: true, definitionKey: true, parameters: true, from_Selection_market: { select: { key: true, label: true } } } } } }) : []
  const summaryFor = (item: any): string[] | null => {
    const exported = String(item.action || '').startsWith('DATA_EXPORT:') ? item.requestPayload : null
    if (exported?.scope?.from && exported?.scope?.to) return [`Export: ${EXPORT_NAMES[exported.type as ExportType] ?? statusText(exported.type)}`, `Records from ${dateTime(exported.scope.from)} to ${dateTime(exported.scope.to)}`, `Sensitivity: ${statusText(exported.classification).toLowerCase()}. The requester can download the file as CSV for 7 days after it is built.`]
    const tax = String(item.action || '').startsWith('TAX_RULE:') ? item.requestPayload : null
    if (tax?.key && Number(tax.rateDenominator) > 0) return [`Tax rule: ${tax.key}`, `${Number(((Number(tax.rateNumerator) / Number(tax.rateDenominator)) * 100).toFixed(4))}% of ${({ STAKE: 'stake', WINNINGS: 'payout', GGR: 'stake minus payout' } as Record<string, string>)[tax.basis] ?? statusText(tax.basis).toLowerCase()}, ${statusText(tax.roundingRule).toLowerCase().replace(' at posting', '')}`, `Starts ${dateTime(tax.effectiveFrom)}`]
    const result = item.requestPayload?.result
    const event: any = result ? resultEvents.find((entry: any) => entry.id === result.eventId) : null
    if (!event || !Array.isArray(result.selections)) return null
    return [event.name, ...result.selections.map((row: any) => {
      const market = event.from_Market_event.find((entry: any) => entry.id === row.marketKey)
      const marketName = market ? (typeof market.parameters === 'object' && market.parameters?.name ? String(market.parameters.name) : statusText(String(market.definitionKey).replaceAll('-', '_'))) : 'Market'
      const selection = market?.from_Selection_market.find((entry: any) => entry.key === row.selectionKey)
      return `${marketName} · ${selection?.label || row.selectionKey}: ${statusText(row.outcome)}${row.factorNumerator ? ` ${row.factorNumerator}/${row.factorDenominator}` : ''}`
    })]
  }
  // Result approvals applied before the approval was marked used: the result version itself says whether it took effect.
  const historyResultIds = inbox.history.filter((item: any) => item.action === 'APPROVE_RESULT' && !item.consumedAt && typeof item.requestPayload?.resultVersionId === 'string').map((item: any) => String(item.requestPayload.resultVersionId))
  const appliedResultIds = new Set(historyResultIds.length ? (await prisma.resultVersion.findMany({ where: { tenantId: operator.tenantId, id: { in: historyResultIds }, status: { in: ['APPROVED', 'SUPERSEDED'] } }, select: { id: true } })).map((row: { id: string }) => row.id) : [])
  const appliedResult = (item: any) => item.action === 'APPROVE_RESULT' && appliedResultIds.has(String(item.requestPayload?.resultVersionId ?? ''))
  const actorName = (id: string) => inbox.actors.find((actor: any) => actor.id === id)?.name ?? "Former staff member"
  const now = new Date()
  return <OperatorShell active="Approvals" eyebrow="Independent control" title={operator.capabilities.canApproveSensitiveActions ? 'Approval inbox' : 'Approval requests'} tone={inbox.pendingTotal > 0 ? 'wait' : 'ok'} meta={`${inbox.pendingTotal} pending · ${inbox.historyTotal} in history`} tenantName={operator.tenantName}>
    <ApprovalsPageClient data={{
      pending: inbox.pending.map((item: any) => ({ id: item.id, title: approvalTitle(item.action), action: String(item.action), status: item.status, expired: Boolean(item.expiresAt && new Date(item.expiresAt) <= now), requester: actorName(item.requesterId), requestedAt: dateTime(item.createdAt), expiresAt: item.expiresAt ? dateTime(item.expiresAt) : 'Not recorded', reason: item.reason || '—', payloadHash: item.payloadHash, body: item.requestPayload !== null && item.requestPayload !== undefined ? jsonText(item.requestPayload) : null, summary: summaryFor(item), self: item.requesterId === operator.userId })),
      pendingTotal: inbox.pendingTotal, pendingPage,
      history: inbox.history.map((item: any) => ({ id: item.id, reference: (summaryFor(item) ?? []).join(' · ') || item.reason || '', payloadHash: item.payloadHash, action: approvalTitle(item.action), createdAt: dateTime(item.createdAt), requester: actorName(item.requesterId), approver: item.approverId ? actorName(item.approverId) : '—', applied: item.consumedAt ? `Applied by ${actorName(item.consumedById)} · ${dateTime(item.consumedAt)}` : null, status: item.status, consumed: Boolean(item.consumedAt) || appliedResult(item), approvedButExpired: item.status === 'APPROVED' && !appliedResult(item) && Boolean(item.expiresAt && new Date(item.expiresAt) <= now) })),
      historyTotal: inbox.historyTotal, historyPage, status, range: { from: range.from, to: range.to }, pageSize: PLATFORM_PAGE_SIZE,
      approved: inbox.approved, rejected: inbox.rejected, selfDecisions: inbox.selfDecisions, statuses: approvalStatuses, canDecide: operator.capabilities.canApproveSensitiveActions,
    }} />
  </OperatorShell>
}
