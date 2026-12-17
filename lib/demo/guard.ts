import "server-only";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/errors";

/**
 * Herkese açık demo (DEMO_MODE="true") korumaları.
 *
 * Tüm ziyaretçiler aynı demo hesaplarını paylaşır. Bir ziyaretçinin diğerlerini kilitleyecek
 * (parola, oturumlar, roller) veya gece sıfırlamasından sonra da kalacak/başkalarına görünecek
 * (profil fotoğrafı, şirket logosu, yeni şirket) değişiklikleri yapması engellenir.
 * Görev, iş kaydı, proje, toplantı, not ve rapor gibi işlemler serbesttir: her gece sıfırlanır.
 * DEMO_MODE kapalıyken (yerel geliştirme) hiçbir şey engellenmez.
 */
export function isDemoMode() {
  return process.env.DEMO_MODE === "true";
}

export function demoRestricted(message: string) {
  return new AppError("DEMO_RESTRICTED", `${message} Demo ortamında bu işlem kapalıdır; veriler her gece sıfırlanır.`);
}

/** Hesap düzeyindeki işlemler (parola, profil, oturumlar, şirket oluşturma). */
export async function assertNotDemoUser(userId: string, message: string) {
  if (!isDemoMode()) return;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { isDemo: true } });
  if (user?.isDemo) throw demoRestricted(message);
}

/** Şirket düzeyindeki işlemler (şirket bilgisi, logo, roller, AI bütçesi ve fiyatları). */
export async function assertNotDemoCompany(companyId: string, message: string) {
  if (!isDemoMode()) return;
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { isDemo: true } });
  if (company?.isDemo) throw demoRestricted(message);
}

/** Arayüz için: bu kullanıcının hesap ayarları demo nedeniyle salt okunur mu? */
export async function isDemoLockedUser(userId: string) {
  if (!isDemoMode()) return false;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { isDemo: true } });
  return Boolean(user?.isDemo);
}

/** Arayüz için: bu şirketin yönetim ayarları demo nedeniyle salt okunur mu? */
export async function isDemoLockedCompany(companyId: string) {
  if (!isDemoMode()) return false;
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { isDemo: true } });
  return Boolean(company?.isDemo);
}
