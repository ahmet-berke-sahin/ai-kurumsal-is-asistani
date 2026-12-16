"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from "recharts";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { FormField, fieldErrors } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { OptionSelect } from "@/components/work/option-select";
import { api } from "@/lib/api/client";
import { fmt } from "@/lib/format";
import { AI_PROVIDER_LABELS, AI_PROVIDERS, aiBudgetSchema, modelPriceSchema } from "@/lib/validations/ai-admin";

const errorMessage = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

/** "0,15" ve "0.15" ikisini de kabul eder; boş → NaN (şema "sayı olmalı" der). */
const toNumber = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim().replace(/\s/g, "").replace(",", ".");
  return s === "" ? Number.NaN : Number(s);
};

// ---------------------------------------------------------------------------
// Günlük kullanım grafiği
// ---------------------------------------------------------------------------

const chartConfig = {
  requests: { label: "İstek", color: "var(--chart-2)" },
  cost: { label: "Tahmini maliyet (USD)", color: "var(--chart-1)" },
} satisfies ChartConfig;

export type UsagePoint = { key: string; label: string; requests: number; tokens: number; cost: number };

export function AIUsageChart({ data }: { data: UsagePoint[] }) {
  return (
    <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full">
      <ComposedChart data={data} margin={{ left: -12, right: 0, top: 8 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} interval="preserveStartEnd" minTickGap={8} />
        <YAxis yAxisId="requests" allowDecimals={false} tickLine={false} axisLine={false} width={36} />
        <YAxis yAxisId="cost" orientation="right" tickLine={false} axisLine={false} width={64} tickFormatter={(v: number) => fmt.usdPrice(v)} />
        <ChartTooltip
          cursor={{ fill: "var(--muted)" }}
          content={
            <ChartTooltipContent
              labelFormatter={(_, payload) => {
                const key = payload?.[0]?.payload?.key as string | undefined;
                return key ? fmt.dateOnlyShort(`${key}T00:00:00Z`) : "";
              }}
              formatter={(value, name) => (
                <span className="flex w-full justify-between gap-4">
                  <span className="text-muted-foreground">{chartConfig[name as keyof typeof chartConfig]?.label ?? name}</span>
                  <span className="font-mono font-medium tabular-nums">{name === "cost" ? fmt.usd(Number(value)) : fmt.int(Number(value))}</span>
                </span>
              )}
            />
          }
        />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar yAxisId="requests" dataKey="requests" fill="var(--color-requests)" radius={[4, 4, 0, 0]} maxBarSize={18} />
        <Line yAxisId="cost" dataKey="cost" type="monotone" stroke="var(--color-cost)" strokeWidth={2} dot={false} />
      </ComposedChart>
    </ChartContainer>
  );
}

// ---------------------------------------------------------------------------
// Bütçe ve limitler
// ---------------------------------------------------------------------------

export type BudgetValues = {
  aiEnabled: boolean;
  monthlyBudgetUsd: number;
  perUserDailyRequests: number;
  perUserDailyTokens: number;
  alertThresholdPercent: number;
};

export function AIBudgetForm({ initial }: { initial: BudgetValues }) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initial.aiEnabled);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const parsed = aiBudgetSchema.safeParse({
      aiEnabled: enabled,
      monthlyBudgetUsd: toNumber(data.get("monthlyBudgetUsd")),
      perUserDailyRequests: toNumber(data.get("perUserDailyRequests")),
      perUserDailyTokens: toNumber(data.get("perUserDailyTokens")),
      alertThresholdPercent: toNumber(data.get("alertThresholdPercent")),
    });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error.issues));
    setErrors({});
    setPending(true);
    try {
      await api("/api/ai/budget", { method: "PATCH", body: parsed.data });
      toast.success("Yapay zekâ bütçesi ve limitleri kaydedildi.");
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err, "Ayarlar kaydedilemedi."));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
        <div className="grid gap-0.5">
          <Label htmlFor="aiEnabled">Yapay zekâ özellikleri</Label>
          <p className="text-xs text-muted-foreground">Kapalıyken çalışanlar AI özelliklerini kullanamaz; uygulamanın geri kalanı çalışır.</p>
        </div>
        <Switch id="aiEnabled" checked={enabled} onCheckedChange={setEnabled} disabled={pending} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="monthlyBudgetUsd"
          label="Aylık bütçe (USD)"
          inputMode="decimal"
          defaultValue={String(initial.monthlyBudgetUsd)}
          error={errors.monthlyBudgetUsd}
          hint="Tahmini maliyet bu tutara ulaşınca yeni istekler ay sonuna kadar engellenir."
          disabled={pending}
        />
        <FormField
          id="alertThresholdPercent"
          label="Uyarı eşiği (%)"
          inputMode="numeric"
          defaultValue={String(initial.alertThresholdPercent)}
          error={errors.alertThresholdPercent}
          hint="Bütçenin bu yüzdesine gelince yöneticilere bildirim gider (ayda bir)."
          disabled={pending}
        />
        <FormField
          id="perUserDailyRequests"
          label="Kişi başı günlük istek"
          inputMode="numeric"
          defaultValue={String(initial.perUserDailyRequests)}
          error={errors.perUserDailyRequests}
          disabled={pending}
        />
        <FormField
          id="perUserDailyTokens"
          label="Kişi başı günlük token"
          inputMode="numeric"
          defaultValue={String(initial.perUserDailyTokens)}
          error={errors.perUserDailyTokens}
          disabled={pending}
        />
      </div>
      {errors[""] && <p className="text-xs text-destructive">{errors[""]}</p>}
      <div>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          Kaydet
        </Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Model fiyatı
