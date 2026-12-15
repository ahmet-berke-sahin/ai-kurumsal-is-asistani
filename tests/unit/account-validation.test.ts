import { describe, expect, it } from "vitest";
import { avatarSchema, changePasswordSchema, notificationPreferencesSchema, updateProfileSchema } from "@/lib/validations/account";

const png = (bytes: number) => `data:image/png;base64,${"A".repeat(Math.ceil((bytes * 4) / 3))}`;

describe("Hesap doğrulamaları", () => {
  it("avatar: yalnızca PNG/JPEG/WebP ve en fazla 200 KB", () => {
    expect(avatarSchema.safeParse({ dataUrl: png(10_000) }).success).toBe(true);
    expect(avatarSchema.safeParse({ dataUrl: png(250_000) }).success).toBe(false);
    expect(avatarSchema.safeParse({ dataUrl: "data:image/svg+xml;base64,PHN2Zz4=" }).success).toBe(false);
    expect(avatarSchema.safeParse({ dataUrl: "https://example.com/a.png" }).success).toBe(false);
    expect(avatarSchema.safeParse({ dataUrl: "data:image/png;base64,<script>" }).success).toBe(false);
  });

  it("parola değişikliği: eşleşme, güç ve eski paroladan farklılık", () => {
    const base = { currentPassword: "Eski1234", newPassword: "Yeni1234", newPasswordConfirm: "Yeni1234" };
    expect(changePasswordSchema.safeParse(base).success).toBe(true);
    expect(changePasswordSchema.parse(base).revokeOtherSessions).toBe(true);
    expect(changePasswordSchema.safeParse({ ...base, newPasswordConfirm: "Baska1234" }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ ...base, newPassword: "kisa1", newPasswordConfirm: "kisa1" }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ ...base, newPassword: "Eski1234", newPasswordConfirm: "Eski1234" }).success).toBe(false);
  });

  it("profil: boş unvan null olur, ad zorunludur", () => {
    expect(updateProfileSchema.parse({ name: "  Ayşe Yılmaz ", jobTitle: "  " })).toEqual({ name: "Ayşe Yılmaz", jobTitle: null });
    expect(updateProfileSchema.safeParse({ name: "A" }).success).toBe(false);
  });

  it("bildirim tercihleri: bilinmeyen alan reddedilir", () => {
    expect(notificationPreferencesSchema.safeParse({ taskOverdue: false }).success).toBe(true);
    expect(notificationPreferencesSchema.safeParse({ isAdmin: true }).success).toBe(false);
  });
});
