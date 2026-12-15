import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";

/**
 * Zaten geçerli oturumu olan kullanıcıyı giriş/kayıt ekranından uygulamaya yönlendirir.
 * Oturum veritabanından doğrulandığı için süresi dolmuş çerezlerde yönlendirme döngüsü oluşmaz.
 */
export async function RedirectIfAuthenticated() {
  const session = await getSession();
  if (session) redirect("/genel-bakis");
  return null;
}
