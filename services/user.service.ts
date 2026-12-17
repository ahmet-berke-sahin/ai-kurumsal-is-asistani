import { prisma } from "@/lib/db/prisma";
import { writeAudit } from "@/lib/audit";
import { assertNotDemoUser } from "@/lib/demo/guard";
import { Errors } from "@/lib/errors";
import type { UpdateProfileInput } from "@/lib/validations/account";
import type { RequestMeta } from "@/services/company.service";

/**
 * Hesap (profil) işlemleri. Her fonksiyon yalnızca oturumdaki kullanıcının
 * kendi kaydı üzerinde çalışır; başka bir kullanıcının kimliği dışarıdan alınmaz.
 */

export async function getProfile(userId: string) {
  return prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { id: true, name: true, email: true, image: true, jobTitle: true, createdAt: true },
  });
}

export async function updateProfile(userId: string, input: UpdateProfileInput) {
  await assertNotDemoUser(userId, "Demo hesabının adı ve unvanı değiştirilemez.");
  return prisma.user.update({
    where: { id: userId },
    data: { name: input.name, ...(input.jobTitle !== undefined && { jobTitle: input.jobTitle }) },
    select: { id: true, name: true, jobTitle: true },
  });
}

/** Avatar, doğrulanmış küçük bir data URL olarak saklanır (ayrı dosya depolaması gerektirmez). */
export async function setAvatar(userId: string, dataUrl: string | null) {
  await assertNotDemoUser(userId, "Demo hesabının profil fotoğrafı değiştirilemez.");
  await prisma.user.update({ where: { id: userId }, data: { image: dataUrl } });
}

/** Kullanıcının süresi dolmamış oturumları. Token değerleri asla döndürülmez. */
export async function listSessions(userId: string, currentSessionId: string, now = new Date()) {
  const sessions = await prisma.session.findMany({
    where: { userId, expiresAt: { gt: now } },
    orderBy: { updatedAt: "desc" },
    select: { id: true, ipAddress: true, userAgent: true, createdAt: true, updatedAt: true, expiresAt: true },
  });
  return sessions.map((s) => ({ ...s, current: s.id === currentSessionId }));
}

/** Kullanıcının kendi oturumlarından birini sonlandırır (mevcut oturum hariç). */
export async function revokeSession(userId: string, currentSessionId: string, sessionId: string, meta?: RequestMeta) {
  await assertNotDemoUser(userId, "Demo hesabında başka ziyaretçilerin oturumları kapatılamaz.");
  if (sessionId === currentSessionId) {
    throw Errors.conflict("Kullandığınız oturumu buradan sonlandıramazsınız; çıkış yapın.");
  }
  // userId koşulu sayesinde başka kullanıcıların oturumları silinemez.
  const { count } = await prisma.session.deleteMany({ where: { id: sessionId, userId } });
  if (count === 0) throw Errors.notFound("Oturum");
  await writeAudit({ actorId: userId, action: "session.revoke", entityType: "Session", entityId: sessionId, ...meta });
}

/** Mevcut oturum dışındaki tüm oturumları kapatır. */
export async function revokeOtherSessions(userId: string, currentSessionId: string, meta?: RequestMeta) {
  await assertNotDemoUser(userId, "Demo hesabında başka ziyaretçilerin oturumları kapatılamaz.");
  const { count } = await prisma.session.deleteMany({ where: { userId, id: { not: currentSessionId } } });
  if (count > 0) {
    await writeAudit({ actorId: userId, action: "session.revoke_others", entityType: "Session", metadata: { count }, ...meta });
  }
  return count;
}
