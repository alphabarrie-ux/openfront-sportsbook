import { ExternalGateNotice, OperatorShell, TenantRequired } from '../components/OperatorShell'
import { MutationForm } from '../components/MutationForm'
import { Mono, PillLink, Track } from '../components/kit'
import { MetricGrid, RecordList, StatusBadge, WorkflowNote, type RecordRow } from '../components/WorkflowUI'
import { dateTime, money, moneyTotals, sumByCurrency, localInputValue, displayTimeZone } from '../lib/format'
import { getOperatorContext, notFoundWhenForbidden, platformPrisma as prisma } from '../lib/operator'
import Link from 'next/link'
import { hrefWith, pageFrom, PLATFORM_PAGE_SIZE, type PlatformSearchParams } from '../lib/paging'

const structureOptions = ['STRAIGHT', 'PARLAY', 'SYSTEM'].map(value => ({ label: value.toLowerCase(), value }))

/** Every stored budget version for one campaign, newest first: the history behind the current totals. */
async function BudgetHistory({ tenantId, promotion, page }: { tenantId: string; promotion: any; page: number }) {
  const where = { tenantId, promotionId: promotion.id },
    [versions, total] = await Promise.all([
      prisma.campaignBudget.findMany({ where, orderBy: [{ version: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }], take: PLATFORM_PAGE_SIZE, skip: (page - 1) * PLATFORM_PAGE_SIZE }),
      prisma.campaignBudget.count({ where }),
    ])
  return <div id="budget-history">
    <RecordList
      title={`Budget history · ${promotion.name}`}
      action={<Track><PillLink size="sm" href="/dashboard/platform/promotions">Close</PillLink></Track>}
      columns={['Version', 'Allocated / awarded', 'Redeemed / forfeited', 'State']}
      rows={versions.map((item: any, index: number) => ({
        id: item.id,
        status: item.status,
        cells: [
          <span key="v"><Mono className="font-semibold">v{item.version} · {item.currency}</Mono><span className="block tabular-nums text-xs font-normal  text-muted-foreground">{dateTime(item.createdAt)}</span></span>,
          <Mono key="alloc">{money(item.allocatedMinor, item.currency)} / {money(item.awardedMinor, item.currency)}</Mono>,
          <Mono key="redeem">{money(item.redeemedMinor, item.currency)} / {money(item.forfeitedMinor, item.currency)}</Mono>,
          <span key="s" className="flex flex-wrap gap-2"><StatusBadge value={item.status} />{page === 1 && index === 0 ? <StatusBadge value="CURRENT" /> : null}</span>,
        ],
      }))}
      emptyTitle="No budget versions"
      pagination={{ page, pageSize: PLATFORM_PAGE_SIZE, total, hrefForPage: (next) => hrefWith('/dashboard/platform/promotions', { campaign: promotion.id, bpage: next }) + '#budget-history' }}
    />
  </div>
}

