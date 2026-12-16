import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, CheckCircle2, Circle, Sparkles, UserRound, Users } from "lucide-react";
import {
  ProjectProgressList,
  RecentWorkLogs,
  TaskList,
  UpcomingMeetings,
  WidgetCard,
} from "@/components/dashboard/dashboard-widgets";
import { StatCards } from "@/components/dashboard/stat-cards";
import { WeeklyChart } from "@/components/dashboard/weekly-chart";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { appConfig } from "@/config/app.config";
import { prisma } from "@/lib/db/prisma";
import { can } from "@/lib/permissions/roles";
import { requirePageContext } from "@/lib/tenant/page";
import { greetingFor } from "@/lib/utils/dates";
import { DailyInsight } from "@/components/dashboard/daily-insight";
import { aiAccess } from "@/services/ai/access";
import { cachedDailyInsight } from "@/services/ai/daily-insight";
import { getDashboard, type DashboardData } from "@/services/dashboard.service";

export const metadata: Metadata = { title: "Genel Bakış" };

const longDate = new Intl.DateTimeFormat("tr-TR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: appConfig.timeZone,
});

async function Insight({ ctx }: { ctx: Awaited<ReturnType<typeof requirePageContext>> }) {
  const [ai, initial] = await Promise.all([aiAccess(ctx), cachedDailyInsight(ctx)]);
  return <DailyInsight initial={initial} ai={ai} />;
}

export default function OverviewPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const ctx = await requirePageContext();
  const now = new Date();
  const data = await getDashboard(ctx, now);
  const firstName = ctx.user.name.split(" ")[0];
  const isEmpty = isDashboardEmpty(data);

  return (
    <div className="grid grid-cols-1 gap-6">
      <section className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground first-letter:uppercase">
          {longDate.format(now)} · {ctx.companyName}
        </p>
        <h2 className="text-2xl font-semibold tracking-tight">
          {greetingFor(now)}, {firstName}
        </h2>
        {!isEmpty && (
          <p className="text-sm text-muted-foreground">
            Bu hafta <strong className="text-foreground">{data.weeklyTotals.completedTasks}</strong> görev tamamladınız ve{" "}
            <strong className="text-foreground">{data.weeklyTotals.workLogs}</strong> iş kaydı oluşturdunuz.
            {data.stats.overdue > 0 && (
              <>
                {" "}
                <span className="text-destructive">{data.stats.overdue} göreviniz gecikmiş durumda.</span>
              </>
            )}
          </p>
        )}
      </section>

      {isEmpty ? (
        <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
          <GettingStarted userId={ctx.userId} canInvite={can(ctx.role, "member:invite")} />
        </Suspense>
      ) : (
        <>
          <Suspense fallback={null}>
            <Insight ctx={ctx} />
          </Suspense>
          <StatCards stats={data.stats} />

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <WidgetCard title="Haftalık çalışma" description="Son 7 gün" className="xl:col-span-2">
              <div className="px-3 pt-4 pb-2">
                <WeeklyChart data={data.weekly} />
              </div>
            </WidgetCard>
            <WidgetCard title="Yaklaşan toplantılar" description="Önümüzdeki 7 gün">
              <UpcomingMeetings meetings={data.upcomingMeetings} />
            </WidgetCard>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <WidgetCard
              title="Devam eden görevler"
              description="Size atanan, üzerinde çalışılan veya bekleyen"
              action={
                <Link href="/gorevler?kapsam=mine" className="text-xs font-medium text-muted-foreground hover:text-foreground">
                  Tümü
                </Link>
              }
            >
              <TaskList tasks={data.inProgressTasks} empty="Devam eden göreviniz yok" />
            </WidgetCard>
            <WidgetCard title="Geciken görevler" description="Teslim tarihi geçmiş, tamamlanmamış">
              <TaskList tasks={data.overdueTasks} empty="Geciken göreviniz yok — harika!" overdue />
            </WidgetCard>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <WidgetCard title="Aktif projeler" description="Görev tamamlanma oranına göre ilerleme">
              <ProjectProgressList projects={data.projects} />
            </WidgetCard>
            <WidgetCard
              title="Son iş kayıtlarım"
              action={
                <Link href="/is-kayitlari" className="text-xs font-medium text-muted-foreground hover:text-foreground">
                  Tümü
                </Link>
              }
            >
              <RecentWorkLogs logs={data.recentWorkLogs} />
            </WidgetCard>
          </div>
        </>
      )}
    </div>
  );
}

