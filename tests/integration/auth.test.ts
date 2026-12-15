import { beforeEach, describe, expect, it } from "vitest";
import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/db/prisma";
import { resetDatabase } from "../support/db";

/**
 * Kayıt ve giriş akışı — Better Auth API'si gerçek test veritabanına karşı çalıştırılır.
 */
describe("Kimlik doğrulama", () => {
  beforeEach(resetDatabase);

  const credentials = { name: "Deniz Kaya", email: "deniz@nova.test", password: "Guvenli123" };

  it("kayıt olan kullanıcıyı oluşturur ve parolayı hash'lenmiş saklar", async () => {
    const result = await auth.api.signUpEmail({ body: credentials });
    expect(result.user.email).toBe("deniz@nova.test");

    const account = await prisma.account.findFirstOrThrow({ where: { userId: result.user.id } });
    expect(account.providerId).toBe("credential");
    expect(account.password).toBeTruthy();
    expect(account.password).not.toContain(credentials.password);
  });

  it("aynı e-postayla ikinci kayda izin vermez", async () => {
    await auth.api.signUpEmail({ body: credentials });
    await expect(auth.api.signUpEmail({ body: credentials })).rejects.toThrow();
    expect(await prisma.user.count()).toBe(1);
  });

  it("doğru parolayla giriş yapar ve veritabanında oturum oluşturur", async () => {
    const { user } = await auth.api.signUpEmail({ body: credentials });
    await prisma.session.deleteMany();

    const result = await auth.api.signInEmail({
      body: { email: credentials.email, password: credentials.password },
    });
    expect(result.user.id).toBe(user.id);
    expect(result.token).toBeTruthy();
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(1);
  });

  it("yanlış parolayla girişi reddeder", async () => {
    await auth.api.signUpEmail({ body: credentials });
    await expect(
      auth.api.signInEmail({ body: { email: credentials.email, password: "YanlisParola1" } }),
    ).rejects.toThrow();
  });

  it("kısa parolayla kaydı reddeder", async () => {
    await expect(
      auth.api.signUpEmail({ body: { ...credentials, password: "kisa" } }),
    ).rejects.toThrow();
  });
});
