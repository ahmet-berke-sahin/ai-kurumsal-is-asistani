import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { resolveAuthSecret } from "@/lib/auth/secret";
import { prisma } from "@/lib/db/prisma";

/**
 * Kimlik doğrulama yapılandırması (Better Auth).
 *
 * Neden Better Auth?
 *  - E-posta/parola girişini hazır destekler; parolalar scrypt ile hash'lenir.
 *  - Oturumlar veritabanında tutulur (iptal edilebilir, cihaz bazlı).
 *  - Kimlik doğrulama uç noktalarında yerleşik rate limiting vardır.
 *  - Auth.js projesinin bakımı da artık aynı ekip tarafından yapılmaktadır.
 */
/**
 * Better Auth'un uygulamanın KULLANMADIĞI HTTP uçları kapatılır (yalnızca dışarıdan gelen istekler;
 * sunucu içi `auth.api.*` çağrıları etkilenmez). Profil, parola ve oturum işlemleri kendi
 * uçlarımızdan (/api/me/*) yapılır: orada doğrulama, denetim kaydı ve demo korumaları vardır.
 * Bu uçlar açık kalsaydı, örneğin /api/auth/update-user profil doğrulamasını atlayabilirdi.
 */
const UNUSED_AUTH_PATHS = [
  "/update-user",
  "/change-password",
  "/change-email",
  "/delete-user",
  "/delete-user/callback",
  "/revoke-session",
  "/revoke-sessions",
  "/revoke-other-sessions",
  "/update-session",
  "/request-password-reset",
  "/reset-password",
  "/link-social",
  "/unlink-account",
];

/** Herkese açık demoda ziyaretçiler hesap açamaz; yalnızca paylaşımlı demo hesapları kullanılır. */
const demoMode = process.env.DEMO_MODE === "true";

export const auth = betterAuth({
  appName: process.env.NEXT_PUBLIC_APP_NAME ?? "Project AI Assistant",
  secret: resolveAuthSecret(),
  baseURL: process.env.BETTER_AUTH_URL,
  database: prismaAdapter(prisma, { provider: "postgresql" }),

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    // E-posta gönderim altyapısı eklendiğinde true yapılacak.
    requireEmailVerification: false,
    disableSignUp: demoMode,
  },

  disabledPaths: UNUSED_AUTH_PATHS,

  user: {
    additionalFields: {
      jobTitle: { type: "string", required: false, input: false },
      // Paylaşımlı demo hesabı (seed). İstemciden yazılamaz; arayüz demo uyarıları için okur.
      isDemo: { type: "boolean", required: false, input: false, defaultValue: false },
    },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 gün
    updateAge: 60 * 60 * 24, // her gün yenilenir
    additionalFields: {
      // Aktif şirket yalnızca sunucu tarafından, üyelik doğrulandıktan sonra yazılır.
      activeCompanyId: { type: "string", required: false, input: false },
    },
  },

  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 60, max: 3 },
      "/change-password": { window: 60, max: 5 },
    },
  },

  advanced: {
    database: {
      // Kimlik tabloları için de çakışmasız, tahmin edilemez kimlikler.
      generateId: () => crypto.randomUUID(),
    },
  },

  // Server Action / Route Handler içinden yapılan auth çağrılarında çerezleri ayarlar.
  // Listenin son elemanı olmalıdır.
  plugins: [nextCookies()],
});

export type AuthSession = typeof auth.$Infer.Session;
