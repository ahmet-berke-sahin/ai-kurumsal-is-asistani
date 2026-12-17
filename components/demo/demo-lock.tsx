import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Herkese açık demoda kalıcı zarar verebilecek ayarları salt okunur gösterir.
 * `<fieldset disabled>` içindeki tüm form alanları ve düğmeler tarayıcı tarafından devre dışı bırakılır;
 * sunucu tarafındaki asıl koruma lib/demo/guard.ts içindedir (bu yalnızca arayüzdür).
 */
export function DemoLock({ locked, message, children, className }: { locked: boolean; message: string; children: React.ReactNode; className?: string }) {
  if (!locked) return <>{children}</>;
  return (
    <div className={cn("grid min-w-0 grid-cols-1 gap-4", className)}>
      <DemoNotice>{message}</DemoNotice>
      {/* grid-cols-1 = minmax(0, 1fr): fieldset içeriği dar ekranda kapsayıcıdan taşmaz. */}
      <fieldset disabled className="m-0 grid min-w-0 grid-cols-1 gap-6 border-0 p-0 opacity-60">
        {children}
      </fieldset>
    </div>
  );
}

export function DemoNotice({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("flex items-start gap-2 rounded-md border border-brand/30 bg-brand/5 px-3 py-2 text-sm", className)}>
      <Lock className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
      <span>{children}</span>
    </p>
  );
}
