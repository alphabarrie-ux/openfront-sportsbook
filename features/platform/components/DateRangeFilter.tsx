'use client';

import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** From/To day filter in URL state. Empty means every record; changing it resets every list to page 1. */
export function DateRangeFilter() {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const searchParams = useSearchParams();
  const from = searchParams?.get("from") ?? "", to = searchParams?.get("to") ?? "";
  const navigate = (key: "from" | "to", value: string) => {
    const next = new URLSearchParams(searchParams?.toString() ?? "");
    if (value) next.set(key, value); else next.delete(key);
    for (const name of [...next.keys()]) if (name === "page" || name.endsWith("page")) next.delete(name);
    const query = next.toString();
    router.push(query ? `${pathname}?${query}` : pathname);
  };
  const input = "h-9 rounded-[4px] border bg-background px-3 text-sm text-foreground";
  return <div className="flex flex-wrap items-end gap-2" role="group" aria-label="Date range">
    <label className="grid gap-1 text-xs font-medium text-muted-foreground">From<input type="date" value={from} max={to || undefined} onChange={(event) => navigate("from", event.target.value)} className={input} /></label>
    <label className="grid gap-1 text-xs font-medium text-muted-foreground">To<input type="date" value={to} min={from || undefined} onChange={(event) => navigate("to", event.target.value)} className={input} /></label>
    {from || to ? <a href={pathname} className="inline-flex h-9 items-center px-2 text-xs text-muted-foreground underline">All dates</a> : null}
  </div>;
}
