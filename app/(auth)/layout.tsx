import { CheckCircle2 } from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";

const HIGHLIGHTS = [
  "Günlük işlerinizi doğal dilde yazın, yapay zekâ görevlere dönüştürsün.",
  "Geçmiş çalışmalarınızı sorun; cevaplar gerçek kayıtlarınıza dayansın.",
  "Projeler, toplantılar ve raporlar tek bir çalışma alanında.",
];

/** Giriş ve kayıt ekranlarının ortak düzeni: solda marka paneli, sağda form. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-sidebar p-10 text-sidebar-foreground lg:flex lg:flex-col">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-60 [background:radial-gradient(60rem_40rem_at_10%_-10%,oklch(0.45_0.15_268/0.45),transparent_60%),radial-gradient(40rem_30rem_at_110%_110%,oklch(0.5_0.12_220/0.35),transparent_60%)]"
        />
        <BrandMark tone="light" className="relative" />

        <div className="relative mt-auto max-w-md">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-sidebar-primary">Kurumsal iş hafızası</p>
          <h1 className="mt-4 text-3xl font-semibold leading-tight text-white text-balance">
            Ekibinizin yaptığı her işi hatırlayan yapay zekâ destekli çalışma alanı.
          </h1>
          <ul className="mt-8 space-y-3">
            {HIGHLIGHTS.map((item) => (
              <li key={item} className="flex gap-3 text-sm leading-relaxed">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-sidebar-primary" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <main className="flex flex-col px-6 py-10 sm:px-10">
        <BrandMark className="lg:hidden" />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</div>
      </main>
    </div>
  );
}
