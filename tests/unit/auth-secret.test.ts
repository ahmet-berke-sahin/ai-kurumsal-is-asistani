import { describe, expect, it } from "vitest";
import { AUTH_SECRET_PLACEHOLDER, resolveAuthSecret } from "@/lib/auth/secret";

const good = "x".repeat(32);

describe("BETTER_AUTH_SECRET doğrulaması", () => {
  it("production'da eksik, kısa veya örnek değerli anahtarla açılmaz", () => {
    for (const secret of [undefined, "", "kisa-anahtar", AUTH_SECRET_PLACEHOLDER]) {
      expect(() => resolveAuthSecret({ NODE_ENV: "production", BETTER_AUTH_SECRET: secret })).toThrow(/BETTER_AUTH_SECRET/);
    }
    expect(resolveAuthSecret({ NODE_ENV: "production", BETTER_AUTH_SECRET: good })).toBe(good);
  });

  it("derleme aşamasında ve geliştirmede engellemez", () => {
    expect(resolveAuthSecret({ NODE_ENV: "production", NEXT_PHASE: "phase-production-build" })).toBeUndefined();
    expect(resolveAuthSecret({ NODE_ENV: "development", BETTER_AUTH_SECRET: AUTH_SECRET_PLACEHOLDER })).toBe(AUTH_SECRET_PLACEHOLDER);
  });
});
