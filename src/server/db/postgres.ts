import { Pool, types } from "pg";
import { connection } from "./connection.mjs";
import type { Database, Row, Sql } from "./types";

types.setTypeParser(20, Number); // int8
types.setTypeParser(1700, Number); // numeric
types.setTypeParser(1082, (v) => v); // date stays YYYY-MM-DD
types.setTypeParser(1184, (v) => new Date(v).toISOString()); // timestamptz

/** Supabase Postgres through the transaction pooler. */
export function openPostgres(connectionString: string): Database {
  const pool = new Pool({ ...connection(connectionString), max: Number(process.env.DATABASE_POOL_MAX ?? 5), connectionTimeoutMillis: 8000 });
  // An idle connection dropped by the host must not take the process down.
  pool.on("error", (e) => console.error("database connection lost", e.message));
  const wrap = (q: { query: Pool["query"] }): Sql => ({
    query: async <T = Row>(text: string, params: unknown[] = []) =>
      (await q.query(text, params)).rows as T[],
  });
  return {
    driver: "postgres",
    ...wrap(pool),
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const out = await fn(wrap(client as unknown as Pool));
        await client.query("commit");
        return out;
      } catch (e) {
        await client.query("rollback").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}
