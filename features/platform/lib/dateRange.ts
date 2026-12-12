import { zonedPartsToDate } from "@/features/dashboard/lib/storeTime";
import { displayTimeZone } from "./format";

type Params = Record<string, string | string[] | undefined>;

export type DateRange = { from?: string; to?: string; gte?: Date; lt?: Date };

function dayParam(params: Params, key: string) {
  const raw = params[key];
  const value = Array.isArray(raw) ? raw[0] : raw;
  const match = typeof value === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  if (!match) return undefined;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  return { text: value as string, year, month, day };
}

/**
 * Optional `?from=YYYY-MM-DD&to=YYYY-MM-DD` (inclusive days in the operator's display zone).
 * No params means every record: this is a plain period filter, never a default hide.
 */
export function dateRangeFrom(params: Params): DateRange {
  const from = dayParam(params, "from"), to = dayParam(params, "to");
  const zone = displayTimeZone();
  const start = (d: NonNullable<typeof from>, plus = 0) => zonedPartsToDate({ year: d.year, month: d.month, day: d.day + plus, hour: 0, minute: 0, second: 0 }, zone);
  return { from: from?.text, to: to?.text, gte: from ? start(from) : undefined, lt: to ? start(to, 1) : undefined };
}

/** Prisma / Keystone `where` fragment for a timestamp column. */
export function rangeWhere(range: DateRange) {
  const bounds: Record<string, string | Date> = {};
  if (range.gte) bounds.gte = range.gte;
  if (range.lt) bounds.lt = range.lt;
  return bounds;
}

/** GraphQL variant (ISO strings). */
export function rangeWhereGql(range: DateRange) {
  const bounds: Record<string, string> = {};
  if (range.gte) bounds.gte = range.gte.toISOString();
  if (range.lt) bounds.lt = range.lt.toISOString();
  return bounds;
}
