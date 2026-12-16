import { ok, rateLimit, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { summarizeMeeting } from "@/services/ai/meeting-summarizer";

/** POST /api/meetings/:id/summary — AI özeti + karar/görev önerileri (öneriler kaydedilmez). */
export const POST = route<{ id: string }>(async (_req, { params }) => {
  const ctx = await requireTenant("ai:use");
  rateLimit(`ai:${ctx.userId}`, 20);
  return ok(await summarizeMeeting(ctx, (await params).id));
});
