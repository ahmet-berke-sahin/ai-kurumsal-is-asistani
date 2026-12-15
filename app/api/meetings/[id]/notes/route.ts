import { ok, parseBody, rateLimit, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { meetingNoteSchema } from "@/lib/validations/work";
import { addMeetingNote } from "@/services/meeting.service";

export const POST = route<{ id: string }>(async (req, { params }) => {
  const ctx = await requireTenant();
  rateLimit(`write:${ctx.userId}`, 120);
  const { content } = await parseBody(req, meetingNoteSchema);
  return ok(await addMeetingNote(ctx, (await params).id, content), { status: 201 });
});
