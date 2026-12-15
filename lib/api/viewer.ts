import "server-only";
import { requireSession } from "@/lib/auth/session";
import { getTenantContext } from "@/lib/tenant/context";

/**
 * Hesap düzeyindeki API'ler (profil, bildirimler) için: oturum zorunlu,
 * aktif şirket isteğe bağlı (kullanıcının henüz şirketi olmayabilir).
 */
export async function requireViewer() {
  const session = await requireSession();
  const ctx = await getTenantContext();
  return { session, userId: session.user.id, companyId: ctx?.companyId ?? null };
}
