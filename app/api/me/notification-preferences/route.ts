import { ok, parseBody, route } from "@/lib/api/handler";
import { requireSession } from "@/lib/auth/session";
import { notificationPreferencesSchema } from "@/lib/validations/account";
import { getPreferences, updatePreferences } from "@/services/notification.service";

/** GET /api/me/notification-preferences */
export const GET = route(async () => {
  const session = await requireSession();
  return ok(await getPreferences(session.user.id));
});

/** PUT /api/me/notification-preferences — yalnızca gönderilen alanlar güncellenir. */
export const PUT = route(async (req) => {
  const session = await requireSession();
  const input = await parseBody(req, notificationPreferencesSchema);
  return ok(await updatePreferences(session.user.id, input));
});
