import { describe, expect, it } from "vitest";
import { safeRedirectPath, signUpSchema } from "@/lib/validations/auth";
import { createCompanySchema, createInvitationSchema, updateMemberSchema } from "@/lib/validations/company";
import { consume, resetRateLimits } from "@/lib/security/rate-limit";
import { slugify } from "@/lib/utils/slug";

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
