/**
 * Demo şirketini (Nova Teknoloji) baştan kurar. İki yerden çağrılır:
 *  - `npm run db:seed` (prisma/seed.ts) — yerel geliştirme
 *  - `/api/cron/demo-reset` — herkese açık demoda (DEMO_MODE) her gece
 *
 * - Yalnızca `isDemo = true` işaretli demo şirketini siler; gerçek şirketlere dokunmaz.
 * - Tek bir veritabanı işlemi (transaction) içinde çalışır: yarıda kalırsa eski demo verisi
 *   aynen kalır, ziyaretçi hiçbir zaman yarım kurulmuş bir şirket görmez.
 * - Demo kullanıcıları silinmez, güncellenir (parola sıfırlanır, profil eski haline döner);
 *   böylece açık oturumlar geçerli kalır ve yeni şirkete otomatik geçer.
 */
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import type { Prisma, PrismaClient } from "../lib/generated/prisma/client";
import { DEMO_AI_LIMITS, DEMO_COMPANY_SLUG, DEMO_PASSWORD, DEMO_USERS } from "../lib/demo/accounts";
import { seedWorkData } from "./seed-work";

/**
 * Başlangıç model fiyatları (USD / 1M token). Kodda sabit değildir; tabloda tutulur ve
 * yeni bir effectiveFrom satırı eklenerek güncellenir. Değerler örnektir: güncel fiyatı
 * sağlayıcının fiyat sayfasından doğrulayın. Bu fiyatlarla hesaplanan maliyet TAHMİNİDİR.
 */
const MODEL_PRICES = [
  { provider: "openai", model: "gpt-4o-mini", input: "0.15", output: "0.60" },
  { provider: "gemini", model: "gemini-2.0-flash", input: "0.10", output: "0.40" },
];
const PRICES_EFFECTIVE_FROM = new Date("2026-01-01T00:00:00Z");

async function seedModelPrices(tx: Prisma.TransactionClient) {
  for (const p of MODEL_PRICES) {
    // Sistem varsayılanı (companyId boş). Bileşik benzersiz anahtar boş değerle sorgulanamadığı için önce aranır.
    const exists = await tx.aIModelPrice.findFirst({
      where: { companyId: null, provider: p.provider, model: p.model, effectiveFrom: PRICES_EFFECTIVE_FROM },
      select: { id: true },
    });
    if (exists) continue;
    await tx.aIModelPrice.create({
      data: { provider: p.provider, model: p.model, inputPricePer1MUsd: p.input, outputPricePer1MUsd: p.output, effectiveFrom: PRICES_EFFECTIVE_FROM },
    });
  }
}

async function upsertDemoUser(tx: Prisma.TransactionClient, u: (typeof DEMO_USERS)[number], passwordHash: string) {
  const existing = await tx.user.findUnique({ where: { email: u.email }, select: { id: true } });
  if (existing) {
    // Ziyaretçilerin yaptığı profil değişiklikleri geri alınır.
    await tx.user.update({
      where: { id: existing.id },
      data: { name: u.name, jobTitle: u.jobTitle, image: null, isDemo: true, emailVerified: true, deletedAt: null },
    });
    await tx.account.updateMany({ where: { userId: existing.id, providerId: "credential" }, data: { password: passwordHash } });
    return existing.id;
  }
  const id = randomUUID();
  await tx.user.create({
    data: {
      id,
      name: u.name,
      email: u.email,
      emailVerified: true,
      jobTitle: u.jobTitle,
      isDemo: true,
      // Better Auth'un e-posta/parola hesabı: parola scrypt ile hash'lenmiş saklanır.
      accounts: { create: { id: randomUUID(), accountId: id, providerId: "credential", password: passwordHash } },
    },
  });
  return id;
}

export type SeedDemoOptions = {
  /** Herkese açık demo: demo şirketine sıkı AI limitleri uygulanır. */
  publicDemo?: boolean;
  now?: Date;
};

export type SeedDemoResult = { companyId: string; projects: number; tasks: number; workLogs: number; meetings: number };

export async function seedDemo(prisma: PrismaClient, { publicDemo = false, now = new Date() }: SeedDemoOptions = {}): Promise<SeedDemoResult> {
  // scrypt yavaştır (kasıtlı); işlemin dışında hesaplanır, işlem kısa tutulur.
  const passwordHash = await hashPassword(DEMO_PASSWORD);

  return prisma.$transaction(
    async (tx) => {
      await seedModelPrices(tx);
      await tx.company.deleteMany({ where: { slug: DEMO_COMPANY_SLUG, isDemo: true } });

      const userIds = new Map<string, string>();
      for (const u of DEMO_USERS) userIds.set(u.key, await upsertDemoUser(tx, u, passwordHash));
      const id = (key: string) => userIds.get(key)!;

      const company = await tx.company.create({
        data: {
          name: "Nova Teknoloji",
          slug: DEMO_COMPANY_SLUG,
          description: "Kurumsal yazılım ve mobil çözümler geliştiren teknoloji şirketi (demo).",
          isDemo: true,
          createdById: id("selin"),
          aiBudget: { create: publicDemo ? { ...DEMO_AI_LIMITS } : {} },
        },
      });

      const team = await tx.team.create({
        data: { companyId: company.id, name: "Ürün Ekibi", description: "Mobil ve web ürün geliştirme ekibi" },
      });

      for (const u of DEMO_USERS) {
        const member = await tx.companyMember.create({
          data: { companyId: company.id, userId: id(u.key), role: u.role, jobTitle: u.jobTitle },
        });
        if (u.role !== "ADMIN") {
          await tx.teamMember.create({ data: { teamId: team.id, memberId: member.id, isLead: Boolean(u.teamLead) } });
        }
      }

      const work = await seedWorkData(tx, company.id, team.id, { selin: id("selin"), mert: id("mert"), burak: id("burak"), zeynep: id("zeynep") }, now);

      await tx.auditLog.create({
        data: { companyId: company.id, actorId: id("selin"), action: "demo.seed", entityType: "Company", entityId: company.id },
      });

      return { companyId: company.id, ...work };
    },
    // Uzak veritabanında (ör. Vercel → Neon) ~100 sorgu: varsayılan 5 sn yerine geniş bir süre.
    { timeout: 45_000, maxWait: 10_000 },
  );
}
