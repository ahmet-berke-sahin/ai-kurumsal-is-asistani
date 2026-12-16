import { describe, expect, it } from "vitest";
import { safeRedirectPath, signUpSchema } from "@/lib/validations/auth";
import { createCompanySchema, createInvitationSchema, updateMemberSchema } from "@/lib/validations/company";
import { consume, resetRateLimits } from "@/lib/security/rate-limit";
import { slugify } from "@/lib/utils/slug";
import { aiBudgetSchema, modelPriceSchema, monthKeySchema } from "@/lib/validations/ai-admin";

describe("Kayıt formu doğrulaması", () => {
  const valid = { name: "Ayşe Yılmaz", email: "Ayse@Nova.com ", password: "guvenli123", passwordConfirm: "guvenli123" };

  it("geçerli veriyi kabul eder ve e-postayı normalize eder", () => {
    const result = signUpSchema.parse(valid);
    expect(result.email).toBe("ayse@nova.com");
  });

  it("zayıf parolaları reddeder", () => {
    expect(signUpSchema.safeParse({ ...valid, password: "kisa1", passwordConfirm: "kisa1" }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...valid, password: "sadeceharf", passwordConfirm: "sadeceharf" }).success).toBe(false);
  });

  it("eşleşmeyen parolaları reddeder", () => {
    const result = signUpSchema.safeParse({ ...valid, passwordConfirm: "baska1234" });
    expect(result.success).toBe(false);
  });
});

describe("Açık yönlendirme (open redirect) koruması", () => {
  it("yalnızca uygulama içi göreli yolları kabul eder", () => {
    expect(safeRedirectPath("/sirket/calisanlar")).toBe("/sirket/calisanlar");
    expect(safeRedirectPath("https://kotu-site.com")).toBe("/genel-bakis");
    expect(safeRedirectPath("//kotu-site.com")).toBe("/genel-bakis");
    expect(safeRedirectPath("/\\kotu-site.com")).toBe("/genel-bakis");
    expect(safeRedirectPath("/api/me")).toBe("/genel-bakis");
    expect(safeRedirectPath(null, "/baslangic")).toBe("/baslangic");
  });
});

describe("Şirket ve davet doğrulamaları", () => {
  it("şirket adını kırpar ve uzunluk sınırlarını uygular", () => {
    expect(createCompanySchema.parse({ name: "  Nova  " }).name).toBe("Nova");
    expect(createCompanySchema.safeParse({ name: "N" }).success).toBe(false);
    expect(createCompanySchema.safeParse({ name: "x".repeat(81) }).success).toBe(false);
  });

  it("davette geçersiz rol ve e-postayı reddeder, varsayılan rol EMPLOYEE olur", () => {
    expect(createInvitationSchema.parse({ email: "A@B.com" })).toEqual({ email: "a@b.com", role: "EMPLOYEE" });
    expect(createInvitationSchema.safeParse({ email: "a@b.com", role: "SUPERADMIN" }).success).toBe(false);
    expect(createInvitationSchema.safeParse({ email: "gecersiz" }).success).toBe(false);
  });

  it("üye güncellemesinde en az bir alan zorunludur", () => {
    expect(updateMemberSchema.safeParse({}).success).toBe(false);
    expect(updateMemberSchema.safeParse({ role: "MANAGER" }).success).toBe(true);
  });
});

describe("Yardımcılar", () => {
  it("Türkçe karakterleri slug'a çevirir", () => {
    expect(slugify("Nova Teknoloji A.Ş.")).toBe("nova-teknoloji-a-s");
    expect(slugify("Çağrı Öğüt İşletmeleri")).toBe("cagri-ogut-isletmeleri");
    expect(slugify("!!!")).toBe("sirket");
  });

  it("rate limiter pencere dolunca istekleri reddeder ve süre geçince açar", () => {
    resetRateLimits();
    const t0 = 1_000_000;
    expect(consume("k", 2, 1000, t0).allowed).toBe(true);
    expect(consume("k", 2, 1000, t0 + 1).allowed).toBe(true);
    const blocked = consume("k", 2, 1000, t0 + 2);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
    expect(consume("k", 2, 1000, t0 + 1001).allowed).toBe(true);
  });
});

describe("Türkçe arama varyantları", () => {
  it("küçük, büyük, cümle ve başlık biçimlerini Türkçe kurallarla üretir", async () => {
    const { caseVariants } = await import("@/lib/search");
    expect(caseVariants("istanbul ofisi")).toEqual(expect.arrayContaining(["istanbul ofisi", "İSTANBUL OFİSİ", "İstanbul ofisi", "İstanbul Ofisi"]));
    expect(caseVariants("IŞIK")).toEqual(expect.arrayContaining(["ışık", "Işık"]));
    expect(caseVariants("   ")).toEqual([]);
  });
});

