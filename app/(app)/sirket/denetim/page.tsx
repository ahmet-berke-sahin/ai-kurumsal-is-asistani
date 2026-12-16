import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft, ChevronRight, History } from "lucide-react";
import { EmptyState } from "@/components/feedback/empty-state";
import { UserAvatar } from "@/components/layout/user-avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AUDIT_CATEGORIES, isAuditCategory, type AuditCategory } from "@/lib/audit-labels";
import { fmt } from "@/lib/format";
import { requirePageContext } from "@/lib/tenant/page";
import { cn } from "@/lib/utils";
import { listAuditLogs } from "@/services/admin.service";

export const metadata: Metadata = { title: "Denetim kaydı" };

export default function AuditPage(props: PageProps<"/sirket/denetim">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
      <Audit {...props} />
    </Suspense>
  );
}

function href(category: AuditCategory | undefined, page: number) {
  const q = new URLSearchParams();
  if (category) q.set("kategori", category);
  if (page > 1) q.set("sayfa", String(page));
  const s = q.toString();
  return `/sirket/denetim${s ? `?${s}` : ""}`;
}

async function Audit({ searchParams }: PageProps<"/sirket/denetim">) {
  const ctx = await requirePageContext("audit:read");
  const sp = await searchParams;
  const rawCategory = typeof sp.kategori === "string" ? sp.kategori : undefined;
  const category = isAuditCategory(rawCategory) ? rawCategory : undefined;
  const page = Math.max(1, Number.parseInt(typeof sp.sayfa === "string" ? sp.sayfa : "1", 10) || 1);
  const log = await listAuditLogs(ctx, { page, category });

  const filters: [AuditCategory | undefined, string][] = [[undefined, "Tümü"], ...(Object.entries(AUDIT_CATEGORIES) as [AuditCategory, string][])];

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">Şirketteki yönetim işlemleri: kim, ne zaman, ne yaptı. Kayıtlar değiştirilemez.</p>
        <nav aria-label="Kategori" className="flex flex-wrap gap-1">
          {filters.map(([key, label]) => (
            <Link
              key={label}
              href={href(key, 1)}
              aria-current={key === category ? "page" : undefined}
              className={cn(
                "rounded-md px-2.5 py-1 text-sm transition-colors",
                key === category ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>

      {log.items.length === 0 ? (
        <EmptyState icon={History} title="Kayıt bulunamadı" description={page > 1 ? "Bu sayfada kayıt yok." : "Bu kategoride henüz yönetim işlemi yapılmamış."} />
      ) : (
        <Card className="gap-0 py-0">
          <ul className="divide-y">
            {log.items.map((a) => (
              <li key={a.id} className="flex items-start gap-3 px-5 py-3">
                <UserAvatar user={a.actor ?? { name: "?", image: null }} className="mt-0.5 size-8" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm">
                    <span className="font-medium">{a.actor?.name ?? "Silinmiş kullanıcı"}</span>
                    <span className="text-muted-foreground"> · </span>
                    {a.label}
                  </p>
                  {a.detail && <p className="text-sm text-muted-foreground">{a.detail}</p>}
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    <time dateTime={a.createdAt.toISOString()}>{fmt.dateTime(a.createdAt)}</time>
                    {a.ipAddress && ` · IP ${a.ipAddress}`}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {log.pageCount > 1 && (
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-muted-foreground">
            {log.total} kayıt · Sayfa {log.page} / {log.pageCount}
          </span>
          <div className="flex gap-2">
            {log.page > 1 ? (
              <Button asChild variant="outline" size="sm">
                <Link href={href(category, log.page - 1)}><ChevronLeft />Önceki</Link>
              </Button>
            ) : (
              <Button variant="outline" size="sm" disabled><ChevronLeft />Önceki</Button>
            )}
            {log.page < log.pageCount ? (
              <Button asChild variant="outline" size="sm">
                <Link href={href(category, log.page + 1)}>Sonraki<ChevronRight /></Link>
              </Button>
            ) : (
              <Button variant="outline" size="sm" disabled>Sonraki<ChevronRight /></Button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
