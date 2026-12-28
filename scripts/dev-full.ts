import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const DATA_DIR = path.resolve(process.cwd(), ".data", "postgres");
const HOST = "127.0.0.1";
const PORT = Number(process.env.LOCAL_PG_PORT ?? 5432);

async function main(): Promise<void> {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  console.log(`[Dev] Starting embedded PostgreSQL on ${HOST}:${PORT} ...`);
  const db = await PGlite.create({ dataDir: DATA_DIR });
  const pgServer = new PGLiteSocketServer({ db, host: HOST, port: PORT });
  await pgServer.start();
  console.log("[Dev] PostgreSQL ready. Launching Next.js dev server on http://localhost:3000 ...");

  const nextBin = path.resolve(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  const devEnv = { ...process.env };
  if (devEnv.DATABASE_URL && !devEnv.DATABASE_URL.includes("connection_limit=")) {
    devEnv.DATABASE_URL += devEnv.DATABASE_URL.includes("?")
      ? "&connection_limit=1&pool_timeout=30"
      : "?connection_limit=1&pool_timeout=30";
  }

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
