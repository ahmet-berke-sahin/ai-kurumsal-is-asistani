import { appConfig } from "@/config/app.config";
import { cn } from "@/lib/utils";

/**
 * Uygulama logosu yerine geçen geçici monogram.
 * Marka adı ve logo yalnızca config/app.config.ts'ten okunur.
 */
export function BrandMark({
  className,
  showName = true,
  tone = "dark",
}: {
  className?: string;
  showName?: boolean;
  tone?: "dark" | "light";
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span
        aria-hidden
        className={cn(
          "grid size-8 place-items-center rounded-lg text-xs font-semibold tracking-wide",
          tone === "dark" ? "bg-primary text-primary-foreground" : "bg-white/10 text-white ring-1 ring-white/20",
        )}
      >
        {appConfig.monogram}
      </span>
      {showName && (
        <span className={cn("text-sm font-semibold", tone === "dark" ? "text-foreground" : "text-white")}>
          {appConfig.name}
        </span>
      )}
    </span>
  );
}
