import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const DATA_DIR = path.resolve(process.cwd(), ".data", "postgres");
const SEED_MARKER = path.join(DATA_DIR, ".seeded");
const HOST = "127.0.0.1";
const PORT = Number(process.env.LOCAL_PG_PORT ?? 5432);

function runChildAsync(command: string, args: string[], env: NodeJS.ProcessEnv): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit", env });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Command exited with code ${code}`));
    });
  });
}

async function openResilientPglite(): Promise<{ db: PGlite; needsSeed: boolean }> {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const stalePid = path.join(DATA_DIR, "postmaster.pid");
  if (fs.existsSync(stalePid)) {
    fs.rmSync(stalePid, { force: true });
  }

  try {
    const db = await PGlite.create({ dataDir: DATA_DIR });
    return { db, needsSeed: !fs.existsSync(SEED_MARKER) };
  } catch {
    console.warn("[Dev] Recovering interrupted local PGlite directory and re-seeding...");
    fs.rmSync(DATA_DIR, { recursive: true, force: true });
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const db = await PGlite.create({ dataDir: DATA_DIR });
    return { db, needsSeed: true };
  }
}

async function main(): Promise<void> {
  // Clean production .next build cache when switching back to dev mode on Windows/OneDrive
  const prodBuildId = path.resolve(process.cwd(), ".next", "BUILD_ID");
  if (fs.existsSync(prodBuildId)) {
    fs.rmSync(path.resolve(process.cwd(), ".next"), { recursive: true, force: true });
  }

  console.log(`[Dev] Starting embedded PostgreSQL on ${HOST}:${PORT} ...`);
  const { db, needsSeed } = await openResilientPglite();
  const pgServer = new PGLiteSocketServer({ db, host: HOST, port: PORT });
  await pgServer.start();

  const devEnv = { ...process.env };
  if (devEnv.DATABASE_URL) {
    const dbUrl = new URL(devEnv.DATABASE_URL);
    dbUrl.searchParams.set("pgbouncer", "true");
    dbUrl.searchParams.set("connection_limit", "1");
    dbUrl.searchParams.set("pool_timeout", "30");
    devEnv.DATABASE_URL = dbUrl.toString();
  }

  if (needsSeed) {
    console.log("[Dev] Applying Prisma schema and municipal seed data...");
    const prismaCli = path.resolve(process.cwd(), "node_modules", "prisma", "build", "index.js");
    const tsxCli = path.resolve(process.cwd(), "node_modules", "tsx", "dist", "cli.mjs");
    await runChildAsync(process.execPath, [prismaCli, "db", "push", "--skip-generate"], devEnv);
    await runChildAsync(process.execPath, [tsxCli, "prisma/seed.ts"], devEnv);
    fs.writeFileSync(SEED_MARKER, new Date().toISOString(), "utf8");
  }

  console.log("[Dev] PostgreSQL ready. Launching Next.js dev server on http://localhost:3000 ...");
  const nextBin = path.resolve(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  const nextProc = spawn(process.execPath, [nextBin, "dev"], {
    stdio: "inherit",
    env: devEnv,
  });

  const cleanup = async () => {
    nextProc.kill();
    await pgServer.stop();
    await db.close();
    process.exit(0);
  };

  process.on("SIGINT", () => void cleanup());
  process.on("SIGTERM", () => void cleanup());
}

void main();
