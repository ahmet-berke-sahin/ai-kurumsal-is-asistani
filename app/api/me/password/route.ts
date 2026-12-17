import { headers } from "next/headers";
import { APIError } from "better-auth/api";
import { assertNotDemoUser } from "@/lib/demo/guard";
import { ok, parseBody, rateLimit, requestMeta, route } from "@/lib/api/handler";
import { writeAudit } from "@/lib/audit";
import { auth } from "@/lib/auth/auth";
import { requireSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/errors";
import { changePasswordSchema } from "@/lib/validations/account";

/**
 * POST /api/me/password — parola değiştirme.
 *
 * Doğrulama ve hash'leme Better Auth'a bırakılır (mevcut parola kontrolü, scrypt).
 * İstenirse diğer tüm oturumlar kapatılır; Better Auth bu durumda yeni bir oturum
 * çerezi verir, biz de aktif şirket bağlamını yeni oturuma taşırız.
 */
export const POST = route(async (req) => {
  const session = await requireSession();
  await assertNotDemoUser(session.user.id, "Demo hesabının parolası değiştirilemez.");
  rateLimit(`password:${session.user.id}`, 5);
  const input = await parseBody(req, changePasswordSchema);

  let result: { token: string | null };
  try {
    result = await auth.api.changePassword({
      headers: await headers(),
      body: {
        currentPassword: input.currentPassword,
        newPassword: input.newPassword,
        revokeOtherSessions: input.revokeOtherSessions,
      },
    });
  } catch (err) {
    if (err instanceof APIError && (err.body as { code?: string } | undefined)?.code === "INVALID_PASSWORD") {
      throw new AppError("VALIDATION_ERROR", "Mevcut parolanız hatalı.", [
        { path: "currentPassword", message: "Mevcut parolanız hatalı." },
      ]);
    }
    throw err;
  }

  if (result.token && session.session.activeCompanyId) {
    await prisma.session.updateMany({
      where: { token: result.token, userId: session.user.id },
      data: { activeCompanyId: session.session.activeCompanyId },
    });
  }

  await writeAudit({
    actorId: session.user.id,
    action: "user.password_change",
    entityType: "User",
    entityId: session.user.id,
    metadata: { revokedOtherSessions: input.revokeOtherSessions },
    ...requestMeta(req),
  });

  return ok({ changed: true, revokedOtherSessions: input.revokeOtherSessions });
});
