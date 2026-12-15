import { ok, parseBody, rateLimit, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { noteUpdateSchema } from "@/lib/validations/work";
import { deleteNote, updateNote } from "@/services/note.service";

type P = { id: string };

export const PATCH = route<P>(async (req, { params }) => {
  const ctx = await requireTenant();
  rateLimit(`write:${ctx.userId}`, 120);
  return ok(await updateNote(ctx, (await params).id, await parseBody(req, noteUpdateSchema)));
});

export const DELETE = route<P>(async (_req, { params }) => {
  const ctx = await requireTenant();
  await deleteNote(ctx, (await params).id);
  return ok({ deleted: true });
});
