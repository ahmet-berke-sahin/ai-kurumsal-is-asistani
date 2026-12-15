import "server-only";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { can, type Permission } from "@/lib/permissions/roles";
import { getTenantContext, type TenantContext } from "@/lib/tenant/context";

/**
 * Sayfa (Server Component) seviyesinde koruma.
 * - Oturum yoksa → /giris
 * - Aktif şirket yoksa → /baslangic
 * - Yetki yoksa → /genel-bakis
 */
export async function requirePageContext(permission?: Permission): Promise<TenantContext> {
  const session = await getSession();
  if (!session) redirect("/giris");

  const ctx = await getTenantContext();
  if (!ctx) redirect("/baslangic");

  if (permission && !can(ctx.role, permission)) redirect("/genel-bakis");
  return ctx;
}

/** Yalnızca oturum gerektiren sayfalar için (şirket seçilmemiş olabilir). */
export async function requirePageSession() {
  const session = await getSession();
  if (!session) redirect("/giris");
  return session;
}
