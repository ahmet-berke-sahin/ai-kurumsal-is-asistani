import { ProviderError } from "./types";

export type RetryOptions = {
  attempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  /** Testlerde beklemeyi atlamak için değiştirilebilir. */
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
};

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Geçici hatalarda (429, 5xx, zaman aşımı) exponential backoff + "full jitter" ile yeniden dener.
 * Kota/ödeme, kimlik doğrulama ve hatalı istek hataları hemen fırlatılır (sonsuz tekrar yok).
 * Sağlayıcı Retry-After bildirirse (en fazla 10 sn) ona uyulur.
 */
export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOptions = {}): Promise<{ value: T; attempts: number }> {
  const { attempts = 3, baseDelayMs = 500, maxDelayMs = 8_000, sleep = defaultSleep, random = Math.random } = opts;
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return { value: await fn(), attempts: attempt };
    } catch (err) {
      lastError = err;
      const retryable = err instanceof ProviderError && err.retryable;
      if (!retryable || attempt === attempts) throw err;
      const backoff = random() * Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
      const hinted = (err as ProviderError).retryAfterMs;
      await sleep(hinted !== undefined ? Math.min(hinted, 10_000) : backoff);
    }
  }
  throw lastError;
}
