import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const DATA_DIR = path.resolve(process.cwd(), ".data", "postgres");
const HOST = "127.0.0.1";
const PORT = Number(process.env.LOCAL_PG_PORT ?? 5432);

async function startLocalPostgres(): Promise<void> {
  fs.mkdirSync(DATA_DIR, { recursive: true });

  console.log(`[Local PostgreSQL] Initializing PGlite data directory at ${DATA_DIR} ...`);
  const db = await PGlite.create({ dataDir: DATA_DIR });

  const server = new PGLiteSocketServer({
    db,
    host: HOST,
    port: PORT,
  });

  await server.start();
  console.log(
    `[Local PostgreSQL] Listening on postgresql://postgres:postgres@${HOST}:${PORT}/postgres`,
  );

  const shutdown = async () => {
    console.log("\n[Local PostgreSQL] Shutting down cleanly...");
    await server.stop();
    await db.close();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
}

void startLocalPostgres();
