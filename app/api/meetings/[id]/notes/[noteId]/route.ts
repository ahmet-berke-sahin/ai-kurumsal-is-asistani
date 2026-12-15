import { ok, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { deleteMeetingNote } from "@/services/meeting.service";

export const DELETE = route<{ id: string; noteId: string }>(async (_req, { params }) => {
  const ctx = await requireTenant();
  const { id, noteId } = await params;
  await deleteMeetingNote(ctx, id, noteId);
  return ok({ deleted: true });
});