export async function PromotionsScreen({ searchParams }: { searchParams?: PlatformSearchParams } = {}) {
  const params = (await searchParams) ?? {},
    campaignParam = typeof params.campaign === 'string' ? params.campaign : undefined,
    budgetPage = pageFrom({ page: params.bpage })
  const operator = await getOperatorContext('canManageMarketing')
  if (!operator) await notFoundWhenForbidden();
  if (!operator) return <OperatorShell active="Promotions" title="Promotions"><TenantRequired /></OperatorShell>
  const tenantId = operator.tenantId,
    [promotions, budgets, awards, redemptions] = await Promise.all([
      prisma.promotion.findMany({ where: { tenantId }, orderBy: { createdAt: 'desc' }, take: 50, include: { approvalRequest: true } }),
      prisma.campaignBudget.findMany({ where: { tenantId }, orderBy: { version: 'desc' }, take: 100 }),
      prisma.bonusAward.count({ where: { tenantId } }),
      prisma.promotionRedemption.findMany({ where: { tenantId }, orderBy: { redeemedAt: 'desc' }, take: 100 }),
    ])
  const historyPromotion = campaignParam ? (promotions.find((item: any) => item.id === campaignParam) ?? await prisma.promotion.findFirst({ where: { tenantId, id: campaignParam } })) : null
  const currentBudgetByKey = new Map<string, any>()
  for (const item of budgets) {
    const key = `${item.promotionId}\u0000${item.currency}`
    const prior = currentBudgetByKey.get(key)
    if (!prior || Number(item.version) > Number(prior.version)) currentBudgetByKey.set(key, item)
  }
  const currentBudgets = [...currentBudgetByKey.values()],
    allocated = sumByCurrency(currentBudgets, (item: any) => item.allocatedMinor, (item: any) => item.currency),
    awarded = sumByCurrency(currentBudgets, (item: any) => item.awardedMinor, (item: any) => item.currency),
    redeemed = sumByCurrency(currentBudgets, (item: any) => item.redeemedMinor, (item: any) => item.currency)

  const asOf = new Date()
  const live = promotions.filter((item: any) => item.status === 'ACTIVE')
  const drafts = promotions.filter((item: any) => item.status === 'DRAFT')
  const others = promotions.filter((item: any) => item.status !== 'ACTIVE' && item.status !== 'DRAFT')
  // A draft moves from no request, to waiting for an approver, to approved and ready to switch on.
  const requestState = (item: any) => item.approvalRequest && !(item.approvalRequest.expiresAt && item.approvalRequest.expiresAt < asOf) ? item.approvalRequest.status : null
  const unrequestedDrafts = drafts.filter((item: any) => !['PENDING', 'APPROVED'].includes(requestState(item) ?? ''))
  const waitingDrafts = drafts.filter((item: any) => requestState(item) === 'PENDING')
  const approvedDrafts = drafts.filter((item: any) => requestState(item) === 'APPROVED')
  const columns = ['Campaign', 'Window', 'Awarded / budget', 'State']
  const campaignRow = (item: any): RecordRow => {
    const budget = currentBudgets.find((row: any) => row.promotionId === item.id && row.currency === item.currency)
    return {
      id: item.id,
      href: `/dashboard/platform/promotions/${item.id}`,
      status: item.status,
      cells: [
        <span key="id"><span className="font-semibold">{item.name}</span></span>,
        <Mono key="window" className="text-xs">{dateTime(item.startsAt)} → {dateTime(item.endsAt)}</Mono>,
        budget
          ? <span key="budget"><Mono>{money(budget.awardedMinor, item.currency)} / {money(budget.allocatedMinor, item.currency)}</Mono><Link href={hrefWith('/dashboard/platform/promotions', { campaign: item.id }) + '#budget-history'} className="mt-1 flex items-center text-xs font-medium text-muted-foreground underline underline-offset-2 hover:text-foreground max-md:min-h-11">Budget history</Link></span>
          : 'No budget',
        <StatusBadge key="status" value={item.status} />,
      ],
    }
  }

  return <OperatorShell
    active="Promotions"
    title="Promotions"
    tenantName={operator.tenantName}
    tone={live.length ? 'live' : drafts.length ? 'wait' : undefined}
    meta={`${live.length} live · ${drafts.length} draft · ${awards} awards · ${redemptions.length} redemptions`}
  >
    <MetricGrid items={[
      { label: 'Live', value: live.length, detail: `of ${promotions.length} campaigns`, tone: live.length ? 'live' : 'off' },
      { label: 'Awarded', value: moneyTotals(awarded), detail: `redeemed ${moneyTotals(redeemed)}` },
      { label: 'Allocated', value: moneyTotals(allocated), detail: `${currentBudgets.length} current budgets` },
      { label: 'Redemptions', value: redemptions.length, detail: `${awards} awards` },
    ]} />

    <RecordList title="Live" tone={live.length ? 'live' : undefined} columns={columns} rows={live.map(campaignRow)} emptyTitle="No live campaigns" />

    {historyPromotion ? <BudgetHistory tenantId={tenantId} promotion={historyPromotion} page={budgetPage} /> : null}

    <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <RecordList title="Drafts" tone={drafts.length ? 'wait' : undefined} columns={columns} rows={drafts.map(campaignRow)} emptyTitle="No drafts" />
      <div className="grid content-start gap-4">
        <MutationForm compact title="Ask to switch a draft on" description="A second person approves it before customers can see it." mutation={`mutation($promotionId:ID!,$reason:String!){requestPromotionActivation(promotionId:$promotionId,reason:$reason)}`} fields={[{ name: 'promotionId', label: 'Draft promotion', type: 'select', options: unrequestedDrafts.map((item: any) => ({ label: item.name, value: item.id })), emptyOptionsMessage: drafts.length ? 'Every draft already has a request.' : 'No draft promotion is available yet.' }, { name: 'reason', label: 'Why switch it on', type: 'textarea' }]} submitLabel="Send for approval" successMessage="Sent for approval." />
        {waitingDrafts.length ? <WorkflowNote title={`${waitingDrafts.length} draft${waitingDrafts.length === 1 ? '' : 's'} waiting for an approver`}>{waitingDrafts.map((item: any) => item.name).join(', ')}</WorkflowNote> : null}
        {approvedDrafts.map((item: any) => <MutationForm key={item.id} compact title={`Approved: ${item.name}`} description="Approved by a second person. Switching it on makes it live for customers from its start time." mutation={`mutation($promotionId:ID!,$approvalId:ID!){applyPromotionActivation(promotionId:$promotionId,approvalId:$approvalId)}`} fields={[{ name: 'promotionId', label: 'Promotion', type: 'hidden', defaultValue: item.id }, { name: 'approvalId', label: 'Approval', type: 'hidden', defaultValue: item.approvalRequest.id }]} submitLabel="Switch on" successMessage="Promotion switched on." />)}
      </div>
    </div>

    {others.length ? <RecordList title="Scheduled, paused & ended" columns={columns} rows={others.map(campaignRow)} emptyTitle="No other campaigns" /> : null}

    <MutationForm title="Create campaign draft" mutation={`mutation($key:String!,$name:String!,$description:String!,$type:String!,$startsAt:String!,$endsAt:String!,$budgetMinor:String!,$currency:String!,$economics:String!,$requirements:String!){createPromotionCampaign(key:$key,name:$name,description:$description,type:$type,startsAt:$startsAt,endsAt:$endsAt,budgetMinor:$budgetMinor,currency:$currency,economics:$economics,requirements:$requirements)}`} fields={[{ name: 'key', label: 'Short name for links', placeholder: 'e.g. weekend-free-bet', help: 'Lower-case words joined by dashes. Must not repeat.' }, { name: 'name', label: 'Campaign name', placeholder: 'e.g. Weekend free bet' }, { name: 'description', label: 'Customer description' }, { name: 'type', label: 'Type', type: 'select', options: [['FREE_BET', 'Free bet'], ['ODDS_BOOST', 'Odds boost'], ['DEPOSIT_MATCH', 'Deposit match'], ['CASHBACK', 'Cashback']].map(([value, label]) => ({ label, value })) }, { name: 'startsAt', label: `Starts (${displayTimeZone()})`, type: 'datetime-local', defaultValue: localInputValue(new Date(asOf.getTime() + 3_600_000)) }, { name: 'endsAt', label: `Ends (${displayTimeZone()})`, type: 'datetime-local', defaultValue: localInputValue(new Date(asOf.getTime() + 30 * 86_400_000)) }, { name: 'budgetMinor', label: 'Budget', transform: 'money', defaultValue: '100000' }, { name: 'currency', label: 'Currency', defaultValue: 'USD' }, { name: 'economicsAmount', jsonPath: 'economics.amountMinor', label: 'Award amount', transform: 'money', defaultValue: '500', required: false, help: 'Blank for odds boost' }, { name: 'economicsStakeReturned', jsonPath: 'economics.stakeReturned', label: 'Stake returned on a win', type: 'select', transform: 'boolean', defaultValue: 'false', options: [{ label: 'No', value: 'false' }, { label: 'Yes', value: 'true' }] }, { name: 'economicsBoost', jsonPath: 'economics.boostBasisPoints', label: 'Boost (hundredths of a percent)', transform: 'int', required: false, placeholder: 'e.g. 1000 for 10%', help: 'Odds boost only' }, { name: 'economicsMaxBoost', jsonPath: 'economics.maxBoostMinor', label: 'Maximum boost', transform: 'money', required: false, help: 'Odds boost only' }, { name: 'requirementsMinimumOdds', jsonPath: 'requirements.minimumOdds', label: 'Minimum decimal odds', defaultValue: '1.50', required: false }, { name: 'requirementsWagering', jsonPath: 'requirements.wageringMultiple', label: 'Wagering multiple', transform: 'int', required: false, placeholder: 'e.g. 3', help: 'Deposit match only' }, { name: 'requirementsStructures', jsonPath: 'requirements.validStructures', label: 'Eligible bet structures', type: 'checkboxes', options: structureOptions, defaultValue: '{"STRAIGHT":true,"PARLAY":true}' }]} submitLabel="Create draft" successMessage="Campaign draft and budget created." />

    <ExternalGateNotice />
  </OperatorShell>
}
