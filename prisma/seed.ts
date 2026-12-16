/**
 * Demo verileri — YALNIZCA yerel geliştirme içindir.
 *
 * Çalıştırma:  npm run db:seed
 *
 * - "Nova Teknoloji" demo şirketini ve 4 çalışanını oluşturur.
 * - Demo şirketi `isDemo = true` ile işaretlenir; gerçek verilerle karışmaz.
 * - Betik tekrar çalıştırılabilir (idempotent): mevcut demo şirketini silip yeniden kurar.
 * - Örnek projeler, görevler, iş kayıtları, toplantılar, notlar ve bildirimler oluşturur (seed-work.ts).
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient, type CompanyRole } from "../lib/generated/prisma/client";
import { seedWorkData } from "./seed-work";

if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEMO_SEED !== "true") {
  console.error("Demo seed production ortamında çalıştırılamaz.");
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

const DEMO_PASSWORD = "Demo1234!";
const DEMO_SLUG = "nova-teknoloji-demo";

const DEMO_USERS: { name: string; email: string; jobTitle: string; role: CompanyRole; teamLead?: boolean }[] = [
  { name: "Selin Arslan", email: "selin@nova.test", jobTitle: "İnsan Kaynakları Uzmanı", role: "ADMIN" },
  { name: "Mert Kaya", email: "mert@nova.test", jobTitle: "Proje Yöneticisi", role: "MANAGER", teamLead: true },
  { name: "Burak Demir", email: "burak@nova.test", jobTitle: "Yazılım Geliştirici", role: "EMPLOYEE" },
  { name: "Zeynep Çelik", email: "zeynep@nova.test", jobTitle: "UI/UX Tasarımcısı", role: "EMPLOYEE" },
];

async function upsertUser(u: (typeof DEMO_USERS)[number], passwordHash: string) {
  const existing = await prisma.user.findUnique({ where: { email: u.email } });
  if (existing) {
    await prisma.user.update({ where: { id: existing.id }, data: { name: u.name, jobTitle: u.jobTitle, deletedAt: null } });
    await prisma.account.updateMany({
      where: { userId: existing.id, providerId: "credential" },
      data: { password: passwordHash },
    });
    return existing.id;
  }
  const id = randomUUID();
  await prisma.user.create({
    data: {
      id,
      name: u.name,
      email: u.email,
      emailVerified: true,
      jobTitle: u.jobTitle,
      // Better Auth'un e-posta/parola hesabı: parola scrypt ile hash'lenmiş saklanır.
      accounts: { create: { id: randomUUID(), accountId: id, providerId: "credential", password: passwordHash } },
    },
  });
  return id;
}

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

async function seedModelPrices() {
  for (const p of MODEL_PRICES) {
    // Sistem varsayılanı (companyId boş). Bileşik benzersiz anahtar boş değerle sorgulanamadığı için önce aranır.
    const exists = await prisma.aIModelPrice.findFirst({
      where: { companyId: null, provider: p.provider, model: p.model, effectiveFrom: PRICES_EFFECTIVE_FROM },
      select: { id: true },
    });
    if (exists) continue;
    await prisma.aIModelPrice.create({
      data: { provider: p.provider, model: p.model, inputPricePer1MUsd: p.input, outputPricePer1MUsd: p.output, effectiveFrom: PRICES_EFFECTIVE_FROM },
    });
  }
}

async function main() {
  console.log("Demo verileri oluşturuluyor...");
  await seedModelPrices();

  await prisma.company.deleteMany({ where: { slug: DEMO_SLUG, isDemo: true } });

  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const userIds = new Map<string, string>();
  for (const u of DEMO_USERS) userIds.set(u.email, await upsertUser(u, passwordHash));

  const adminId = userIds.get(DEMO_USERS[0].email)!;
  const company = await prisma.company.create({
    data: {
      name: "Nova Teknoloji",
      slug: DEMO_SLUG,
      description: "Kurumsal yazılım ve mobil çözümler geliştiren teknoloji şirketi (demo).",
      isDemo: true,
      createdById: adminId,
      aiBudget: { create: {} },
    },
  });

  const team = await prisma.team.create({
    data: { companyId: company.id, name: "Ürün Ekibi", description: "Mobil ve web ürün geliştirme ekibi" },
  });

  for (const u of DEMO_USERS) {
    const member = await prisma.companyMember.create({
      data: { companyId: company.id, userId: userIds.get(u.email)!, role: u.role, jobTitle: u.jobTitle },
    });
    if (u.role !== "ADMIN") {
      await prisma.teamMember.create({ data: { teamId: team.id, memberId: member.id, isLead: Boolean(u.teamLead) } });
    }
  }

  const work = await seedWorkData(prisma, company.id, team.id, {
    selin: userIds.get("selin@nova.test")!,
    mert: userIds.get("mert@nova.test")!,
    burak: userIds.get("burak@nova.test")!,
    zeynep: userIds.get("zeynep@nova.test")!,
  });

  await prisma.auditLog.create({
    data: { companyId: company.id, actorId: adminId, action: "demo.seed", entityType: "Company", entityId: company.id },
  });

  console.log("\n✔ Demo şirketi hazır: Nova Teknoloji");
  console.log(`  ${work.projects} proje · ${work.tasks} görev · ${work.workLogs} iş kaydı · ${work.meetings} toplantı`);
  console.log("  Demo hesapları (parola: Demo1234!):");
  for (const u of DEMO_USERS) console.log(`   - ${u.email.padEnd(20)} ${u.role.padEnd(9)} ${u.jobTitle}`);
}

main()
  .catch((e) => {
    console.error("Seed başarısız:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
