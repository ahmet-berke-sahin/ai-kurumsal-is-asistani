import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db/prisma";
import type { Role } from "@/lib/permissions/roles";
import type { Actor } from "@/services/company.service";

/** Tüm tabloları temizler (yalnızca test veritabanında çalışır). */
export async function resetDatabase() {
  if (!process.env.DATABASE_URL?.includes("_test")) {
    throw new Error("resetDatabase yalnızca test veritabanında çalıştırılabilir.");
  }
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  const list = tables.map((t) => `"public"."${t.tablename}"`).join(", ");
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}

export async function createUser(name = "Test Kullanıcı", email = `${randomUUID()}@test.local`) {
  return prisma.user.create({ data: { id: randomUUID(), name, email: email.toLowerCase() } });
}

export async function createSession(userId: string, activeCompanyId: string | null = null) {
  return prisma.session.create({
    data: {
      id: randomUUID(),
      token: randomUUID(),
      userId,
      activeCompanyId,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    },
  });
}

/** Bir kullanıcıyı belirli rolle şirkete ekler ve Actor nesnesi döndürür. */
export async function addMember(userId: string, companyId: string, role: Role): Promise<Actor> {
  const member = await prisma.companyMember.create({ data: { userId, companyId, role } });
  return { userId, companyId, memberId: member.id, role };
}

export async function actorFor(userId: string, companyId: string): Promise<Actor> {
  const m = await prisma.companyMember.findUniqueOrThrow({
    where: { companyId_userId: { companyId, userId } },
  });
  return { userId, companyId, memberId: m.id, role: m.role };
}
