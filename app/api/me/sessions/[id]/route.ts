import { ok, requestMeta, route } from "@/lib/api/handler";
import { requireSession } from "@/lib/auth/session";
import { revokeSession } from "@/services/user.service";

/** DELETE /api/me/sessions/:id — kullanıcının kendi oturumlarından birini kapatır. */
export const DELETE = route<{ id: string }>(async (req, { params }) => {
  const session = await requireSession();
  await revokeSession(session.user.id, session.session.id, (await params).id, requestMeta(req));
  return ok({ revoked: true });
});
