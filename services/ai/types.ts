import type { AIOperation } from "@/lib/generated/prisma/client";

export type ChatMessage = { role: "user" | "assistant"; content: string };

export type GenerateRequest = {
  operation: AIOperation;
  system: string;
  messages: ChatMessage[];
  /** true ise sağlayıcıdan JSON çıktı istenir. */
  json: boolean;
  maxTokens: number;
  temperature?: number;
};

/** Sağlayıcının döndürdüğü GERÇEK kullanım metrikleri. */
export type Usage = { promptTokens: number; completionTokens: number; totalTokens: number };

export type GenerateResult = { text: string; usage: Usage };

/**
 * Tüm AI sağlayıcılarının uyguladığı ortak arayüz.
 * Yeni bir sağlayıcı eklemek için bu arayüzü uygulayan bir sınıf yazmak yeterlidir.
 */
export interface AIProvider {
  readonly name: string;
  readonly model: string;
  /** Yalnızca geliştirme/test için olan demo sağlayıcıda true. */
  readonly demo?: boolean;
  generate(req: GenerateRequest): Promise<GenerateResult>;
}

export type ProviderErrorKind =
  | "rate_limit" // 429 — kısa süre sonra tekrar denenebilir
  | "unavailable" // 5xx / ağ hatası — geçici
  | "timeout"
  | "quota" // ödeme / kota — TEKRAR DENENMEZ
  | "auth" // geçersiz anahtar — tekrar denenmez
  | "bad_request";

/** Sağlayıcı hatası. Ayrıntılı sağlayıcı mesajı loglara/istemciye yazılmaz, yalnızca türü kullanılır. */
export class ProviderError extends Error {
  constructor(
    readonly kind: ProviderErrorKind,
    readonly status?: number,
    /** Sağlayıcının önerdiği bekleme süresi (ms), varsa. */
    readonly retryAfterMs?: number,
  ) {
    super(`AI sağlayıcı hatası: ${kind}${status ? ` (${status})` : ""}`);
    this.name = "ProviderError";
  }

  get retryable() {
    return this.kind === "rate_limit" || this.kind === "unavailable" || this.kind === "timeout";
  }
}

/** Retry-After başlığını (saniye veya HTTP tarihi) milisaniyeye çevirir. */
export function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const sec = Number(value);
  if (Number.isFinite(sec)) return Math.max(0, sec * 1000);
  const at = Date.parse(value);
  return Number.isNaN(at) ? undefined : Math.max(0, at - Date.now());
}

/** HTTP durumunu ortak hata türüne çevirir. */
export function errorFromStatus(status: number, retryAfterMs?: number, quota = false): ProviderError {
  if (quota) return new ProviderError("quota", status);
  if (status === 429) return new ProviderError("rate_limit", status, retryAfterMs);
  if (status === 401 || status === 403) return new ProviderError("auth", status);
  if (status === 402) return new ProviderError("quota", status);
  if (status >= 500) return new ProviderError("unavailable", status, retryAfterMs);
  return new ProviderError("bad_request", status);
}

export const REQUEST_TIMEOUT_MS = 45_000;

/** fetch hatalarını (zaman aşımı / ağ) ortak türe çevirir. */
export function networkError(err: unknown): ProviderError {
  if (err instanceof ProviderError) return err;
  if (err instanceof DOMException && (err.name === "TimeoutError" || err.name === "AbortError")) return new ProviderError("timeout");
  return new ProviderError("unavailable");
}
