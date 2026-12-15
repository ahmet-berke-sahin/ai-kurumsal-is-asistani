"use client";

import { usePathname } from "next/navigation";
import { findNavItem } from "@/config/navigation";

/** Üst bardaki sayfa başlığı (menü yapılandırmasından türetilir). */
export function PageTitle() {
  const pathname = usePathname();
  const item = findNavItem(pathname);
  return <h1 className="truncate text-sm font-medium">{item?.title ?? ""}</h1>;
}
