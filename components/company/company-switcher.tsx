"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Building2, Check, ChevronsUpDown, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api } from "@/lib/api/client";
import { ROLE_LABELS, type Role } from "@/lib/permissions/roles";

type CompanyOption = { id: string; name: string; role: Role };

/** Kullanıcının üye olduğu şirketler arasında geçiş. Sunucu üyeliği doğrular. */
export function CompanySwitcher({ companies, activeId }: { companies: CompanyOption[]; activeId: string }) {
  const router = useRouter();
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const active = companies.find((c) => c.id === activeId);

  async function switchTo(id: string) {
    if (id === activeId) return;
    setSwitchingId(id);
    try {
      await api("/api/companies/active", { body: { companyId: id } });
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Şirket değiştirilemedi.");
    } finally {
      setSwitchingId(null);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="max-w-64 justify-between gap-2">
          {switchingId ? <Loader2 className="animate-spin" /> : <Building2 />}
          <span className="truncate">{active?.name ?? "Şirket seçin"}</span>
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel className="text-xs text-muted-foreground">Şirketlerim</DropdownMenuLabel>
        {companies.map((c) => (
          <DropdownMenuItem key={c.id} onSelect={() => switchTo(c.id)} className="gap-2">
            <div className="min-w-0 flex-1">
              <p className="truncate">{c.name}</p>
              <p className="text-xs text-muted-foreground">{ROLE_LABELS[c.role]}</p>
            </div>
            {c.id === activeId && <Check className="size-4" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/baslangic" className="gap-2">
            <Plus className="size-4" />
            Şirket oluştur veya katıl
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
