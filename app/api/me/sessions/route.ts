import { ok, requestMeta, route } from "@/lib/api/handler";
import { requireSession } from "@/lib/auth/session";
import { listSessions, revokeOtherSessions } from "@/services/user.service";

/** GET /api/me/sessions — kullanıcının açık oturumları (token içermez). */
export const GET = route(async () => {
  const session = await requireSession();
  return ok(await listSessions(session.user.id, session.session.id));
});

/** DELETE /api/me/sessions — mevcut oturum dışındaki tüm oturumları kapatır. */
export const DELETE = route(async (req) => {
  const session = await requireSession();
  return ok({ revoked: await revokeOtherSessions(session.user.id, session.session.id, requestMeta(req)) });
});
