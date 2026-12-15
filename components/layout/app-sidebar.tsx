"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CompanySwitcher, type CompanyOption } from "@/components/company/company-switcher";
import { UserMenu, type MenuUser } from "@/components/layout/user-menu";
import { Badge } from "@/components/ui/badge";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { findNavItem, NAVIGATION, type NavItem } from "@/config/navigation";
import { can, type Role } from "@/lib/permissions/roles";

type Props = {
  role: Role;
  user: MenuUser;
  companies: CompanyOption[];
  activeCompanyId: string;
  unreadNotifications: number;
};

/**
 * Sol navigasyon menüsü.
 * - Masaüstünde daraltılabilir (yalnızca ikonlar), mobilde çekmece (sheet) olarak açılır.
 * - Yetki gerektiren öğeler kullanıcının rolüne göre gizlenir (asıl kontrol backend'dedir).
 * - Henüz geliştirilmemiş modüller tıklanamaz ve "Yakında" etiketi taşır.
 */
export function AppSidebar({ role, user, companies, activeCompanyId, unreadNotifications }: Props) {
  const pathname = usePathname();
  const activeItem = findNavItem(pathname);

  const groups = NAVIGATION.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.permission || can(role, item.permission)),
  })).filter((group) => group.items.length > 0);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <CompanySwitcher companies={companies} activeId={activeCompanyId} />
      </SidebarHeader>

      <SidebarContent>
        {groups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel className="text-sidebar-foreground/50">{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <NavMenuItem
                    key={item.href}
                    item={item}
                    active={activeItem?.href === item.href}
                    badge={item.href === "/bildirimler" ? unreadNotifications : 0}
                  />
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        <UserMenu user={user} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

function NavMenuItem({ item, active, badge }: { item: NavItem; active: boolean; badge: number }) {
  const { setOpenMobile } = useSidebar();
  const Icon = item.icon;

  if (!item.available) {
    return (
      <SidebarMenuItem>
        <SidebarMenuButton
          aria-disabled
          tooltip={`${item.title} · Aşama ${item.stage}'te gelecek`}
          className="cursor-not-allowed opacity-45 hover:bg-transparent hover:text-sidebar-foreground active:bg-transparent"
          onClick={(e) => e.preventDefault()}
        >
          <Icon />
          <span>{item.title}</span>
          <Badge
            variant="outline"
            className="ml-auto border-sidebar-border px-1.5 py-0 text-[10px] font-normal text-sidebar-foreground group-data-[collapsible=icon]:hidden"
          >
            Yakında
          </Badge>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  }

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        asChild
        isActive={active}
        tooltip={item.title}
        className="data-[active=true]:bg-sidebar-primary data-[active=true]:text-sidebar-primary-foreground"
      >
        <Link href={item.href} onClick={() => setOpenMobile(false)}>
          <Icon />
          <span>{item.title}</span>
        </Link>
      </SidebarMenuButton>
      {badge > 0 && (
        <SidebarMenuBadge className="rounded-full bg-sidebar-primary px-1.5 text-[10px] text-sidebar-primary-foreground peer-data-[active=true]/menu-button:bg-white peer-data-[active=true]/menu-button:text-sidebar-primary">
          {badge > 99 ? "99+" : badge}
        </SidebarMenuBadge>
      )}
    </SidebarMenuItem>
  );
}
