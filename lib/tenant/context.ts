import "server-only";
import { cache } from "react";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { Errors } from "@/lib/errors";
import { can, type Permission, type Role } from "@/lib/permissions/roles";
import { resolveMembership } from "@/lib/tenant/resolve";

/**
 * Bir isteğin "kim, hangi şirkette, hangi rolle" bilgisini taşıyan bağlam.
 * Tüm tenant verisi işlemleri bu bağlamı parametre olarak alır;
 * companyId hiçbir zaman istemciden gelen değerden okunmaz.
 */
export type TenantContext = {
  userId: string;
  sessionId: string;
  user: { id: string; name: string; email: string; image: string | null };
  companyId: string;
  companyName: string;
  memberId: string;
  role: Role;
};

export const getTenantContext = cache(async (): Promise<TenantContext | null> => {
  const session = await getSession();
  if (!session) return null;

  const requested = (session.session as { activeCompanyId?: string | null }).activeCompanyId;
  const membership = await resolveMembership(session.user.id, requested);
  if (!membership) return null;

  // Oturumdaki aktif şirket geçersizse (ör. üyelik kaldırıldı) düzeltilmiş değeri yaz.
  if (membership.companyId !== requested) {
    await prisma.session.update({
      where: { id: session.session.id },
      data: { activeCompanyId: membership.companyId },
    });
  }

  return {
    userId: session.user.id,
    sessionId: session.session.id,
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      image: session.user.image ?? null,
    },
    ...membership,
  };
});

/**
 * API'lerde kullanılır: oturum + aktif şirket zorunlu, isteğe bağlı yetki kontrolü.
 */
export async function requireTenant(permission?: Permission): Promise<TenantContext> {
  const session = await getSession();
  if (!session) throw Errors.unauthenticated();

  const ctx = await getTenantContext();
  if (!ctx) throw Errors.noActiveCompany();

  if (permission && !can(ctx.role, permission)) throw Errors.forbidden();
  return ctx;
}
