import type { ReactNode } from 'react'
import { ExternalGateNotice, OperatorShell, TenantRequired } from '../components/OperatorShell'
import { MutationForm } from '../components/MutationForm'
import { ReadFailed } from '../components/ReadFailed'
import { WorkflowNote } from '../components/WorkflowUI'
import { statusText, dateTime, displayTimeZone, localInputValue, money, moneyTotals, shortId } from '../lib/format'
import { playerLabels, playerLabelText } from '../lib/players'
import { betReference } from '../../sportsbook/domain/references'
import { searchFrom } from '../lib/graphql'
import { getOperatorContext, notFoundWhenForbidden, platformPrisma as prisma } from '../lib/operator'
import { allowedParam, pageFrom, PLATFORM_PAGE_SIZE, type PlatformSearchParams } from '../lib/paging'
import { getReconciliationWorkspace } from './actions'
import { openDifferenceTotals } from '../lib/aggregates'
import { dateRangeFrom, rangeWhereGql } from '../lib/dateRange'
import { ReconciliationPageClient } from './screens/ReconciliationPageClient'

const itemStatuses = ['OPEN', 'MATCHED', 'RESOLVED'] as const

/** Server screen: authorizes finance, reads the exception worklist, safeguarding and adjustment lists through GraphQL, renders the command forms. */
function defaultControlWindow(now = new Date()) {
  return { from: new Date(now.getTime() - 86_400_000).toISOString(), to: new Date(now.getTime() + 60_000).toISOString() }
}

