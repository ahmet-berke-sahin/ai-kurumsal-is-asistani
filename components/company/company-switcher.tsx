"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, ChevronsUpDown, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import { api } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { ROLE_LABELS, type Role } from "@/lib/permissions/roles";
import { initials } from "@/lib/utils/initials";

export type CompanyOption = { id: string; name: string; role: Role; logoUrl: string | null };

/**
 * Sidebar üstündeki şirket değiştirici.
 * Seçilen companyId sunucuya yalnızca bir "istek" olarak gider; sunucu üyeliği doğrular.
 */
export function CompanySwitcher({ companies, activeId }: { companies: CompanyOption[]; activeId: string }) {
  const router = useRouter();
  const { isMobile } = useSidebar();
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const active = companies.find((c) => c.id === activeId);

  async function switchTo(id: string) {
    if (id === activeId) return;
    setSwitchingId(id);
    try {
      await api("/api/companies/active", { body: { companyId: id } });
      router.push("/genel-bakis");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Şirket değiştirilemedi.");
    } finally {
      setSwitchingId(null);
    }
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              {switchingId ? (
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                  <Loader2 className="size-4 animate-spin" />
                </span>
              ) : (
                <CompanyMark name={active?.name ?? "?"} logoUrl={active?.logoUrl ?? null} className="size-8 rounded-lg bg-sidebar-primary text-xs text-sidebar-primary-foreground" />
              )}
              <span className="grid flex-1 text-left leading-tight">
                <span className="truncate text-sm font-semibold text-sidebar-accent-foreground">
                  {active?.name ?? "Şirket seçin"}
                </span>
                <span className="truncate text-xs">{active ? ROLE_LABELS[active.role] : ""}</span>
              </span>
              <ChevronsUpDown className="ml-auto size-4 opacity-60" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-60"
            side={isMobile ? "bottom" : "right"}
            align="start"
            sideOffset={6}
          >
            <DropdownMenuLabel className="text-xs text-muted-foreground">Şirketlerim</DropdownMenuLabel>
            {companies.map((c) => (
              <DropdownMenuItem key={c.id} onSelect={() => switchTo(c.id)} className="gap-2.5">
                <CompanyMark name={c.name} logoUrl={c.logoUrl} className="size-7 rounded-md border text-[10px]" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{c.name}</span>
                  <span className="block text-xs text-muted-foreground">{ROLE_LABELS[c.role]}</span>
                </span>
                {c.id === activeId && <Check className="size-4" />}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/baslangic" className="gap-2.5">
                <span className="grid size-7 place-items-center rounded-md border border-dashed">
                  <Plus className="size-3.5" />
                </span>
                Şirket oluştur veya katıl
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

/** Şirket logosu varsa logo, yoksa baş harfler. Logo, doğrulanmış küçük bir data URL'dir. */
function CompanyMark({ name, logoUrl, className }: { name: string; logoUrl: string | null; className?: string }) {
  return (
    <span className={cn("grid shrink-0 place-items-center overflow-hidden font-semibold", className, logoUrl && "bg-white")}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {logoUrl ? <img src={logoUrl} alt="" className="size-full object-contain" /> : initials(name)}
    </span>
  );
}
