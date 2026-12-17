/**
 * Yerel geliştirme için PostgreSQL sunucusu.
 *
 * Sistemde PostgreSQL kurulu olmadan gerçek bir PostgreSQL 17 sunucusu çalıştırır.
 * İkili dosyalar `@embedded-postgres/<platform>` npm paketinden gelir.
 *
 * Neden dosyaları kopyalıyoruz?
 *   PostgreSQL, ASCII dışı karakter içeren yollarla (ör. "Yapay zekâ ... iş")
 *   çalışamıyor. Bu yüzden ikili dosyalar ve veri klasörü ilk çalıştırmada
 *   ASCII bir konuma (varsayılan: ~/.project-ai-assistant) kopyalanır.
 *
 * Kullanım:  npm run db:start      (Ctrl+C ile durdurulur)
 *
 * Production ortamında bu betik KULLANILMAZ; DATABASE_URL yönetilen bir
 * PostgreSQL sunucusunu (Neon, Supabase, RDS vb.) göstermelidir.
 */
import "dotenv/config";
import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import pg from "pg";

const port = Number(process.env.EMBEDDED_PG_PORT ?? 5433);
const password = process.env.EMBEDDED_PG_PASSWORD ?? "postgres";
const baseDir = path.resolve(
  process.env.EMBEDDED_PG_HOME ?? path.join(os.homedir(), ".project-ai-assistant"),
);
const DATABASES = ["project_ai_dev", "project_ai_test"];

const require = createRequire(import.meta.url);

function platformPackage(): string {
  const platform = { win32: "windows", darwin: "darwin", linux: "linux" }[
    process.platform as "win32" | "darwin" | "linux"
  ];
  if (!platform) throw new Error(`Desteklenmeyen platform: ${process.platform}`);
  return `@embedded-postgres/${platform}-${process.arch}`;
}

function ensureBinaries(): string {
  const pkg = platformPackage();
  // Paket yalnızca dist/index.js'i dışa aktarır; kök klasörü oradan buluyoruz.
  const pkgRoot = path.resolve(path.dirname(require.resolve(pkg)), "..");
  const { version } = JSON.parse(
    readFileSync(path.join(pkgRoot, "package.json"), "utf8"),
  ) as { version: string };
  const source = path.join(pkgRoot, "native");
  const target = path.join(baseDir, `pg-${version}`);

  if (!existsSync(path.join(target, "bin"))) {
    console.log(`PostgreSQL ikili dosyaları kopyalanıyor → ${target}`);
    mkdirSync(baseDir, { recursive: true });
    cpSync(source, target, { recursive: true, dereference: true });
  }
  return path.join(target, "bin");
}

function exe(binDir: string, name: string) {
  return path.join(binDir, process.platform === "win32" ? `${name}.exe` : name);
}

function ensureDataDir(binDir: string, dataDir: string) {
  if (existsSync(path.join(dataDir, "PG_VERSION"))) return;

  console.log("PostgreSQL veri klasörü ilk kez hazırlanıyor...");
  mkdirSync(baseDir, { recursive: true });
  const pwFile = path.join(baseDir, ".pwfile");
  writeFileSync(pwFile, password);
  try {
    const result = spawnSync(
      exe(binDir, "initdb"),
      [
        "-D", dataDir,
        "-U", "postgres",
        `--pwfile=${pwFile}`,
        "--auth=scram-sha-256",
        "--encoding=UTF8",
        // Windows'ta Türkçe yerel ayar adı ASCII dışı karakter içerdiği için C kullanılır.
        "--locale=C",
      ],
      { stdio: "inherit" },
    );
    if (result.status !== 0) throw new Error("initdb başarısız oldu.");
  } finally {
    rmSync(pwFile, { force: true });
  }
}

async function ensureDatabases() {
  const client = new pg.Client({
    host: "localhost",
    port,
    user: "postgres",
    password,
    database: "postgres",
  });
  await client.connect();
  try {
    for (const name of DATABASES) {
      const { rowCount } = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
      if (!rowCount) {
        // Veritabanı adı sabit listeden gelir; kullanıcı girdisi değildir.
        await client.query(`CREATE DATABASE "${name}"`);
        console.log(`Veritabanı oluşturuldu: ${name}`);
      }
    }
  } finally {
    await client.end();
  }
}

// Düzgün kapanmamış bir sunucu açılışta kurtarma (fsync + redo) yapar; bu bir dakikayı aşabilir.
// Süre dolmadan vazgeçmek kurtarmayı yarıda keser ve bir sonraki açılış yine baştan başlar.
async function waitForServer(timeoutMs = 180_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const client = new pg.Client({ host: "localhost", port, user: "postgres", password, database: "postgres" });
      await client.connect();
      await client.end();
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  throw new Error("PostgreSQL zamanında başlamadı.");
}

async function main() {
  const binDir = ensureBinaries();
  const dataDir = path.join(baseDir, "pgdata");
  ensureDataDir(binDir, dataDir);

  const server = spawn(exe(binDir, "postgres"), ["-D", dataDir, "-p", String(port)], {
    stdio: ["ignore", "inherit", "inherit"],
  });
  server.on("exit", (code) => {
    console.log(`PostgreSQL kapandı (çıkış kodu: ${code}).`);
    process.exit(code ?? 0);
  });

  const shutdown = () => {
    console.log("\nPostgreSQL durduruluyor...");
    spawnSync(exe(binDir, "pg_ctl"), ["stop", "-D", dataDir, "-m", "fast"], { stdio: "inherit" });
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  await waitForServer();
  await ensureDatabases();
  console.log(`PostgreSQL hazır → localhost:${port}  (durdurmak için Ctrl+C)`);
}

main().catch((error) => {
  console.error("PostgreSQL başlatılamadı:", error);
  process.exit(1);
});