// ---------------------------------------------------------------------------

export function ModelPriceDialog({
  trigger,
  today,
  preset,
}: {
  trigger: ReactNode;
  /** İstanbul'a göre bugün ("YYYY-MM-DD"); gelecek tarih seçilemez. */
  today: string;
  preset?: { provider: string; model: string; input?: number; output?: number };
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [provider, setProvider] = useState<string | null>(preset?.provider ?? "gemini");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const fixed = Boolean(preset);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const parsed = modelPriceSchema.safeParse({
      provider,
      model: fixed ? preset!.model : data.get("price-model"),
      inputPricePer1MUsd: toNumber(data.get("price-input")),
      outputPricePer1MUsd: toNumber(data.get("price-output")),
      effectiveFrom: data.get("price-from"),
    });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error.issues));
    setErrors({});
    setPending(true);
    try {
      const res = await api<{ recalculated: number }>("/api/ai/prices", { body: parsed.data });
      toast.success(
        res.recalculated > 0
          ? `Fiyat kaydedildi; ${fmt.int(res.recalculated)} kaydın tahmini maliyeti yeniden hesaplandı.`
          : "Fiyat kaydedildi.",
      );
      setOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err, "Fiyat kaydedilemedi."));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setErrors({}); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{fixed ? `${preset!.model} fiyatı` : "Model fiyatı ekle"}</DialogTitle>
          <DialogDescription>
            Sağlayıcının güncel fiyat sayfasındaki <strong>1 milyon token</strong> başına USD fiyatını girin. Fiyat yalnızca şirketiniz için
            geçerlidir; geçerlilik tarihinden itibaren kayıtların tahmini maliyeti bu fiyatla yeniden hesaplanır.
          </DialogDescription>
        </DialogHeader>
        <form id="model-price-form" onSubmit={onSubmit} noValidate className="grid gap-4">
          {!fixed && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="price-provider">Sağlayıcı</Label>
                <OptionSelect
                  id="price-provider"
                  value={provider}
                  onChange={setProvider}
                  options={AI_PROVIDERS.map((p) => ({ id: p, name: AI_PROVIDER_LABELS[p] }))}
                  disabled={pending}
                />
                {errors.provider && <p className="text-xs text-destructive">{errors.provider}</p>}
              </div>
              <FormField id="price-model" label="Model adı" placeholder="ör. gemini-3.5-flash" error={errors.model} disabled={pending} maxLength={100} />
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="price-input"
              label="Girdi (USD / 1M token)"
              inputMode="decimal"
              defaultValue={preset?.input !== undefined ? String(preset.input) : ""}
              error={errors.inputPricePer1MUsd}
              disabled={pending}
            />
            <FormField
              id="price-output"
              label="Çıktı (USD / 1M token)"
              inputMode="decimal"
              defaultValue={preset?.output !== undefined ? String(preset.output) : ""}
              error={errors.outputPricePer1MUsd}
              hint="Gemini'de düşünme tokenleri de çıktı olarak ücretlendirilir."
              disabled={pending}
            />
          </div>
          <FormField
            id="price-from"
            label="Geçerlilik başlangıcı"
            type="date"
            max={today}
            defaultValue={today}
            error={errors.effectiveFrom}
            hint="Bu günden itibaren yapılan istekler bu fiyatla hesaplanır. Ayın başını seçerseniz bu ayın tamamı yeniden hesaplanır."
            disabled={pending}
          />
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
            Vazgeç
          </Button>
          <Button type="submit" form="model-price-form" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            Kaydet
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