describe("Aşama 5 doğrulamaları", () => {
  it("rapor türü kapsam alanlarını zorunlu kılar", async () => {
    const { reportRequestSchema, REPORT_TYPE_PERMISSION } = await import("@/lib/validations/report");
    const base = { from: "2026-12-01", to: "2026-12-07" };
    expect(reportRequestSchema.safeParse({ ...base, type: "EMPLOYEE" }).success).toBe(false);
    expect(reportRequestSchema.safeParse({ ...base, type: "EMPLOYEE", memberId: "m1" }).success).toBe(true);
    expect(reportRequestSchema.safeParse({ ...base, type: "TEAM" }).success).toBe(false);
    expect(reportRequestSchema.safeParse({ ...base, type: "TEAM", teamId: "t1" }).success).toBe(true);
    expect(reportRequestSchema.safeParse({ ...base, type: "COMPANY" }).success).toBe(true);
    expect(REPORT_TYPE_PERMISSION).toMatchObject({ WEEKLY: "report:own", EMPLOYEE: "report:team", TEAM: "report:team", COMPANY: "report:company" });
  });

  it("ekip ve şirket şemaları", async () => {
    const { createTeamSchema, updateCompanySchema, addTeamMemberSchema, logoSchema } = await import("@/lib/validations/company");
    expect(createTeamSchema.safeParse({ name: "A" }).success).toBe(false);
    expect(createTeamSchema.parse({ name: "  Ürün  ", description: "" })).toEqual({ name: "Ürün", description: null });
    expect(updateCompanySchema.safeParse({}).success).toBe(false);
    expect(updateCompanySchema.parse({ description: "" })).toEqual({ description: null });
    expect(addTeamMemberSchema.parse({ memberId: "m1" })).toEqual({ memberId: "m1", isLead: false });
    expect(logoSchema.safeParse({ dataUrl: "data:image/svg+xml;base64,AAAA" }).success).toBe(false);
    expect(logoSchema.safeParse({ dataUrl: `data:image/png;base64,${"A".repeat(140_000)}` }).success).toBe(false);
    expect(logoSchema.safeParse({ dataUrl: "data:image/png;base64,AAAA" }).success).toBe(true);
  });

  it("üye güncellemesinde unvan tek başına gönderilebilir; boş unvan kaldırma anlamına gelir", () => {
    expect(updateMemberSchema.parse({ jobTitle: "" })).toEqual({ jobTitle: null });
    expect(updateMemberSchema.safeParse({ jobTitle: "x".repeat(81) }).success).toBe(false);
  });
});

describe("AI bütçe ve fiyat şemaları (Aşama 6)", () => {
  it("bütçe: en az bir alan gerekir; sınırlar ve ondalıklar denetlenir", () => {
    expect(aiBudgetSchema.safeParse({}).success).toBe(false);
    expect(aiBudgetSchema.parse({ monthlyBudgetUsd: 12.5, alertThresholdPercent: 75 })).toEqual({ monthlyBudgetUsd: 12.5, alertThresholdPercent: 75 });
    expect(aiBudgetSchema.safeParse({ monthlyBudgetUsd: 0.5 }).success).toBe(false);
    expect(aiBudgetSchema.safeParse({ monthlyBudgetUsd: 10.123 }).success).toBe(false);
    expect(aiBudgetSchema.safeParse({ perUserDailyRequests: 1.5 }).success).toBe(false);
    expect(aiBudgetSchema.safeParse({ perUserDailyTokens: 999 }).success).toBe(false);
    expect(aiBudgetSchema.safeParse({ alertThresholdPercent: 101 }).success).toBe(false);
    expect(aiBudgetSchema.safeParse({ monthlyBudgetUsd: Number.NaN }).success).toBe(false);
  });

  it("fiyat: sağlayıcı, model adı, 0–1000 aralığı, 4 ondalık ve ISO tarih", () => {
    const valid = { provider: "gemini", model: " gemini-3.5-flash ", inputPricePer1MUsd: 0.075, outputPricePer1MUsd: 0, effectiveFrom: "2026-12-01" };
    expect(modelPriceSchema.parse(valid).model).toBe("gemini-3.5-flash");
    expect(modelPriceSchema.safeParse({ ...valid, provider: "mock" }).success).toBe(false);
    expect(modelPriceSchema.safeParse({ ...valid, model: "kötü model" }).success).toBe(false);
    expect(modelPriceSchema.safeParse({ ...valid, inputPricePer1MUsd: -1 }).success).toBe(false);
    expect(modelPriceSchema.safeParse({ ...valid, inputPricePer1MUsd: 1000.5 }).success).toBe(false);
    expect(modelPriceSchema.safeParse({ ...valid, outputPricePer1MUsd: 0.12345 }).success).toBe(false);
    expect(modelPriceSchema.safeParse({ ...valid, effectiveFrom: "01.12.2026" }).success).toBe(false);
  });

  it("ay anahtarı YYYY-MM biçiminde olmalı", () => {
    expect(monthKeySchema.safeParse("2026-12").success).toBe(true);
    expect(monthKeySchema.safeParse("2026-13").success).toBe(false);
    expect(monthKeySchema.safeParse("2026-1").success).toBe(false);
  });
});
