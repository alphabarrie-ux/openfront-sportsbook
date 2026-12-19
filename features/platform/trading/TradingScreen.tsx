import { OperatorShell, TenantRequired } from "../components/OperatorShell";
import { ReadFailed } from "../components/ReadFailed";
import { dateTime, displayTimeZone, localInputValue } from "../lib/format";
import { searchFrom } from "../lib/graphql";
import { getOperatorReadContext, notFoundWhenForbidden, platformPrisma as prisma } from "../lib/operator";
import { allowedParam, pageFrom, PLATFORM_PAGE_SIZE, type PlatformSearchParams } from "../lib/paging";
import { getTradingBook } from "./actions";
import { TradingPageClient } from "./screens/TradingPageClient";
import { marketPriceSummaries, unpricedOpenSelections } from "../lib/aggregates";

const marketStatuses = ["OPEN", "SUSPENDED", "CLOSED", "GRADED"] as const;

/** Server screen: authorizes the trader, reads the market book through GraphQL and hands typed rows to the client screen. */
export async function TradingScreen({ searchParams }: { searchParams?: PlatformSearchParams } = {}) {
  const params = (await searchParams) ?? {};
  const page = pageFrom(params);
  const search = searchFrom(params);
  const status = allowedParam(params, "status", marketStatuses);
  const operator = await getOperatorReadContext("canTrade");
  if (!operator) await notFoundWhenForbidden();
  if (!operator) return <OperatorShell active="Trading" title="Trading"><TenantRequired /></OperatorShell>;
  const formNow = new Date();
  const approvedOverrides = await prisma.traderOverride.findMany({ where: { tenantId: operator.tenantId, status: "PENDING", expiresAt: { gt: formNow }, approvalRequest: { status: "APPROVED", consumedAt: null, expiresAt: { gt: formNow } } }, include: { approvalRequest: { select: { id: true } } }, orderBy: { createdAt: "desc" }, take: 20 });
  const overrideMarkets = approvedOverrides.length ? await prisma.market.findMany({ where: { tenantId: operator.tenantId, id: { in: approvedOverrides.map((row: any) => row.targetId) }, status: { in: ["OPEN", "SUSPENDED"] } }, select: { id: true, definitionKey: true, event: { select: { name: true } } } }) : [];
  const result = await getTradingBook({ page, pageSize: PLATFORM_PAGE_SIZE, search, status, now: formNow.toISOString() });
  // Exact per-market selection/priced counts, newest price, and tenant-wide unpriced selections in
  // OPEN markets (Selection has no GraphQL price relation): server-only, canTrade + tenant re-checked.
  const [summaries, unpriced] = result.success ? await Promise.all([marketPriceSummaries(operator, result.data.markets.map((market) => market.id)), unpricedOpenSelections(operator)]) : [new Map(), 0];
  return <OperatorShell active="Trading" title="Trading" tone={result.success ? (result.data.suspended || unpriced ? "alert" : result.data.feedExceptions ? "wait" : "ok") : "alert"} meta={result.success ? `${result.data.allMarkets} markets · ${result.data.live} in-play · ${result.data.suspended} suspended · ${unpriced} unpriced` : undefined} tenantName={operator.tenantName}>
    {result.success ? <TradingPageClient data={{
      rows: result.data.markets.map((market) => { const summary = summaries.get(market.id) ?? { selections: 0, priced: 0, latest: null }; return { id: market.id, eventName: market.event?.name || "Event not visible", definitionKey: market.definitionKey || "—", selections: `${summary.selections} total · ${summary.priced} priced`, latestPrice: summary.latest ? `${summary.latest.decimalOdds} · ${dateTime(summary.latest.receivedAt)}` : "No price received", status: market.status }; }),
      total: result.data.total, allMarkets: result.data.allMarkets, live: result.data.live, suspended: result.data.suspended, priceSnapshots: result.data.priceSnapshots, feedExceptions: result.data.feedExceptions, activeOverrides: result.data.activeOverrides,
      unpriced,
      canAct: operator.capabilities.canTrade,
      overrideTargetOptions: result.data.overrideTargets.filter((market) => market.status === "OPEN" || market.status === "SUSPENDED").map((market) => ({ label: `${market.event?.name || "Event"} · ${market.definitionKey} · ${market.status}`, value: market.id })),
      overrideExpiresAt: localInputValue(new Date(formNow.getTime() + 3_600_000)), overrideZone: displayTimeZone(),
      eventOptions: [...new Map(result.data.overrideTargets.filter((market) => market.event?.id).map((market) => [market.event!.id as string, { label: `${market.event!.name || "Event"} · ${(market.event!.status || "").toLowerCase()}`, value: market.event!.id as string }])).values()],
      approvedOverrides: approvedOverrides.filter((row: any) => overrideMarkets.some((item: any) => item.id === row.targetId)).map((row: any) => { const market = overrideMarkets.find((item: any) => item.id === row.targetId) as any; return { id: row.id, approvalId: row.approvalRequest?.id ?? "", label: `${market?.event?.name ?? "Market"} · ${market?.definitionKey ?? ""}`, detail: `${(row.value as any)?.status === "CLOSED" ? "Close" : "Suspend"} until ${dateTime(row.expiresAt)}` }; }),
      page, pageSize: PLATFORM_PAGE_SIZE, search, status,
    }} /> : <ReadFailed subject="the market book" />}
  </OperatorShell>;
}
