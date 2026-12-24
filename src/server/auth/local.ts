import "server-only";
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { db, one } from "../db";
import { AppError } from "../errors";
import type { AuthProvider, AuthUser } from "./types";

const scrypt = promisify(scryptCb) as (p: string, s: string, n: number) => Promise<Buffer>;
const COOKIE = "co_local_session";
const TTL_DAYS = 30;
const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

interface UserRow { id: string; email: string; encrypted_password: string; raw_user_meta_data: { username?: string } }
const toUser = (r: UserRow): AuthUser => ({ id: r.id, email: r.email, requestedUsername: r.raw_user_meta_data.username });

async function startSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  await (await db()).query(
    "insert into auth.local_sessions values ($1, $2, now() + make_interval(days => $3))",
    [hashToken(token), userId, TTL_DAYS],
  );
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: TTL_DAYS * 86400 });
}

export const localAuth: AuthProvider = {
  async currentUser() {
    const token = (await cookies()).get(COOKIE)?.value;
    if (!token) return null;
    const row = await one<UserRow>(await db(),
      `select u.* from auth.local_sessions s join auth.users u on u.id = s.user_id
       where s.token_hash = $1 and s.expires_at > now()`, [hashToken(token)]);
    return row ? toUser(row) : null;
  },
  async signUp(email, password, username) {
    const salt = randomBytes(16).toString("hex");
    const hash = `${salt}:${(await scrypt(password, salt, 64)).toString("hex")}`;
    const row = await one<UserRow>(await db(),
      `insert into auth.users (email, encrypted_password, raw_user_meta_data) values (lower($1), $2, $3::jsonb)
       on conflict (email) do nothing returning *`, [email, hash, JSON.stringify({ username })]);
    if (!row) throw new AppError("email_taken", "That email already has an employee file. Sign in instead.", 409);
    await startSession(row.id);
    return { status: "signed_in", user: toUser(row) };
  },
  async signIn(email, password) {
    const row = await one<UserRow>(await db(), "select * from auth.users where email = lower($1)", [email]);
    const [salt, stored] = (row?.encrypted_password ?? `${"0".repeat(32)}:${"0".repeat(128)}`).split(":");
    const given = await scrypt(password, salt, 64);
    if (!timingSafeEqual(given, Buffer.from(stored, "hex")) || !row) {
      throw new AppError("bad_credentials", "Email or password is incorrect.", 401);
    }
    await startSession(row.id);
    return toUser(row);
  },
  async signOut() {
    const jar = await cookies();
    const token = jar.get(COOKIE)?.value;
    if (token) await (await db()).query("delete from auth.local_sessions where token_hash = $1", [hashToken(token)]);
    jar.delete(COOKIE);
  },
};
