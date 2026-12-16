import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import type { LucideIcon } from "lucide-react";
import { AlertTriangle, ArrowRight, Bot, FolderKanban, History, ListTodo, MailPlus, Users, UsersRound } from "lucide-react";
import { WeeklyChart } from "@/components/dashboard/weekly-chart";
import { UserAvatar } from "@/components/layout/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fmt } from "@/lib/format";
import { PROJECT_STATUS, type ProjectStatusKey } from "@/lib/labels";
import { ROLE_LABELS, ROLES } from "@/lib/permissions/roles";
import { requirePageContext } from "@/lib/tenant/page";
import { cn } from "@/lib/utils";
import { companyOverview } from "@/services/admin.service";

export const metadata: Metadata = { title: "Şirket yönetimi" };

export default function CompanyOverviewPage() {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <Overview />
    </Suspense>
  );
}

const usd = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

async function Overview() {
  const ctx = await requirePageContext("company:update");
  const o = await companyOverview(ctx);
  const activeProjects = o.projects.byStatus.ACTIVE ?? 0;

  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi icon={Users} label="Aktif çalışan" value={o.members.active} hint={o.members.disabled ? `${o.members.disabled} devre dışı` : "tümü aktif"} />
        <Kpi icon={MailPlus} label="Bekleyen davet" value={o.members.pendingInvitations} hint="süresi dolmamış" />
        <Kpi icon={UsersRound} label="Ekip" value={o.teams} hint="tanımlı ekip" />
        <Kpi icon={FolderKanban} label="Aktif proje" value={activeProjects} hint={`toplam ${o.projects.total}`} />
        <Kpi icon={ListTodo} label="Açık görev" value={o.tasks.open} hint={`${o.tasks.unassigned} atanmamış`} />
        <Kpi icon={AlertTriangle} label="Geciken görev" value={o.tasks.overdue} hint="teslim tarihi geçti" alert={o.tasks.overdue > 0} />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Card className="gap-3">
          <CardHeader>
            <CardTitle className="text-sm">Şirket etkinliği · son 14 gün</CardTitle>
            <CardDescription>
              Son 7 günde {o.tasks.completedLast7Days} görev tamamlandı, {o.workLogsLast7Days} iş kaydı girildi. İş kayıtları yalnızca adet olarak sayılır; içerikleri sahibine özeldir.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <WeeklyChart data={o.series} />
          </CardContent>
        </Card>

        <div className="grid content-start gap-6">
          <Card className="gap-3">
            <CardHeader>
              <CardTitle className="text-sm">Çalışanlar</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm">
              {ROLES.map((r) => (
                <div key={r} className="flex items-center justify-between">
                  <span className="text-muted-foreground">{ROLE_LABELS[r]}</span>
                  <span className="font-medium tabular-nums">{o.members.byRole[r] ?? 0}</span>
                </div>
              ))}
              <Button asChild variant="outline" size="sm" className="mt-2">
                <Link href="/sirket/calisanlar">Çalışanları yönet</Link>
              </Button>
            </CardContent>
          </Card>

          <Card className="gap-3">
            <CardHeader>
              <CardTitle className="text-sm">Projeler</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {o.projects.total === 0 ? (
                <p className="text-sm text-muted-foreground">Henüz proje yok.</p>
              ) : (
                (Object.keys(PROJECT_STATUS) as ProjectStatusKey[])
                  .filter((s) => o.projects.byStatus[s])
                  .map((s) => (
                    <Badge key={s} variant="secondary" className="font-normal">
                      {PROJECT_STATUS[s]}: {o.projects.byStatus[s]}
                    </Badge>
                  ))
              )}
            </CardContent>
          </Card>

          <Card className="gap-3">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Bot className="size-4" />
                Yapay zekâ · bu ay
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-1 text-sm">
              {!o.ai.enabled && <Badge variant="destructive" className="mb-1 w-fit">AI kapalı</Badge>}
              <div className="flex justify-between">
                <span className="text-muted-foreground">İstek</span>
                <span className="font-medium tabular-nums">{o.ai.requestsThisMonth}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tahmini maliyet</span>
                <span className="font-medium tabular-nums">
                  {usd.format(o.ai.estimatedCostUsd)} / {usd.format(o.ai.monthlyBudgetUsd)}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Tahmin, tanımlı model fiyatlarından hesaplanır; gerçek fatura değildir.</p>
              <Button asChild variant="outline" size="sm" className="mt-2 w-fit">
                <Link href="/sirket/yapay-zeka">
                  Kullanım ve bütçe
                  <ArrowRight />
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <Card className="gap-0 py-0">
        <CardHeader className="flex flex-row items-center justify-between border-b py-4">
          <CardTitle className="flex items-center gap-2 text-sm">
            <History className="size-4" />
            Son yönetim işlemleri
          </CardTitle>
          <Button asChild variant="ghost" size="sm">
            <Link href="/sirket/denetim">
              Tümü
              <ArrowRight />
            </Link>
          </Button>
        </CardHeader>
        {o.recentAudit.length === 0 ? (
          <p className="px-6 py-4 text-sm text-muted-foreground">Henüz kayıt yok.</p>
        ) : (
          <ul className="divide-y">
            {o.recentAudit.map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-6 py-3">
                <UserAvatar user={a.actor ?? { name: "?", image: null }} className="size-7 text-[10px]" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">
                    <span className="font-medium">{a.actor?.name ?? "Silinmiş kullanıcı"}</span> · {a.label}
                  </p>
                  {a.detail && <p className="truncate text-xs text-muted-foreground">{a.detail}</p>}
                </div>
                <time className="shrink-0 text-xs text-muted-foreground" dateTime={a.createdAt.toISOString()}>
                  {fmt.dateTime(a.createdAt)}
                </time>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

function Kpi({ icon: Icon, label, value, hint, alert }: { icon: LucideIcon; label: string; value: number; hint: string; alert?: boolean }) {
  return (
    <Card className={cn("gap-0 py-4", alert && "border-destructive/30")}>
      <CardContent className="px-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <Icon className={cn("size-4 text-muted-foreground", alert && "text-destructive")} />
        </div>
        <p className={cn("mt-2 text-2xl font-semibold tabular-nums", alert && "text-destructive")}>{value}</p>
        <p className="truncate text-xs text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}

function OverviewSkeleton() {
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-xl" />
    </>
  );
}
