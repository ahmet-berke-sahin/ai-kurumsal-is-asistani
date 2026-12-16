import { rateLimit, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { reportPdf } from "@/services/report.service";

/** GET /api/reports/:id/pdf — raporu PDF olarak indirir (yalnızca raporun sahibi). */
export const GET = route<{ id: string }>(async (_req, { params }) => {
  const ctx = await requireTenant("report:own");
  rateLimit(`report-pdf:${ctx.userId}`, 30);
  const { pdf, filename, title } = await reportPdf(ctx, (await params).id);
  const utf8Name = encodeURIComponent(`${title.replace(/[\\/:*?"<>|]/g, " ").slice(0, 120)}.pdf`);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(pdf.length),
      "Content-Disposition": `attachment; filename="${filename}"; filename*=UTF-8''${utf8Name}`,
      "Cache-Control": "private, no-store",
    },
  });
});
