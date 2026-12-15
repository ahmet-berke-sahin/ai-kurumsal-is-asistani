import { prisma } from "@/lib/db/prisma";
import type { Role } from "@/lib/permissions/roles";

export type TenantMembership = {
  companyId: string;
  companyName: string;
  memberId: string;
  role: Role;
};

/**
 * Kullanıcının aktif şirket bağlamını çözer.
 *
 * GÜVENLİK: `requestedCompanyId` (oturumda saklanan değer) tek başına
 * güvenilir kabul edilmez. Her çağrıda veritabanından şunlar doğrulanır:
 *   - kullanıcı bu şirketin üyesi mi,
 *   - üyelik ACTIVE mi,
 *   - şirket silinmemiş mi.
 * Doğrulama başarısızsa kullanıcının ilk aktif üyeliğine düşülür.
 */
export async function resolveMembership(
  userId: string,
  requestedCompanyId: string | null | undefined,
): Promise<TenantMembership | null> {
  const baseWhere = {
    userId,
    status: "ACTIVE" as const,
    company: { deletedAt: null },
  };

  const select = {
    id: true,
    role: true,
    companyId: true,
    company: { select: { name: true } },
  } as const;

  let membership = requestedCompanyId
    ? await prisma.companyMember.findFirst({
        where: { ...baseWhere, companyId: requestedCompanyId },
        select,
      })
    : null;

  membership ??= await prisma.companyMember.findFirst({
    where: baseWhere,
    orderBy: { joinedAt: "asc" },
    select,
  });

  if (!membership) return null;

  return {
    companyId: membership.companyId,
    companyName: membership.company.name,
    memberId: membership.id,
    role: membership.role,
  };
}
