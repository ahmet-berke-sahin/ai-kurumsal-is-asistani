import { ok, route } from "@/lib/api/handler";
import { requireSession } from "@/lib/auth/session";
import { listMyInvitations } from "@/services/company.service";

/** GET /api/invitations — oturumdaki kullanıcının e-postasına gelen bekleyen davetler. */
export const GET = route(async () => {
  const session = await requireSession();
  return ok(await listMyInvitations(session.user));
});
