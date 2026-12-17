import type { Metadata } from "next";
import { isDemoLockedCompany } from "@/lib/demo/guard";
import { DemoLock } from "@/components/demo/demo-lock";
import Link from "next/link";
import { Suspense } from "react";
import type { LucideIcon } from "lucide-react";
import { AlertTriangle, Ban, Coins, DatabaseZap, Gauge, Plus, RefreshCw, Sparkles, Tag, Timer } from "lucide-react";
import { AIBudgetForm, AIUsageChart, ModelPriceDialog } from "@/components/ai/ai-admin";
import { UserAvatar } from "@/components/layout/user-avatar";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { AI_OPERATION_LABELS, aiErrorLabel } from "@/lib/ai-labels";
import { fmt } from "@/lib/format";
import { can, ROLE_LABELS } from "@/lib/permissions/roles";
import { requirePageContext } from "@/lib/tenant/page";
import { cn } from "@/lib/utils";
import { dayKey } from "@/lib/utils/dates";
import { AI_PROVIDER_LABELS } from "@/lib/validations/ai-admin";
import { aiUsageOverview, listModelPrices } from "@/services/ai/usage.service";

export const metadata: Metadata = { title: "Yapay zekâ kullanımı" };

const monthLabel = new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "UTC" });
const monthName = (key: string) => monthLabel.format(new Date(`${key}-15T00:00:00Z`));
const providerName = (p: string) => (p === "mock" ? "Demo modu (gerçek AI değil)" : (AI_PROVIDER_LABELS[p as keyof typeof AI_PROVIDER_LABELS] ?? p));
const dec1 = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export default function AIUsagePage({ searchParams }: PageProps<"/sirket/yapay-zeka">) {
  return (
    <Suspense fallback={<UsageSkeleton />}>
      <AIUsage searchParams={searchParams} />
    </Suspense>
  );
}

