import { ok, parseBody, rateLimit, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { meetingUpdateSchema } from "@/lib/validations/work";
import { deleteMeeting, getMeeting, updateMeeting } from "@/services/meeting.service";

type P = { id: string };

export const GET = route<P>(async (_req, { params }) => {
  const ctx = await requireTenant();
  return ok(await getMeeting(ctx, (await params).id));
});

/** PATCH — bilgiler, katılımcılar (participantIds) ve kararlar (decisions). Yalnızca düzenleyen. */
export const PATCH = route<P>(async (req, { params }) => {
  const ctx = await requireTenant();
  rateLimit(`write:${ctx.userId}`, 120);
  await updateMeeting(ctx, (await params).id, await parseBody(req, meetingUpdateSchema));
  return ok({ updated: true });
});

export const DELETE = route<P>(async (_req, { params }) => {
  const ctx = await requireTenant();
  await deleteMeeting(ctx, (await params).id);
  return ok({ deleted: true });
});
