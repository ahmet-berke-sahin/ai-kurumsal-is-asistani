import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

/**
 * İçerik güvenliği politikası (CSP). Nonce kullanılmaz: nonce her isteği dinamik yapar ve
 * Cache Components ile önceden üretilen statik kabuğu kaybettirir (Next.js CSP rehberindeki "Without Nonces" yaklaşımı).
 * Yine de dış kaynaklı betik/stil/çerçeve, <base> ve form hedefi değiştirme ve eklenti nesneleri engellenir.
 * Görseller yalnızca data URL (profil fotoğrafı, şirket logosu) ve blob (PDF indirme); AI istekleri sunucudan gider.
 * upgrade-insecure-requests eklenmedi: HTTPS zorunluluğunu production'da HSTS sağlar, yerelde http://localhost bozulmaz.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

/** Tüm yanıtlara eklenen güvenlik başlıkları. */
const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]
    : []),
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // pdfkit yazı tipi ve AFM dosyalarını diskten okur: paketlenmeden Node'un require'ı ile yüklenir.
  serverExternalPackages: ["pdfkit"],
  // PDF'e gömülen Türkçe destekli yazı tipleri production çıktısına dahil edilir.
  outputFileTracingIncludes: { "/api/reports/\\[id\\]/pdf": ["./assets/fonts/**/*"] },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
