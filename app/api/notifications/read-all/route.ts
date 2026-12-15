import { ok, route } from "@/lib/api/handler";
import { requireViewer } from "@/lib/api/viewer";
import { markAllRead } from "@/services/notification.service";

/** POST /api/notifications/read-all — görünür tüm bildirimleri okundu yapar. */
export const POST = route(async () => {
  const { userId, companyId } = await requireViewer();
  return ok({ updated: await markAllRead(userId, companyId) });
});
