"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Briefcase, Loader2, ShieldCheck, UserRound } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api/client";
import type { DemoRoleKey } from "@/lib/demo/accounts";

const ICONS = { admin: ShieldCheck, manager: Briefcase, employee: UserRound } as const;

/** Giriş sayfasındaki "Demo olarak dene" düğmeleri (yalnızca DEMO_MODE). */
export function DemoSignIn({ logins }: { logins: Record<DemoRoleKey, { label: string; description: string }> }) {
  const router = useRouter();
  const [pending, setPending] = useState<DemoRoleKey | null>(null);

  async function signIn(role: DemoRoleKey) {
    setPending(role);
    try {
      await api("/api/demo/sign-in", { body: { role } });
      router.replace("/genel-bakis");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Demo girişi yapılamadı.");
      setPending(null);
    }
  }

  return (
    <section aria-labelledby="demo-title" className="grid gap-3 rounded-xl border border-brand/30 bg-brand/5 p-4">
      <div>
        <h2 id="demo-title" className="font-semibold">Demoyu hemen deneyin</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">Kayıt gerekmez. Bir rol seçin; o rolün gördüğü ekranlarla uygulamayı gezin.</p>
      </div>
      <div className="grid gap-2">
        {(Object.keys(logins) as DemoRoleKey[]).map((role) => {
          const Icon = ICONS[role];
          return (
            <button
              key={role}
              type="button"
              onClick={() => signIn(role)}
              disabled={pending !== null}
              className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2.5 text-left transition-colors hover:border-brand/50 hover:bg-accent disabled:opacity-60"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-md bg-brand/10 text-brand">
                {pending === role ? <Loader2 className="size-4 animate-spin" /> : <Icon className="size-4" />}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium">{logins[role].label} olarak dene</span>
                <span className="block text-xs text-muted-foreground">{logins[role].description}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        Demo verileri her gece sıfırlanır. Lütfen gerçek kişisel bilgi girmeyin; yapay zekâ isteklerinin günlük bir sınırı vardır.
      </p>
    </section>
  );
}
