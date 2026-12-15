import "server-only";
import { unstable_rethrow } from "next/navigation";
import { connection, NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import { AppError, Errors } from "@/lib/errors";
import { consume } from "@/lib/security/rate-limit";
import type { RequestMeta } from "@/services/company.service";

/**
 * REST API yardımcıları.
 *
 * Tüm yanıtlar tutarlı biçimdedir:
 *   başarılı → { data: ... }
 *   hatalı   → { error: { code, message, details? } }
 * Bu biçim ileride mobil uygulamaların da aynı API'yi kullanmasını kolaylaştırır.
 */

type RouteContext<P> = { params: Promise<P> };
type Handler<P> = (req: NextRequest, ctx: RouteContext<P>) => Promise<Response>;

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ data }, init);
}

export function errorResponse(error: unknown): Response {
  if (error instanceof AppError) {
    const headers: Record<string, string> = {};
    const retryAfter = (error.details as { retryAfter?: number } | undefined)?.retryAfter;
    if (error.code === "RATE_LIMITED" && retryAfter) headers["Retry-After"] = String(retryAfter);
    return NextResponse.json(
      { error: { code: error.code, message: error.message, details: error.details } },
      { status: error.status, headers },
    );
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: error.issues[0]?.message ?? "Geçersiz veri.",
          details: error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
        },
      },
      { status: 422 },
    );
  }
  // Beklenmeyen hata: ayrıntıyı istemciye sızdırma, yalnızca hata türünü logla.
  console.error("[api] beklenmeyen hata:", error instanceof Error ? `${error.name}: ${error.message}` : "bilinmiyor");
  return NextResponse.json(
    { error: { code: "INTERNAL_ERROR", message: "Beklenmeyen bir hata oluştu." } },
    { status: 500 },
  );
}

/**
 * Route handler'ı sarar: hataları yakalar ve tutarlı JSON'a çevirir.
 *
 * `connection()` ile handler'ın her zaman gerçek bir istekte çalışmasını
 * sağlarız; kullanıcıya özel API yanıtları build sırasında önceden üretilmez.
 */
export function route<P = Record<string, never>>(handler: Handler<P>): Handler<P> {
  return async (req, ctx) => {
    await connection();
    try {
      return await handler(req, ctx);
    } catch (error) {
      // Next.js'in kendi iç akış hatalarını (redirect, notFound vb.) yutma.
      unstable_rethrow(error);
      return errorResponse(error);
    }
  };
}

/** İstek gövdesini JSON olarak okuyup Zod şemasıyla doğrular. */
export async function parseBody<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new AppError("VALIDATION_ERROR", "İstek gövdesi geçerli bir JSON değil.");
  }
  return schema.parse(body);
}

export function requestMeta(req: NextRequest): RequestMeta {
  return {
    ipAddress: clientIp(req),
    userAgent: req.headers.get("user-agent"),
  };
}

export function clientIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
}

/** Kullanıcı (veya IP) bazında rate limit uygular; aşılırsa 429 fırlatır. */
export function rateLimit(key: string, limit = 60, windowMs = 60_000) {
  const result = consume(key, limit, windowMs);
  if (!result.allowed) throw Errors.rateLimited(result.retryAfterSec);
}
