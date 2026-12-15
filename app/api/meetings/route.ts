import { ok, parseBody, rateLimit, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { z } from "zod";
import { meetingSchema } from "@/lib/validations/work";
import { createMeeting, listMeetings } from "@/services/meeting.service";

const listQuery = z.object({ when: z.enum(["upcoming", "past"]).default("upcoming"), projectId: z.string().max(64).optional() });

/** GET /api/meetings?when=upcoming|past&projectId= */
export const GET = route(async (req) => {
  const ctx = await requireTenant();
  return ok(await listMeetings(ctx, listQuery.parse(Object.fromEntries(req.nextUrl.searchParams))));
});

export const POST = route(async (req) => {
  const ctx = await requireTenant();
  rateLimit(`write:${ctx.userId}`, 120);
  return ok(await createMeeting(ctx, await parseBody(req, meetingSchema)), { status: 201 });
});