function isDashboardEmpty(d: DashboardData) {
  const s = d.stats;
  return (
    s.todo + s.inProgress + s.waiting + s.completedToday + s.activeProjects === 0 &&
    d.weeklyTotals.completedTasks === 0 &&
    d.recentWorkLogs.length === 0 &&
    d.upcomingMeetings.length === 0
  );
}

/** Hiç kaydı olmayan hesaplar için başlangıç rehberi (adımlar gerçek verilere göre işaretlenir). */
async function GettingStarted({ userId, canInvite }: { userId: string; canInvite: boolean }) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { image: true, jobTitle: true } });
  const profileDone = Boolean(user.image && user.jobTitle);

  const steps = [
    {
      done: true,
      title: "Hesabınızı oluşturun ve şirketinize katılın",
      description: "Çalışma alanınız hazır.",
      href: null,
      icon: CheckCircle2,
    },
    {
      done: profileDone,
      title: "Profilinizi tamamlayın",
      description: "Unvanınızı ve profil fotoğrafınızı ekleyin; ekibiniz sizi tanısın.",
      href: "/ayarlar",
      icon: UserRound,
    },
    ...(canInvite
      ? [
          {
            done: false,
            title: "Ekibinizi davet edin",
            description: "Çalışanlarınızı rolleriyle birlikte şirketinize ekleyin.",
            href: "/sirket/calisanlar",
            icon: Users,
          },
        ]
      : []),
  ];

  return (
    <Card className="overflow-hidden py-0">
      <div className="grid md:grid-cols-[1.1fr_1fr]">
        <div className="relative overflow-hidden bg-sidebar p-8 text-sidebar-foreground">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 [background:radial-gradient(40rem_20rem_at_0%_0%,oklch(0.45_0.15_268/0.45),transparent_60%)]"
          />
          <Sparkles className="relative size-8 text-sidebar-primary" />
          <h3 className="relative mt-4 text-xl font-semibold text-white">Dijital iş hafızanız burada başlıyor</h3>
          <p className="relative mt-2 text-sm leading-relaxed">
            Görevleriniz, projeleriniz, toplantılarınız ve günlük iş kayıtlarınız bu panelde özetlenecek. Kayıt eklemeye
            başladığınızda istatistikler ve grafikler gerçek verilerinizle dolar.
          </p>
        </div>
        <CardContent className="p-6">
          <p className="text-sm font-semibold">Başlangıç adımları</p>
          <ol className="mt-4 grid gap-3">
            {steps.map((step) => {
              const Icon = step.done ? CheckCircle2 : Circle;
              const content = (
                <>
                  <Icon className={step.done ? "mt-0.5 size-5 shrink-0 text-success" : "mt-0.5 size-5 shrink-0 text-muted-foreground"} />
                  <span className="min-w-0 flex-1">
                    <span className={step.done ? "block text-sm text-muted-foreground line-through" : "block text-sm font-medium"}>
                      {step.title}
                    </span>
                    <span className="block text-xs text-muted-foreground">{step.description}</span>
                  </span>
                  {step.href && !step.done && <ArrowRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
                </>
              );
              return (
                <li key={step.title}>
                  {step.href && !step.done ? (
                    <Link href={step.href} className="flex gap-3 rounded-lg border p-3 transition-colors hover:bg-muted">
                      {content}
                    </Link>
                  ) : (
                    <div className="flex gap-3 rounded-lg border border-transparent p-3">{content}</div>
                  )}
                </li>
              );
            })}
          </ol>
        </CardContent>
      </div>
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-6" aria-busy="true" aria-label="Yükleniyor">
      <div className="grid gap-2">
        <Skeleton className="h-4 w-56" />
        <Skeleton className="h-8 w-72" />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Skeleton className="h-80 rounded-xl lg:col-span-2" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
    </div>
  );
}
