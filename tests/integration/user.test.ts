import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { getProfile, listSessions, revokeOtherSessions, revokeSession, updateProfile } from "@/services/user.service";
import { createSession, createUser, resetDatabase } from "../support/db";

describe("Kullanıcı (hesap) servisi", () => {
  beforeEach(resetDatabase);

  it("profil güncellemesi yalnızca ad ve unvanı değiştirir", async () => {
    const user = await createUser("Eski Ad", "kisi@test.local");
    await updateProfile(user.id, { name: "Yeni Ad", jobTitle: "Analist" });
    const profile = await getProfile(user.id);
    expect(profile).toMatchObject({ name: "Yeni Ad", jobTitle: "Analist", email: "kisi@test.local" });
  });

  it("oturum listesi token içermez ve mevcut oturumu işaretler", async () => {
    const user = await createUser();
    const current = await createSession(user.id);
    await createSession(user.id);
    const sessions = await listSessions(user.id, current.id);
    expect(sessions).toHaveLength(2);
    expect(sessions.find((s) => s.current)?.id).toBe(current.id);
    expect(sessions.every((s) => !("token" in s))).toBe(true);
  });

  it("başka kullanıcının oturumunu kapatamaz", async () => {
    const alice = await createUser("Alice");
    const bob = await createUser("Bob");
    const aliceSession = await createSession(alice.id);
    const bobSession = await createSession(bob.id);

    await expect(revokeSession(alice.id, aliceSession.id, bobSession.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await prisma.session.count({ where: { id: bobSession.id } })).toBe(1);
  });

  it("mevcut oturum bu yolla kapatılamaz", async () => {
    const user = await createUser();
    const s = await createSession(user.id);
    await expect(revokeSession(user.id, s.id, s.id)).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("diğer oturumları kapat: yalnızca kendi diğer oturumları silinir", async () => {
    const alice = await createUser("Alice");
    const bob = await createUser("Bob");
    const current = await createSession(alice.id);
    await createSession(alice.id);
    await createSession(alice.id);
    await createSession(bob.id);

    expect(await revokeOtherSessions(alice.id, current.id)).toBe(2);
    expect(await prisma.session.count({ where: { userId: alice.id } })).toBe(1);
    expect(await prisma.session.count({ where: { userId: bob.id } })).toBe(1);
    expect(await prisma.auditLog.count({ where: { action: "session.revoke_others" } })).toBe(1);
  });
});
