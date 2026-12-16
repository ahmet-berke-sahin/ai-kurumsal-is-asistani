import type { Metadata } from "next";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/feedback/form-skeleton";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { AI_OPERATION_LABELS } from "@/lib/ai-labels";
import { fmt } from "@/lib/format";
import { requirePageContext } from "@/lib/tenant/page";
import { cn } from "@/lib/utils";
import { myAiUsage } from "@/services/ai/usage.service";

export const metadata: Metadata = { title: "Yapay zekâ kullanımım" };

export default function MyAIUsagePage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Yapay zekâ kullanımım</CardTitle>
        <CardDescription>
          Bugünkü ve bu ayki yapay zekâ kullanımınız. Günlük limitler şirket yöneticisi tarafından belirlenir ve her gün (İstanbul saatiyle) sıfırlanır.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Suspense fallback={<FormSkeleton />}>
          <Usage />
        </Suspense>
      </CardContent>
    </Card>
  );
}

async function Usage() {
  const ctx = await requirePageContext("ai:use");
  const u = await myAiUsage(ctx);
  return (
    <div className="grid gap-6">
      {!u.aiEnabled && (
        <Badge variant="destructive" className="w-fit">
          Yapay zekâ şirketiniz için kapalı
        </Badge>
      )}
      <div className="grid gap-5 sm:grid-cols-2">
        <Meter label="Bugünkü istek" used={u.today.requests} limit={u.today.requestLimit} format={fmt.int} />
        <Meter label="Bugünkü token" used={u.today.tokens} limit={u.today.tokenLimit} format={fmt.int} />
      </div>

      <div className="grid gap-3 border-t pt-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-medium">Bu ay</h3>
          <p className="text-xs text-muted-foreground">
            {fmt.int(u.month.requests)} istek · {fmt.int(u.month.tokens)} token · {fmt.int(u.month.cachedHits)} önbellekten
          </p>
        </div>
        {u.month.byOperation.length === 0 ? (
          <p className="text-sm text-muted-foreground">Bu ay henüz yapay zekâ kullanmadınız.</p>
        ) : (
          <ul className="divide-y rounded-md border text-sm">
            {u.month.byOperation.map((o) => (
              <li key={o.operation} className="flex items-center justify-between gap-3 px-3 py-2">
                <span>{AI_OPERATION_LABELS[o.operation] ?? o.operation}</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {fmt.int(o.requests)} istek · {fmt.int(o.tokens)} token
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Önbellekten dönen yanıtlar (aynı metnin tekrar analizi gibi) limitlere sayılmaz. Sorularınız ve AI cevaplarının içeriği kullanım kayıtlarına
        yazılmaz; yöneticiler yalnızca istek ve token sayılarını görür.
      </p>
    </div>
  );
}

function Meter({ label, used, limit, format }: { label: string; used: number; limit: number; format: (n: number) => string }) {
  const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium whitespace-nowrap">{label}</span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {format(used)} / {format(limit)}
        </span>
      </div>
      <Progress value={pct} aria-label={label} className={cn("h-2", pct >= 100 ? "[&>*]:bg-destructive" : pct >= 80 ? "[&>*]:bg-warning" : "")} />
    </div>
  );
}
