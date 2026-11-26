import pg from "pg";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL ?? "postgresql://facilicea:facilicea@localhost:5432/facilicea_dev",
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000
});

pool.on("error", (err) => {
  console.error("[DB] Unexpected pool error:", err.message);
});

export default pool;
