import { ok, parseBody, rateLimit, route } from "@/lib/api/handler";
import { requireSession } from "@/lib/auth/session";
import { avatarSchema } from "@/lib/validations/account";
import { setAvatar } from "@/services/user.service";

/** PUT /api/me/avatar — { dataUrl } profil fotoğrafını ayarlar (PNG/JPEG/WebP, ≤200 KB). */
export const PUT = route(async (req) => {
  const session = await requireSession();
  rateLimit(`avatar:${session.user.id}`, 10);
  const { dataUrl } = await parseBody(req, avatarSchema);
  await setAvatar(session.user.id, dataUrl);
  return ok({ image: dataUrl });
});

/** DELETE /api/me/avatar — profil fotoğrafını kaldırır. */
export const DELETE = route(async () => {
  const session = await requireSession();
  await setAvatar(session.user.id, null);
  return ok({ image: null });
});
