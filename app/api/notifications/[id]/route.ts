import { ok, parseBody, rateLimit, route } from "@/lib/api/handler";
import { requireViewer } from "@/lib/api/viewer";
import { setReadSchema } from "@/lib/validations/account";
import { setRead } from "@/services/notification.service";

/** PATCH /api/notifications/:id — { read: boolean } okundu / okunmadı işaretler. */
export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const { userId } = await requireViewer();
  rateLimit(`notif:${userId}`, 120);
  const { read } = await parseBody(req, setReadSchema);
  await setRead(userId, (await params).id, read);
  return ok({ read });
});
