import { ok, route } from "@/lib/api/handler";
import { requireViewer } from "@/lib/api/viewer";
import { listNotificationsQuery } from "@/lib/validations/account";
import { countUnread, listNotifications } from "@/services/notification.service";

/** GET /api/notifications?filter=all|unread&cursor=&limit= — sayfalı bildirim listesi. */
export const GET = route(async (req) => {
  const { userId, companyId } = await requireViewer();
  const query = listNotificationsQuery.parse(Object.fromEntries(req.nextUrl.searchParams));
  const [page, unread] = await Promise.all([
    listNotifications(userId, companyId, {
      unreadOnly: query.filter === "unread",
      cursor: query.cursor,
      limit: query.limit,
    }),
    countUnread(userId, companyId),
  ]);
  return ok({ ...page, unread });
});