async function AIUsage({ searchParams }: { searchParams: PageProps<"/sirket/yapay-zeka">["searchParams"] }) {
  const ctx = await requirePageContext("ai:usage-read");
  const sp = await searchParams;
  const month = typeof sp.ay === "string" ? sp.ay : null;
  const now = new Date();
  const [o, prices, locked] = await Promise.all([aiUsageOverview(ctx, month, now), listModelPrices(ctx, now), isDemoLockedCompany(ctx.companyId)]);
  const manage = can(ctx.role, "ai:budget-manage");
  // Demo şirketinde fiyat ve limitler salt okunur (ücretsiz AI kotası korunur).
  const editPrices = manage && !locked;
  const today = dayKey(now);
  const t = o.totals;
  const used = Math.min(100, o.budgetUsedPercent);
  const errorRate = t.requests > 0 ? (t.errors / t.requests) * 100 : 0;

  return (
    <>
      <div className="flex flex-col gap-3 2xl:flex-row 2xl:items-center 2xl:justify-between">
        <p className="text-sm text-muted-foreground">
          Şirketin yapay zekâ istekleri, token kullanımı ve tahmini maliyeti. İçerikler kaydedilmez; yalnızca sayılar gösterilir.
        </p>
        <nav aria-label="Ay seçimi" className="flex flex-wrap gap-1">
          {o.months.map((m) => (
            <Link
              key={m}
              href={m === o.months[0] ? "/sirket/yapay-zeka" : `/sirket/yapay-zeka?ay=${m}`}
              aria-current={m === o.month ? "page" : undefined}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs whitespace-nowrap transition-colors",
                m === o.month ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {monthName(m)}
            </Link>
          ))}
        </nav>
      </div>

      {!o.budget.aiEnabled && (
        <Alert variant="destructive">
          <Ban />
          <AlertTitle>Yapay zekâ özellikleri kapalı</AlertTitle>
          <AlertDescription>Çalışanlar şu anda AI özelliklerini kullanamıyor. Aşağıdaki ayarlardan açabilirsiniz.</AlertDescription>
        </Alert>
      )}
      {o.isCurrentMonth && o.budget.aiEnabled && o.budgetUsedPercent >= 100 && (
        <Alert variant="destructive">
          <Coins />
          <AlertTitle>Aylık bütçe doldu</AlertTitle>
          <AlertDescription>
            Yeni yapay zekâ istekleri ay sonuna kadar engelleniyor.{manage ? " Devam etmek için aşağıdan aylık bütçeyi artırabilirsiniz." : ""}
          </AlertDescription>
        </Alert>
      )}
      {o.unpriced.length > 0 && (
        <Alert className="border-warning/40 bg-warning/5">
          <AlertTriangle className="text-warning" />
          <AlertTitle>Fiyatı tanımlı olmayan kullanım var</AlertTitle>
          <AlertDescription>
            <p>
              {o.unpriced.map((u) => `${u.model} (${fmt.int(u.requests)} istek)`).join(", ")} için fiyat olmadığından tahmini maliyet hesaplanamadı.
              Bu istekler bütçe kontrolüne <strong>sayılmıyor</strong>. Aşağıdaki &quot;Model fiyatları&quot; bölümünden fiyat girin.
            </p>
          </AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi icon={Sparkles} label="Sağlayıcı isteği" value={fmt.int(t.requests)} hint={`${fmt.int(t.success)} başarılı`} />
        <Kpi icon={Coins} label="Tahmini maliyet" value={fmt.usd(t.costUsd)} hint={`bütçe ${fmt.usd(o.budget.monthlyBudgetUsd)}`} />
        <Kpi icon={Gauge} label="Token" value={fmt.compact(t.totalTokens)} hint={`${fmt.compact(t.promptTokens)} girdi · ${fmt.compact(t.completionTokens)} çıktı`} />
        <Kpi icon={DatabaseZap} label="Önbellekten" value={fmt.int(t.cachedHits)} hint="maliyetsiz yanıt" />
        <Kpi
          icon={AlertTriangle}
          label="Hata"
          value={fmt.int(t.errors)}
          hint={t.requests ? `%${dec1.format(errorRate)} · ${fmt.int(t.retried)} yeniden denendi` : "istek yok"}
          alert={t.errors > 0}
        />
        <Kpi icon={Ban} label="Engellenen" value={fmt.int(t.blocked)} hint="limit, bütçe veya kapalı" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Bütçe · {monthName(o.month)}</CardTitle>
          <CardDescription>
            {fmt.usd(t.costUsd)} / {fmt.usd(o.budget.monthlyBudgetUsd)} kullanıldı (%{dec1.format(o.budgetUsedPercent)}). Uyarı eşiği %
            {o.budget.alertThresholdPercent}.
            {t.avgLatencyMs !== null && (
              <span className="ml-1 inline-flex items-center gap-1">
                <Timer className="size-3.5" /> ortalama yanıt {dec1.format(t.avgLatencyMs / 1000)} sn
              </span>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5">
          <Progress
            value={used}
            aria-label="Bütçe kullanımı"
            className={cn(
              "h-2.5",
              o.budgetUsedPercent >= 100 ? "[&>*]:bg-destructive" : o.budgetUsedPercent >= o.budget.alertThresholdPercent ? "[&>*]:bg-warning" : "",
            )}
          />
          {o.series.some((d) => d.requests > 0) ? (
            <AIUsageChart data={o.series} />
          ) : (
            <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">Bu ay henüz yapay zekâ isteği yok.</p>
          )}
          <p className="text-xs text-muted-foreground">
            Maliyetler tanımlı model fiyatlarıyla hesaplanan <strong>tahminlerdir</strong>; gerçek fatura sağlayıcının panelindedir. Önbellekten dönen ve
            engellenen istekler maliyete ve limitlere sayılmaz.
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="gap-0 py-0">
          <CardHeader className="border-b py-4">
            <CardTitle className="text-sm">Özelliklere göre</CardTitle>
          </CardHeader>
          {o.byOperation.length === 0 ? (
            <Empty />
          ) : (
            <Table head={["Özellik", "İstek", "Token", "Maliyet"]}>
              {o.byOperation.map((r) => (
                <tr key={r.operation}>
                  <td>{AI_OPERATION_LABELS[r.operation] ?? r.operation}</td>
                  <Num>{fmt.int(r.requests)}</Num>
                  <Num>{fmt.int(r.tokens)}</Num>
                  <Num>{fmt.usd(r.costUsd)}</Num>
                </tr>
              ))}
            </Table>
          )}
        </Card>

        <Card className="gap-0 py-0">
          <CardHeader className="border-b py-4">
            <CardTitle className="text-sm">Modellere göre</CardTitle>
          </CardHeader>
          {o.byModel.length === 0 ? (
            <Empty />
          ) : (
            <Table head={["Model", "İstek", "Token", "Maliyet"]}>
              {o.byModel.map((r) => (
                <tr key={`${r.provider}|${r.model}`}>
                  <td>
                    <span className="font-medium">{r.model}</span>
                    <span className="block text-xs text-muted-foreground">{providerName(r.provider)}</span>
                  </td>
                  <Num>{fmt.int(r.requests)}</Num>
                  <Num>{fmt.int(r.tokens)}</Num>
                  <Num>{r.provider === "mock" ? "ücretsiz" : o.unpriced.some((u) => u.provider === r.provider && u.model === r.model) ? "fiyat yok" : fmt.usd(r.costUsd)}</Num>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </div>

      <Card className="gap-0 py-0">
        <CardHeader className="border-b py-4">
          <CardTitle className="text-sm">Çalışanlara göre</CardTitle>
          <CardDescription>Yalnızca istek, token ve maliyet sayıları; sorular ve cevaplar kaydedilmez.</CardDescription>
        </CardHeader>
        {o.byUser.length === 0 ? (
          <Empty />
        ) : (
          <Table head={["Çalışan", "İstek", "Token", "Maliyet"]}>
            {o.byUser.map((u) => (
              <tr key={u.userId ?? "deleted"}>
                <td>
                  <span className="flex items-center gap-2">
                    <UserAvatar user={{ name: u.name, image: u.image }} className="size-7" />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{u.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {u.role ? ROLE_LABELS[u.role] : "—"}
                        {u.disabled && " · devre dışı"}
                      </span>
                    </span>
                  </span>
                </td>
                <Num>{fmt.int(u.requests)}</Num>
                <Num>{fmt.int(u.tokens)}</Num>
                <Num>{fmt.usd(u.costUsd)}</Num>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <Card className="gap-0 py-0">
        <CardHeader className="border-b py-4">
          <CardTitle className="flex items-center gap-2 text-sm">
            <RefreshCw className="size-4" />
            Hatalar ve engellemeler
          </CardTitle>
          <CardDescription>
            Geçici hatalarda (yoğunluk, zaman aşımı) istek otomatik olarak en fazla 3 kez denenir. Kota, anahtar ve geçersiz istek hataları tekrar denenmez.
          </CardDescription>
        </CardHeader>
        {o.errorCodes.length === 0 ? (
          <p className="px-6 py-4 text-sm text-muted-foreground">Bu ay hata veya engelleme yok.</p>
        ) : (
          <div className="grid gap-4 p-4 sm:p-6">
            <div className="flex flex-wrap gap-2">
              {o.errorCodes.map((e) => (
                <Badge key={`${e.status}|${e.errorCode}`} variant="outline" title={aiErrorLabel(e.errorCode).hint} className="gap-1.5">
                  {e.status === "BLOCKED" ? <Ban className="size-3" /> : <AlertTriangle className="size-3" />}
                  {aiErrorLabel(e.errorCode).label}
                  <span className="tabular-nums text-muted-foreground">{fmt.int(e.count)}</span>
                </Badge>
              ))}
            </div>
            <ul className="divide-y rounded-md border text-sm">
              {o.recentErrors.map((e) => (
                <li key={e.id} className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="min-w-0">
                    <span className="font-medium">{aiErrorLabel(e.errorCode).label}</span>
                    <span className="text-muted-foreground"> · {AI_OPERATION_LABELS[e.operation] ?? e.operation} · {e.userName}</span>
                    <span className="block text-xs text-muted-foreground">{aiErrorLabel(e.errorCode).hint}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {e.status === "ERROR" && `${e.attempts} deneme · `}
                    {fmt.dateTime(e.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <Card className="gap-0 py-0">
        <CardHeader className="flex flex-col gap-3 border-b py-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="grid gap-1.5">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Tag className="size-4" />
              Model fiyatları
            </CardTitle>
            <CardDescription>
              USD / 1 milyon token. Şirketinizin girdiği fiyat sistem varsayılanının önüne geçer. Güncel fiyatı sağlayıcının fiyat sayfasından doğrulayın.
            </CardDescription>
          </div>
          {editPrices && (
            <ModelPriceDialog
              today={today}
              trigger={
                <Button size="sm" variant="outline" className="shrink-0">
                  <Plus /> Fiyat ekle
                </Button>
              }
            />
          )}
        </CardHeader>
        {prices.models.length === 0 ? (
          <p className="px-6 py-4 text-sm text-muted-foreground">Henüz kullanılan veya fiyatı girilmiş bir model yok.</p>
        ) : (
          <Table head={["Model", "Girdi", "Çıktı", "Kaynak", ""]}>
            {prices.models.map((m) => (
              <tr key={`${m.provider}|${m.model}`}>
                <td>
                  <span className="font-medium">{m.model}</span>
                  {m.active && <Badge className="ml-2 align-middle">Kullanımda</Badge>}
                  <span className="block text-xs text-muted-foreground">{providerName(m.provider)}</span>
                </td>
                <Num>{m.price ? fmt.usdPrice(m.price.input) : "—"}</Num>
                <Num>{m.price ? fmt.usdPrice(m.price.output) : "—"}</Num>
                <td className="text-xs">
                  {m.price ? (
                    <>
                      {m.price.source === "company" ? "Şirket fiyatı" : "Sistem varsayılanı"}
                      <span className="block text-muted-foreground">{fmt.date(m.price.effectiveFrom)} itibarıyla</span>
                    </>
                  ) : (
                    <Badge variant="outline" className="border-warning/50 text-warning">Fiyat yok</Badge>
                  )}
                </td>
                <td className="text-right">
                  {editPrices && (
                    <ModelPriceDialog
                      today={today}
                      preset={{ provider: m.provider, model: m.model, input: m.price?.input, output: m.price?.output }}
                      trigger={
                        <Button size="sm" variant="ghost">
                          {m.price ? "Güncelle" : "Fiyat gir"}
                        </Button>
                      }
                    />
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
        {prices.history.length > 0 && (
          <details className="border-t px-6 py-3 text-sm">
            <summary className="cursor-pointer text-muted-foreground">Şirket fiyat geçmişi ({prices.history.length})</summary>
            <ul className="mt-2 grid gap-1 text-xs text-muted-foreground">
              {prices.history.map((h) => (
                <li key={h.id}>
                  {h.model}: girdi {fmt.usdPrice(h.inputPricePer1MUsd)} · çıktı {fmt.usdPrice(h.outputPricePer1MUsd)} — {fmt.date(h.effectiveFrom)} itibarıyla
                </li>
              ))}
            </ul>
          </details>
        )}
      </Card>

      {manage && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Bütçe ve limitler</CardTitle>
            <CardDescription>Değişiklikler denetim kaydına yazılır. Bütçe veya eşik değişirse bu ayın uyarıları yeni değerlere göre tekrar değerlendirilir.</CardDescription>
          </CardHeader>
          <CardContent>
            <DemoLock locked={locked} message="Demo şirketinin AI bütçesi ve limitleri sabittir: ücretsiz yapay zekâ kotasını tüm ziyaretçiler paylaşır.">
              <AIBudgetForm initial={o.budget} />
            </DemoLock>
          </CardContent>
        </Card>
      )}
    </>
  );
}

function Kpi({ icon: Icon, label, value, hint, alert }: { icon: LucideIcon; label: string; value: string; hint: string; alert?: boolean }) {
  return (
    <Card className={cn("gap-0 py-4", alert && "border-destructive/40")}>
      <CardContent className="px-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">{label}</p>
          <Icon className={cn("size-4 text-muted-foreground", alert && "text-destructive")} />
        </div>
        <p className={cn("mt-1 truncate text-xl font-semibold tabular-nums", alert && "text-destructive")}>{value}</p>
        <p className="text-xs leading-snug text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}

function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm [&_td]:px-4 [&_td]:py-2.5 [&_tbody_tr]:border-t">
        <thead>
          <tr className="text-left text-xs text-muted-foreground">
            {head.map((h, i) => (
              <th key={i} className={cn("px-4 py-2 font-medium", i > 0 && i < head.length && h && "text-right", !h && "w-px")}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function Num({ children }: { children: React.ReactNode }) {
  return <td className="text-right whitespace-nowrap tabular-nums">{children}</td>;
}

function Empty() {
  return <p className="px-6 py-4 text-sm text-muted-foreground">Bu ay kayıt yok.</p>;
}

function UsageSkeleton() {
  return (
    <div className="grid gap-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-xl" />
      <Skeleton className="h-48 rounded-xl" />
    </div>
  );
}
