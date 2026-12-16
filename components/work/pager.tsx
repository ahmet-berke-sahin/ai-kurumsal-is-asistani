"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Sayfalama: sayfa numarası URL'de (`?sayfa=`) tutulur; geri tuşu ve paylaşılan bağlantılar çalışır.
 * Tek sayfalık sonuçta yalnızca toplam sayı gösterilir.
 */
export function Pager({
  page,
  pageCount,
  total,
  pageSize,
  unit,
  param = "sayfa",
  className,
}: {
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  /** "görev", "kayıt" gibi. */
  unit: string;
  param?: string;
  className?: string;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const href = (p: number) => {
    const next = new URLSearchParams(params.toString());
    if (p <= 1) next.delete(param);
    else next.set(param, String(p));
    const qs = next.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  };
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  return (
    <nav aria-label="Sayfalama" className={cn("flex flex-wrap items-center justify-between gap-3 text-sm", className)}>
      <p className="text-muted-foreground tabular-nums">
        {total === 0 ? `0 ${unit}` : pageCount > 1 ? `${from}–${to} / ${total} ${unit}` : `${total} ${unit}`}
      </p>
      {pageCount > 1 && (
        <div className="flex items-center gap-1">
          <PageLink href={href(page - 1)} disabled={page <= 1} label="Önceki sayfa">
            <ChevronLeft />
            <span className="hidden sm:inline">Önceki</span>
          </PageLink>
          <span className="px-2 text-muted-foreground tabular-nums" aria-current="page">
            Sayfa {page} / {pageCount}
          </span>
          <PageLink href={href(page + 1)} disabled={page >= pageCount} label="Sonraki sayfa">
            <span className="hidden sm:inline">Sonraki</span>
            <ChevronRight />
          </PageLink>
        </div>
      )}
    </nav>
  );
}

function PageLink({ href, disabled, label, children }: { href: string; disabled: boolean; label: string; children: React.ReactNode }) {
  if (disabled) {
    return (
      <Button variant="outline" size="sm" disabled aria-label={label}>
        {children}
      </Button>
    );
  }
  return (
    <Button asChild variant="outline" size="sm">
      <Link href={href} aria-label={label}>
        {children}
      </Link>
    </Button>
  );
}
