import { ok, parseBody, rateLimit, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { z } from "zod";
import { noteSchema } from "@/lib/validations/work";
import { createNote, listNotes } from "@/services/note.service";

const listQuery = z.object({
  scope: z.enum(["mine", "company"]).optional(),
  q: z.string().trim().max(100).optional(),
  projectId: z.string().max(64).optional(),
});

/** GET /api/notes?scope=mine|company&q= — kendi notlarım + şirket notları (başkalarının özel notları asla). */
export const GET = route(async (req) => {
  const ctx = await requireTenant();
  return ok(await listNotes(ctx, listQuery.parse(Object.fromEntries(req.nextUrl.searchParams))));
});

export const POST = route(async (req) => {
  const ctx = await requireTenant();
  rateLimit(`write:${ctx.userId}`, 120);
  return ok(await createNote(ctx, await parseBody(req, noteSchema)), { status: 201 });
});
