"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Loader2, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ROLE_LABELS, ROLES } from "@/lib/permissions/roles";

const ALL = "all";

/** Çalışan listesi filtreleri; durum URL'de tutulur (paylaşılabilir, geri tuşuyla çalışır). */
export function MemberFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [query, setQuery] = useState(params.get("ara") ?? "");

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    const s = next.toString();
    startTransition(() => router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false }));
  }

  useEffect(() => {
    if ((params.get("ara") ?? "") === query) return;
    const t = setTimeout(() => setParam("ara", query.trim() || null), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ad veya e-posta ara" aria-label="Çalışan ara" className="pl-8" maxLength={100} />
        {isPending && <Loader2 className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
      </div>
      <div className="flex gap-2">
        <Select value={params.get("rol") ?? ALL} onValueChange={(v) => setParam("rol", v === ALL ? null : v)}>
          <SelectTrigger className="w-full sm:w-44" aria-label="Rol"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Tüm roller</SelectItem>
            {ROLES.map((r) => <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={params.get("durum") ?? ALL} onValueChange={(v) => setParam("durum", v === ALL ? null : v)}>
          <SelectTrigger className="w-full sm:w-36" aria-label="Durum"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Tüm durumlar</SelectItem>
            <SelectItem value="ACTIVE">Aktif</SelectItem>
            <SelectItem value="DISABLED">Devre dışı</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
