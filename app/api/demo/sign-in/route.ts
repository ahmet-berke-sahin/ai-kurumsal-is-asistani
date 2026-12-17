import { headers } from "next/headers";
import { z } from "zod";
import { clientIp, ok, parseBody, rateLimit, route } from "@/lib/api/handler";
import { auth } from "@/lib/auth/auth";
import { DEMO_LOGINS, DEMO_PASSWORD } from "@/lib/demo/accounts";
import { isDemoMode } from "@/lib/demo/guard";
import { Errors } from "@/lib/errors";

const bodySchema = z.object({ role: z.enum(["admin", "manager", "employee"], { error: "Geçersiz demo rolü." }) });

/**
 * POST /api/demo/sign-in { role } — "Demo olarak dene" düğmeleri.
 * Yalnızca herkese açık demoda (DEMO_MODE) vardır. Giriş sunucuda Better Auth ile yapılır
 * (oturum çerezi nextCookies eklentisiyle yazılır); tarayıcı parolayı hiç görmez.
 * IP başına dakikada 10 deneme: demo hesaplarına toplu oturum açılmasını sınırlar.
 */
export const POST = route(async (req) => {
  if (!isDemoMode()) throw Errors.notFound("Sayfa");
  rateLimit(`demo-sign-in:${clientIp(req)}`, 10);
  const { role } = await parseBody(req, bodySchema);
  await auth.api.signInEmail({ body: { email: DEMO_LOGINS[role].email, password: DEMO_PASSWORD }, headers: await headers() });
  return ok({ signedIn: true, role });
});
