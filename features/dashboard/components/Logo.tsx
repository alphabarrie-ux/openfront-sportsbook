import { cn } from "@/lib/utils";
import { LIONBET_NAME } from "@/features/dashboard/lib/lionbet-brand";
import { LionMark } from "./LionMark";

interface LogoProps {
  className?: string;
  textClassName?: string;
  iconClassName?: string;
  variant?: "default" | "sidebar";
}

/** LionBet staff wordmark: the lion tile, the name, and a small "Staff" line. */
export const Logo = ({
  className,
  textClassName,
  iconClassName,
  variant = "default",
}: LogoProps) => {
  const isSidebar = variant === "sidebar";

  return (
    <div className={cn(className, "flex items-center text-left", isSidebar ? "gap-2" : "gap-3")}>
      <LionMark className={cn(isSidebar ? "size-6" : "size-10", iconClassName)} />
      <div className="flex flex-col justify-center">
        <span
          className={cn(
            textClassName,
            "font-semibold tracking-tight text-foreground",
            isSidebar ? "text-[15px] leading-none" : "text-xl leading-tight",
          )}
        >
          {LIONBET_NAME}
        </span>
        <span
          className={cn(
            "font-bold uppercase text-muted-foreground",
            isSidebar ? "mt-0.5 text-[8px] leading-none tracking-[0.14em]" : "text-[10px] tracking-wider",
          )}
        >
          Staff
        </span>
      </div>
    </div>
  );
};
