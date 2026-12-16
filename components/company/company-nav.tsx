"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, Building2, History, KeyRound, LayoutDashboard, Settings2, Users, UsersRound } from "lucide-react";
import { can, type Permission, type Role } from "@/lib/permissions/roles";
import { cn } from "@/lib/utils";

const ITEMS: { href: string; label: string; icon: typeof Building2; permission: Permission }[] = [
  { href: "/sirket", label: "Genel bakış", icon: LayoutDashboard, permission: "company:update" },
  { href: "/sirket/calisanlar", label: "Çalışanlar", icon: Users, permission: "member:read" },
  { href: "/sirket/ekipler", label: "Ekipler", icon: UsersRound, permission: "task:read-team" },
  { href: "/sirket/roller", label: "Roller ve izinler", icon: KeyRound, permission: "member:read" },
  { href: "/sirket/yapay-zeka", label: "Yapay zekâ", icon: Bot, permission: "ai:usage-read" },
  { href: "/sirket/denetim", label: "Denetim kaydı", icon: History, permission: "audit:read" },
  { href: "/sirket/ayarlar", label: "Şirket ayarları", icon: Settings2, permission: "company:update" },
];

/** Şirket yönetimi alt menüsü. Rol yalnızca görünümü süzer; her sayfa ve API yetkiyi ayrıca denetler. */
export function CompanyNav({ role }: { role: Role }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Şirket yönetimi" className="-mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0">
      {ITEMS.filter((i) => can(role, i.permission)).map((item) => {
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors",
              active ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <item.icon className="size-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
