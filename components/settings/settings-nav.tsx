"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Bot, ShieldCheck, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/ayarlar", label: "Profil", icon: UserRound },
  { href: "/ayarlar/guvenlik", label: "Güvenlik", icon: ShieldCheck },
  { href: "/ayarlar/bildirimler", label: "Bildirim tercihleri", icon: Bell },
  { href: "/ayarlar/yapay-zeka", label: "Yapay zekâ kullanımım", icon: Bot },
];

/** Ayarlar alt menüsü: masaüstünde dikey, mobilde yatay kaydırılabilir. */
export function SettingsNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Ayarlar" className="-mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0">
      {ITEMS.map((item) => {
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
