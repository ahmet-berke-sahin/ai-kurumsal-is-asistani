/**
 * Uygulama genelinde kullanılan hata sınıfları.
 * API katmanı bu hataları uygun HTTP durum kodlarına çevirir (bkz. lib/api/handler.ts).
 */
export type AppErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION_ERROR"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "NO_ACTIVE_COMPANY"
  | "AI_NOT_CONFIGURED"
  | "AI_DISABLED"
  | "AI_LIMIT_EXCEEDED"
  | "AI_UNAVAILABLE"
  | "AI_INVALID_OUTPUT"
  | "NOT_CONFIGURED"
  | "DEMO_RESTRICTED"
  | "INTERNAL_ERROR";

const STATUS: Record<AppErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION_ERROR: 422,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  NO_ACTIVE_COMPANY: 409,
  AI_NOT_CONFIGURED: 503,
  AI_DISABLED: 403,
  AI_LIMIT_EXCEEDED: 429,
  AI_UNAVAILABLE: 503,
  AI_INVALID_OUTPUT: 502,
  NOT_CONFIGURED: 503,
  DEMO_RESTRICTED: 403,
  INTERNAL_ERROR: 500,
};

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly status: number;
  readonly details?: unknown;

  constructor(code: AppErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = STATUS[code];
    this.details = details;
  }
}

export const Errors = {
  unauthenticated: () => new AppError("UNAUTHENTICATED", "Bu işlem için giriş yapmalısınız."),
  forbidden: (msg = "Bu işlem için yetkiniz yok.") => new AppError("FORBIDDEN", msg),
  notFound: (what = "Kayıt") => new AppError("NOT_FOUND", `${what} bulunamadı.`),
  conflict: (msg: string) => new AppError("CONFLICT", msg),
  validation: (msg: string, details?: unknown) => new AppError("VALIDATION_ERROR", msg, details),
  noActiveCompany: () =>
    new AppError("NO_ACTIVE_COMPANY", "Aktif bir şirket seçilmedi. Lütfen bir şirket oluşturun veya katılın."),
  rateLimited: (retryAfter: number) =>
    new AppError("RATE_LIMITED", "Çok fazla istek gönderdiniz. Lütfen biraz sonra tekrar deneyin.", { retryAfter }),
};
