/**
 * Basit kayan pencere (sliding window) rate limiter.
 *
 * Uygulama API'lerini kötüye kullanıma karşı korur. Kimlik doğrulama uç
 * noktalarının rate limit'i Better Auth tarafından veritabanında tutulur.
 *
 * NOT: Bu sayaç süreç belleğindedir. Birden fazla sunucu örneğiyle çalışan
 * production kurulumunda Redis gibi paylaşılan bir depoya taşınmalıdır;
 * arayüz (`consume`) bunun için tasarlandı.
 */
type Bucket = { hits: number[] };

const buckets = new Map<string, Bucket>();
let lastSweep = Date.now();

export type RateLimitResult = { allowed: boolean; remaining: number; retryAfterSec: number };

export function consume(key: string, limit: number, windowMs: number, now = Date.now()): RateLimitResult {
  sweep(now, windowMs);

  const bucket = buckets.get(key) ?? { hits: [] };
  bucket.hits = bucket.hits.filter((t) => now - t < windowMs);

  if (bucket.hits.length >= limit) {
    const retryAfterSec = Math.ceil((windowMs - (now - bucket.hits[0])) / 1000);
    buckets.set(key, bucket);
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  bucket.hits.push(now);
  buckets.set(key, bucket);
  return { allowed: true, remaining: limit - bucket.hits.length, retryAfterSec: 0 };
}

/** Bellek sızıntısını önlemek için eski kovaları periyodik temizler. */
function sweep(now: number, windowMs: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, bucket] of buckets) {
    if (bucket.hits.every((t) => now - t >= windowMs)) buckets.delete(key);
  }
}

/** Testler için. */
export function resetRateLimits() {
  buckets.clear();
}
