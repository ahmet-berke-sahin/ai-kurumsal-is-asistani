/**
 * Demo verileri — yerel geliştirme için.
 *
 * Çalıştırma:  npm run db:seed
 *
 * - "Nova Teknoloji" demo şirketini ve 4 çalışanını oluşturur (prisma/seed-demo.ts).
 * - Demo şirketi `isDemo = true` ile işaretlenir; gerçek verilerle karışmaz.
 * - Betik tekrar çalıştırılabilir (idempotent): mevcut demo şirketini silip yeniden kurar.
 * - Herkese açık demoda aynı işlem her gece /api/cron/demo-reset ile yapılır.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client";
import { DEMO_PASSWORD, DEMO_USERS } from "../lib/demo/accounts";
import { seedDemo } from "./seed-demo";

if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEMO_SEED !== "true") {
  console.error("Demo seed production ortamında çalıştırılamaz.");
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

async function main() {
  console.log("Demo verileri oluşturuluyor...");
  const work = await seedDemo(prisma, { publicDemo: process.env.DEMO_MODE === "true" });

  console.log("\n✔ Demo şirketi hazır: Nova Teknoloji");
  console.log(`  ${work.projects} proje · ${work.tasks} görev · ${work.workLogs} iş kaydı · ${work.meetings} toplantı`);
  console.log(`  Demo hesapları (parola: ${DEMO_PASSWORD}):`);
  for (const u of DEMO_USERS) console.log(`   - ${u.email.padEnd(20)} ${u.role.padEnd(9)} ${u.jobTitle}`);
}

main()
  .catch((e) => {
    console.error("Seed başarısız:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
