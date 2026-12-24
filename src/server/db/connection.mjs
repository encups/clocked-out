/**
 * Connection options for a Postgres URL. Hosted databases are always encrypted.
 * Supabase signs with its own certificate authority, which `pg` would reject for the
 * `sslmode=require` it puts in its URLs, so "require" here means encrypt without
 * checking the certificate (what psql does). `sslmode=verify-full` is left alone.
 * @param {string} raw
 * @returns {{ connectionString: string, ssl?: { rejectUnauthorized: boolean } }}
 */
export function connection(raw) {
  const url = new URL(raw), mode = url.searchParams.get("sslmode");
  if (mode === "verify-full" || mode === "verify-ca") return { connectionString: raw };
  for (const p of ["sslmode", "uselibpqcompat", "supa", "pgbouncer"]) url.searchParams.delete(p);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  return { connectionString: url.toString(), ...(mode === "disable" || (local && !mode) ? {} : { ssl: { rejectUnauthorized: false } }) };
}
