import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pool from "./db.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

async function runMigrations(): Promise<void> {
  const sqlPath = resolve(__dirname, "migrations", "001_queue_schema.sql");
  const sql = readFileSync(sqlPath, "utf-8");

  console.log("[migrate] Running 001_queue_schema.sql …");
  await pool.query(sql);
  console.log("[migrate] Done.");
  await pool.end();
}

runMigrations().catch((err) => {
  console.error("[migrate] Failed:", err);
  process.exit(1);
});
