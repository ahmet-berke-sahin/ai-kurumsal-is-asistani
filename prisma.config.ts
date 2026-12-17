import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Migration'lar için doğrudan bağlantı (Neon gibi havuzlu sağlayıcılarda DIRECT_URL);
    // tanımlı değilse uygulamanın bağlantısı kullanılır. Uygulama her zaman DATABASE_URL kullanır.
    url: process.env["DIRECT_URL"] || process.env["DATABASE_URL"],
  },
});
