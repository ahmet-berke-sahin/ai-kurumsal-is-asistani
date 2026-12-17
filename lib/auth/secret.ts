/**
 * Oturum çerezlerini imzalayan BETTER_AUTH_SECRET değerini doğrular.
 * Production'da eksik, kısa (32 karakterden az) veya .env.example'daki yer tutucu bırakılmışsa
 * uygulama açılmaz: herkesin bildiği bir anahtarla imzalanan oturumlar taklit edilebilir.
 * Derleme aşamasında (next build) ve geliştirme/test ortamında yalnızca değer döndürülür.
 */
export const AUTH_SECRET_PLACEHOLDER = "degistirin-en-az-32-karakter-rastgele-deger";

export function resolveAuthSecret(env: Record<string, string | undefined> = process.env): string | undefined {
  const secret = env.BETTER_AUTH_SECRET;
  const enforce = env.NODE_ENV === "production" && env.NEXT_PHASE !== "phase-production-build";
  if (enforce && (!secret || secret.length < 32 || secret === AUTH_SECRET_PLACEHOLDER)) {
    throw new Error(
      "BETTER_AUTH_SECRET eksik, 32 karakterden kısa veya örnek değerde bırakılmış. " +
        "Rastgele bir değer üretin: node -e \"console.log(require('crypto').randomBytes(32).toString('base64'))\"",
    );
  }
  return secret;
}
