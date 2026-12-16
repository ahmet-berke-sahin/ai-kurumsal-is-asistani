import {
  Bell,
  Bot,
  Building2,
  CalendarDays,
  ClipboardList,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  NotebookPen,
  Settings,
  Users,
  UsersRound,
  BarChart3,
  type LucideIcon,
} from "lucide-react";
import type { Permission } from "@/lib/permissions/roles";

/**
 * Uygulamanın sol menüsü — tek kaynak.
 *
 * `available: false` olan modüller menüde görünür ama tıklanamaz ve
 * "Yakında" etiketi taşır. Böylece arayüzde çalışmayan sayfaya giden
 * buton bulunmaz; modül geliştirildiğinde yalnızca bu bayrak değişir.
 */
export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  available: boolean;
  /** Modülün planlandığı geliştirme aşaması (yalnızca hazır olmayanlar için). */
  stage?: number;
  /** Bu yetkiye sahip olmayan kullanıcılarda öğe gizlenir. */
  permission?: Permission;
};

export type NavGroup = { label: string; items: NavItem[] };

export const NAVIGATION: NavGroup[] = [
  {
    label: "Çalışma alanı",
    items: [
      { title: "Genel Bakış", href: "/genel-bakis", icon: LayoutDashboard, available: true },
      { title: "İş Kayıtlarım", href: "/is-kayitlari", icon: ClipboardList, available: true },
      { title: "Görevler", href: "/gorevler", icon: ListChecks, available: true },
      { title: "Projeler", href: "/projeler", icon: FolderKanban, available: true },
      { title: "Toplantılar", href: "/toplantilar", icon: CalendarDays, available: true },
      { title: "Notlar", href: "/notlar", icon: NotebookPen, available: true },
    ],
  },
  {
    label: "Yapay zekâ",
    items: [
      { title: "AI Asistanı", href: "/asistan", icon: Bot, available: true },
      { title: "Raporlar", href: "/raporlar", icon: BarChart3, available: true, permission: "report:own" },
    ],
  },
  {
    label: "Yönetim",
    items: [
      { title: "Şirket Yönetimi", href: "/sirket", icon: Building2, available: true, permission: "company:update" },
      { title: "Çalışanlar", href: "/sirket/calisanlar", icon: Users, available: true, permission: "member:read" },
      { title: "Ekipler", href: "/sirket/ekipler", icon: UsersRound, available: true, permission: "task:read-team" },
    ],
  },
  {
    label: "Hesap",
    items: [
      { title: "Bildirimler", href: "/bildirimler", icon: Bell, available: true },
      { title: "Ayarlar", href: "/ayarlar", icon: Settings, available: true },
    ],
  },
];

/** Üst bardaki sayfa başlığı için: en uzun eşleşen menü öğesini bulur. */
export function findNavItem(pathname: string): NavItem | undefined {
  let best: NavItem | undefined;
  for (const group of NAVIGATION) {
    for (const item of group.items) {
      if (pathname === item.href || pathname.startsWith(`${item.href}/`)) {
        if (!best || item.href.length > best.href.length) best = item;
      }
    }
  }
  return best;
}
