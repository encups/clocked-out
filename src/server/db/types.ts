export type Row = Record<string, unknown>;

/** Anything that can run SQL: the pool, or an open transaction. */
export interface Sql {
  query<T = Row>(text: string, params?: unknown[]): Promise<T[]>;
}

/** The storage boundary. Domain code depends on this and nothing beneath it. */
export interface Database extends Sql {
  readonly driver: "pglite" | "postgres";
  transaction<T>(fn: (tx: Sql) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export async function one<T = Row>(sql: Sql, text: string, params?: unknown[]): Promise<T | null> {
  return (await sql.query<T>(text, params))[0] ?? null;
}
