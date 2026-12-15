import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Building2, ShieldCheck, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { can, ROLE_LABELS } from "@/lib/permissions/roles";
import { requirePageContext } from "@/lib/tenant/page";
import { getCompany } from "@/services/company.service";

export const metadata: Metadata = { title: "Genel Bakış" };

export default function OverviewPage() {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <Overview />
    </Suspense>
  );
}

async function Overview() {
  const ctx = await requirePageContext();
  const company = await getCompany(ctx);
  const firstName = ctx.user.name.split(" ")[0];
  const hour = Number(
    new Intl.DateTimeFormat("tr-TR", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/Istanbul" }).format(new Date()),
  );
  const greeting = hour < 12 ? "Günaydın" : hour < 18 ? "İyi günler" : "İyi akşamlar";

  return (
    <div className="grid gap-8">
      <div>
        <p className="text-sm text-muted-foreground">{company.name}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          {greeting}, {firstName}
        </h1>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard icon={Building2} label="Aktif şirket" value={company.name} />
        <StatCard icon={ShieldCheck} label="Rolünüz" value={ROLE_LABELS[ctx.role]} />
        <StatCard icon={Users} label="Aktif çalışan" value={String(company._count.members)} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Çalışma alanınız hazır</CardTitle>
          <CardDescription>
            Hesabınız ve şirket bağlamınız güvenli şekilde oluşturuldu. İş kayıtları, görevler, projeler ve yapay zekâ
            asistanı sonraki geliştirme aşamalarında bu panele eklenecek.
          </CardDescription>
        </CardHeader>
        {can(ctx.role, "member:invite") && (
          <CardContent>
            <Link
              href="/sirket/calisanlar"
              className="inline-flex items-center gap-2 text-sm font-medium text-brand hover:underline"
            >
              Ekibinizi davet edin →
            </Link>
          </CardContent>
        )}
      </Card>

      {company.description && (
        <p className="text-sm text-muted-foreground">
          <Badge variant="secondary" className="mr-2">
            Şirket hakkında
          </Badge>
          {company.description}
        </p>
      )}
    </div>
  );
}

function StatCard({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: string }) {
  return (
    <Card className="gap-2 py-5">
      <CardContent className="flex items-center gap-3 px-5">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="truncate font-semibold">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function OverviewSkeleton() {
  return (
    <div className="grid gap-8" aria-busy="true">
      <div className="grid gap-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-8 w-64" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-20 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-36 rounded-xl" />
    </div>
  );
}
