import { AlertTriangle, CheckCircle2, FolderKanban, Hourglass, Loader } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { DashboardData } from "@/services/dashboard.service";

type Stat = { label: string; value: number; icon: LucideIcon; tone: string; hint: string; alert?: boolean };

/** Dashboard üstündeki özet kartları — değerler kullanıcının gerçek kayıtlarından gelir. */
export function StatCards({ stats }: { stats: DashboardData["stats"] }) {
  const items: Stat[] = [
    { label: "Bugün tamamlanan", value: stats.completedToday, icon: CheckCircle2, tone: "bg-success/12 text-[oklch(0.45_0.11_155)]", hint: "görev" },
    { label: "Devam eden", value: stats.inProgress, icon: Loader, tone: "bg-accent text-accent-foreground", hint: "görev" },
    { label: "Bekleyen", value: stats.waiting + stats.todo, icon: Hourglass, tone: "bg-warning/15 text-[oklch(0.5_0.12_70)]", hint: `${stats.todo} yapılacak · ${stats.waiting} bekliyor` },
    { label: "Geciken", value: stats.overdue, icon: AlertTriangle, tone: "bg-destructive/10 text-destructive", hint: "teslim tarihi geçti", alert: stats.overdue > 0 },
    { label: "Aktif proje", value: stats.activeProjects, icon: FolderKanban, tone: "bg-chart-2/12 text-chart-2", hint: "üyesi olduğunuz" },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
      {items.map((s) => (
        <Card key={s.label} className={cn("gap-0 py-4 transition-shadow hover:shadow-md", s.alert && "border-destructive/30")}>
          <CardContent className="px-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground">{s.label}</p>
              <span className={cn("grid size-7 place-items-center rounded-md", s.tone)}>
                <s.icon className="size-3.5" />
              </span>
            </div>
            <p className={cn("mt-2 text-2xl font-semibold tabular-nums", s.alert && "text-destructive")}>{s.value}</p>
            <p className="truncate text-xs text-muted-foreground">{s.hint}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
