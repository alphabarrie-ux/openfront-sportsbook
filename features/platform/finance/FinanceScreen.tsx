import type { ReactNode } from "react";
import { MutationForm } from "../components/MutationForm";
import { OperatorShell, TenantRequired } from "../components/OperatorShell";
import { ReadFailed } from "../components/ReadFailed";
import { statusText, dateTime, displayTimeZone, money, moneyTotals, journalTypeName } from "../lib/format";
import { getOperatorReadContext, notFoundWhenForbidden } from "../lib/operator";
import { playerLabels, playerLabelText } from "../lib/players";
import { pageFrom, PLATFORM_PAGE_SIZE, type PlatformSearchParams } from "../lib/paging";
import { getFinanceOverview } from "./actions";
import { journalSideTotals, playerAvailableTotals, runDifferenceTotals } from "../lib/aggregates";
import { dateRangeFrom, rangeWhereGql } from "../lib/dateRange";
import { FinancePageClient } from "./screens/FinancePageClient";

const reconMutation = `mutation Reconcile($type:String!,$windowFrom:String!,$windowTo:String!){runReconciliation(type:$type,windowFrom:$windowFrom,windowTo:$windowTo)}`;

// Debits and credits are compared per currency: a USD debit never balances a EUR credit.
function journalSides(entries: { currency: string; side: string; amountMinor: bigint }[]) { const sides = new Map<string, { debit: bigint; credit: bigint }>(); for (const entry of entries) { const side = sides.get(entry.currency || "") ?? { debit: 0n, credit: 0n }; if (entry.side === "DEBIT") side.debit += entry.amountMinor; else side.credit += entry.amountMinor; sides.set(entry.currency || "", side); } return sides; }
const journalIsBalanced = (sides: Map<string, { debit: bigint; credit: bigint }>) => sides.size > 0 && [...sides.entries()].every(([currency, side]) => currency !== "" && side.debit === side.credit);

/** Server screen: authorizes finance, reads ledger/payment/reconciliation lists through GraphQL and formats them for the client screen. */
export async function FinanceScreen({ searchParams }: { searchParams?: PlatformSearchParams } = {}) {
  const params = (await searchParams) ?? {};
  const paging = (key: string) => ({ page: pageFrom({ page: params[key] }), pageSize: PLATFORM_PAGE_SIZE });
  const operator = await getOperatorReadContext("canManageFinance");
  if (!operator) await notFoundWhenForbidden();
  if (!operator) return <OperatorShell active="Finance" title="Finance"><TenantRequired /></OperatorShell>;
  const journals = paging("jpage"), payments = paging("ppage"), runs = paging("rpage");
  const range = dateRangeFrom(params);
  const result = await getFinanceOverview({ journals, payments, runs, range: rangeWhereGql(range) });
  const shell = (children: ReactNode, state?: { tone: "ok" | "wait" | "alert"; meta: string }) => <OperatorShell active="Finance" title="Finance" tenantName={operator.tenantName} tone={state?.tone ?? "alert"} meta={state?.meta}>{children}</OperatorShell>;
  if (!result.success) return shell(<ReadFailed subject="finance records" />);
  const data = result.data;
  const financePlayers = await playerLabels(operator.tenantId, [...data.players.map((player) => player.id), ...data.payments.map((payment) => payment.player?.id)]);
  // Exact aggregates (server-only SQL, finance capability + tenant re-checked): every PLAYER_CASH
  // account's latest projection, every entry of each listed journal, every item of each listed run.
  const [cash, sidesByJournal, differencesByRun] = await Promise.all([
    playerAvailableTotals(operator),
    journalSideTotals(operator, data.journals.map((journal) => journal.id)),
    runDifferenceTotals(operator, data.runs.map((run) => run.id)),
  ]);
  const available = cash.totals;
  const unprojected = cash.accounts - cash.projected;
  const journalRows = data.journals.map((journal) => { const sides = journalSides(sidesByJournal.get(journal.id) ?? []); return { id: journal.id, reference: journalTypeName(journal.type), effectiveAt: dateTime(journal.effectiveAt), type: journal.type ? statusText(journal.type) : "—", amounts: [...sides.entries()].map(([currency, side]) => `${money(side.debit, currency || null)} / ${money(side.credit, currency || null)}`).join(" · ") || "No entries", state: journalIsBalanced(sides) ? journal.status || "UNKNOWN" : "UNBALANCED", balanced: journalIsBalanced(sides) }; });
  const canFinance = operator.capabilities.canManageFinance;
  const forms = <div className="grid gap-4 xl:grid-cols-2">
      <MutationForm title="Run ledger reconciliation" mutation={reconMutation} fields={[{ name: "type", label: "Control", type: "select", options: [{ label: "Journal balance", value: "JOURNAL_BALANCE" }, { label: "Daily close", value: "DAILY_CLOSE" }] }, { name: "windowFrom", label: `From (${displayTimeZone()})`, type: "datetime-local" }, { name: "windowTo", label: `To (${displayTimeZone()})`, type: "datetime-local", help: "No DST-gap times; repeated DST times need an offset" }]} submitLabel="Run reconciliation" successMessage="Reconciliation run completed." disabledReason={canFinance ? undefined : "Your role does not include finance capability."} /></div>;
  const unbalanced = journalRows.filter((row) => !row.balanced).length;
  const financeState = { tone: data.openReconItems || unbalanced ? "alert" as const : "ok" as const, meta: `${data.openReconItems} recon exceptions · ${unbalanced} unbalanced on page · ${data.paymentTotal} payments` };
  return shell(<FinancePageClient forms={canFinance ? forms : <p className="text-sm text-muted-foreground">Read-only view. Finance controls are for Finance staff.</p>} data={{
    range: { from: range.from, to: range.to },
    metrics: {
      journalTotal: data.journalTotal,
      balanced: `${journalRows.filter((row) => row.balanced).length}/${journalRows.length}`,
      balancedDetail: "per currency",
      available: moneyTotals(available),
      availableDetail: `${cash.projected} accounts${unprojected ? ` · ${unprojected} unknown` : ""}`,
      openReconItems: data.openReconItems,
    },
    journals: journalRows.map(({ balanced: _balanced, ...row }) => row),
    journalPage: { ...journals, total: data.journalTotal },
    runs: data.runs.map((run) => { const differences = differencesByRun.get(run.id) ?? new Map<string, bigint>(); return { id: run.id, reference: dateTime(run.windowTo), window: `${run.type || "—"} · ${dateTime(run.windowFrom)} → ${dateTime(run.windowTo)}`, difference: differences.size ? moneyTotals(differences) : "None", status: run.status }; }),
    runPage: { ...runs, total: data.runTotal },
    payments: data.payments.map((payment) => ({ id: payment.id, player: payment.player?.id ? playerLabelText(financePlayers.get(payment.player.id)) : (operator.capabilities.canManageCompliance ? "Unknown player" : "Player hidden"), type: `${statusText(payment.type || "—")}`, amount: `${money(payment.amountMinor, payment.currency)} · ${dateTime(payment.createdAt)}`, status: payment.status })),
    paymentPage: { ...payments, total: data.paymentTotal },
  }} />, financeState);
}
