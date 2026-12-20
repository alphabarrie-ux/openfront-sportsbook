import { cn } from "@/lib/utils";
import { LIONBET_MARK_SRC } from "@/features/dashboard/lib/lionbet-brand";

/** The LionBet lion on its navy tile. Decorative: callers label the brand in text beside it. */
export function LionMark({ className }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- static SVG, no optimisation wanted
  return <img src={LIONBET_MARK_SRC} alt="" aria-hidden="true" className={cn("block shrink-0 rounded-md", className)} />;
}