export async function ReconciliationScreen({ searchParams }: { searchParams?: PlatformSearchParams } = {}) {
  const params = (await searchParams) ?? {}
  const operator = await getOperatorContext('canManageFinance')
  if (!operator) await notFoundWhenForbidden();
  if (!operator) return <OperatorShell active="Reconciliation" title="Reconciliation & safeguarding"><TenantRequired/></OperatorShell>
  const items = { page: pageFrom(params), pageSize: PLATFORM_PAGE_SIZE }, controls = { page: pageFrom({ page: params.cpage }), pageSize: 25 }, adjustments = { page: pageFrom({ page: params.apage }), pageSize: 25 }
  const search = searchFrom(params), status = allowedParam(params, 'status', itemStatuses)
  const range = dateRangeFrom(params)
  const result = await getReconciliationWorkspace({ items, controls, adjustments, search, status, range: rangeWhereGql(range) })
  const shell = (children: ReactNode, state?: { tone: 'ok' | 'alert'; meta: string }) => <OperatorShell active="Reconciliation" title="Reconciliation & safeguarding" tenantName={operator.tenantName} tone={state?.tone ?? 'alert'} meta={state?.meta}>{children}</OperatorShell>
  if (!result.success) return shell(<ReadFailed subject="reconciliation records"/>)
  const data = result.data
  // Server component: the default control window is taken once per request (last 24h up to a minute ahead).
  const controlWindow = defaultControlWindow()
  const adjustmentPlayers = await playerLabels(operator.tenantId, data.adjustments.map((item) => item.account?.player?.id))
  // Exact absolute open differences per currency over every OPEN item (server-only SQL, finance + tenant re-checked).
  const differences = await openDifferenceTotals(operator)
  // Pickers instead of typed ids: every ledger account, and adjustments a second person has already approved.
  const [ledgerAccounts, approvedAdjustments] = await Promise.all([
    prisma.ledgerAccount.findMany({ where: { tenantId: operator.tenantId, status: 'ACTIVE' }, orderBy: [{ playerId: { sort: 'asc', nulls: 'first' } }, { key: 'asc' }], take: 300, select: { id: true, key: true, currency: true, playerId: true } }),
    prisma.ledgerAdjustmentRequest.findMany({ where: { tenantId: operator.tenantId, status: 'PENDING', approvalRequest: { is: { status: 'APPROVED', consumedAt: null, expiresAt: { gt: new Date() } } } }, orderBy: { createdAt: 'asc' }, take: 20, include: { account: { select: { key: true, playerId: true } } } }),
  ])
  const accountPlayers = await playerLabels(operator.tenantId, [...ledgerAccounts, ...approvedAdjustments.map((item: any) => item.account)].map((item: any) => item?.playerId))
  const accountLabel = (account: any) => `${statusText(account?.key)}${account?.playerId ? ` · ${playerLabelText(accountPlayers.get(account.playerId))}` : ''}`
  const zone = displayTimeZone()
  const forms = <><div className="grid gap-4 xl:grid-cols-3">
    <MutationForm compact title="Check the books balance" description="Checks that every journal in the period has equal debits and credits. Differences open as items above." mutation={`mutation($type:String!,$windowFrom:String!,$windowTo:String!){runReconciliation(type:$type,windowFrom:$windowFrom,windowTo:$windowTo)}`} fields={[{name:'type',label:'Check',type:'hidden',defaultValue:'JOURNAL_BALANCE'},{name:'windowFrom',label:`From (${zone})`,type:'datetime-local',defaultValue:localInputValue(new Date(controlWindow.from))},{name:'windowTo',label:`To (${zone})`,type:'datetime-local',defaultValue:localInputValue(new Date(controlWindow.to))}]} submitLabel="Run check" successMessage="Check run and saved."/>
    <MutationForm compact title="Compare customer funds" description="Compares the balance you hold for customers with what the ledger says customers are owed." mutation={`mutation($accountId:ID!,$assetMinor:String!,$asOf:String!){runSafeguardingReconciliation(accountId:$accountId,assetMinor:$assetMinor,asOf:$asOf)}`} fields={[{name:'accountId',label:'Customer funds account',type:'select',options:data.accounts.filter((item)=>item.status==='ACTIVE').map((item)=>({label:`${item.accountReference||'Account'} · ${item.currency||''}`,value:item.id})),emptyOptionsMessage:'No customer funds account set up yet.'},{name:'assetMinor',label:'Balance held, from the bank statement',transform:'money',defaultValue:'0'},{name:'asOf',label:`As of (${zone})`,type:'datetime-local',defaultValue:localInputValue(new Date())}]} submitLabel="Compare balances" successMessage="Comparison saved."/>
    <MutationForm compact title="Request a ledger adjustment" description="A second person approves it before it is posted." mutation={`mutation($accountId:ID!,$amountMinor:String!,$direction:String!,$reasonCode:String!,$evidence:String!){requestLedgerAdjustment(accountId:$accountId,amountMinor:$amountMinor,direction:$direction,reasonCode:$reasonCode,evidence:$evidence)}`} fields={[{name:'accountId',label:'Ledger account',type:'select',options:ledgerAccounts.map((account:any)=>({label:`${accountLabel(account)} · ${account.currency}`,value:account.id}))},{name:'amountMinor',label:'Amount',transform:'money',defaultValue:'100'},{name:'direction',label:'Direction',type:'select',options:[{label:'Credit (add)',value:'CREDIT'},{label:'Debit (take away)',value:'DEBIT'}]},{name:'reasonCode',label:'Reason',type:'select',options:['RECONCILIATION_CORRECTION','POSTING_ERROR','GOODWILL','PROVIDER_FEE'].map(value=>({label:statusText(value),value}))},{name:'source',jsonPath:'evidence.source',label:'Where the difference was found',placeholder:'Bank statement, provider report…'},{name:'reference',jsonPath:'evidence.reference',label:'Reference on that document',required:false}]} submitLabel="Request adjustment" successMessage="Sent for approval."/>
  </div>
  {approvedAdjustments.length ? <div className="grid gap-4 xl:grid-cols-3">{approvedAdjustments.map((item: any) => <MutationForm key={item.id} compact title={`Approved: ${statusText(item.direction)} ${money(item.amountMinor, item.currency)}`} description={`${accountLabel(item.account)} · ${statusText(item.reasonCode)}`} mutation={`mutation($adjustmentId:ID!,$approvalId:ID!,$idempotencyKey:String!){applyLedgerAdjustment(adjustmentId:$adjustmentId,approvalId:$approvalId,idempotencyKey:$idempotencyKey)}`} fields={[{name:'adjustmentId',label:'Adjustment',type:'hidden',defaultValue:item.id},{name:'approvalId',label:'Approval',type:'hidden',defaultValue:item.approvalRequestId},{name:'idempotencyKey',label:'Request',type:'hidden',defaultValue:`adjustment:${item.id}`}]} submitLabel="Post to the ledger" successMessage="Adjustment posted."/>)}</div> : null}</>
  const trailing = <>{data.shortfalls ? <WorkflowNote tone="warning" title={`${data.shortfalls} customer funds shortfall${data.shortfalls === 1 ? '' : 's'}`}>The balance held is less than customers are owed.</WorkflowNote> : null}<ExternalGateNotice/></>
  return shell(<ReconciliationPageClient forms={forms} trailing={trailing} data={{
    metrics: { runCount: data.runCount, completedRuns: data.completedRuns, openItems: data.openItems, openDifferences: differences.size ? moneyTotals(differences) : 'None', controlTotal: data.controlTotal, shortfalls: data.shortfalls, adjustmentTotal: data.adjustmentTotal, pendingAdjustments: data.pendingAdjustments },
    items: data.items.map((item) => ({ id: item.id, run: item.run ? item.run.type ? statusText(item.run.type) : 'Reconciliation run' : '—', runId: item.run?.id ?? null, createdAt: dateTime(item.createdAt), internalReference: item.internalReference || '—', providerReference: item.providerReference || '—', difference: money(item.differenceMinor, item.currency), status: item.status, resolution: item.resolutionJournal ? 'Corrected in the ledger' : null })),
    itemPage: { ...items, total: data.itemTotal }, search, status, range: { from: range.from, to: range.to },
    accounts: data.accounts.map((item) => ({ id: item.id, reference: item.accountReference || '—', shortId: shortId(item.id), classification: item.classification ? statusText(item.classification) : 'Not recorded', currency: item.currency || '—', status: item.status })),
    controls: data.controls.map((item) => ({ id: item.id, reference: 'Funds check', account: item.safeguardingAccount?.accountReference || '—', asOf: dateTime(item.asOf), difference: money(item.differenceMinor, item.safeguardingAccount?.currency), status: item.status })),
    controlPage: { ...controls, total: data.controlTotal },
    adjustments: data.adjustments.map((item) => { const wagerId = item.evidence && typeof item.evidence === 'object' && typeof (item.evidence as { wagerId?: unknown }).wagerId === 'string' ? (item.evidence as { wagerId: string }).wagerId : null; return { id: item.id, reference: wagerId ? betReference(wagerId) : 'Adjustment', account: item.account?.key ? `${statusText(item.account.key)}${item.account.player?.id ? ` · ${playerLabelText(adjustmentPlayers.get(item.account.player.id))}` : ''}` : '—', amount: `${item.direction ? statusText(item.direction) : '—'} ${money(item.amountMinor, item.currency)}`, reason: item.reasonCode ? statusText(item.reasonCode) : '—', createdAt: dateTime(item.createdAt), status: item.status, journal: item.journalTransaction ? 'Posted to the ledger' : null }; }),
    adjustmentPage: { ...adjustments, total: data.adjustmentTotal },
  }}/>, { tone: data.openItems || data.shortfalls ? 'alert' : 'ok', meta: `${data.openItems} open items · ${data.shortfalls} shortfalls · ${data.pendingAdjustments} pending adjustments` })
}
