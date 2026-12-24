import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { need, siteUrl, supabaseKey, supabaseUrl } from "../env";
import { AppError } from "../errors";
import type { AuthProvider, AuthUser } from "./types";

export async function supabaseServer() {
  const jar = await cookies();
  return createServerClient(need(supabaseUrl(), "NEXT_PUBLIC_SUPABASE_URL"), need(supabaseKey(), "NEXT_PUBLIC_SUPABASE_ANON_KEY"), {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (all) => {
        try { for (const c of all) jar.set(c.name, c.value, c.options); }
        catch { /* Server Components can't set cookies; proxy.ts refreshes them. */ }
      },
    },
  });
}
const toUser = (u: User): AuthUser => ({
  id: u.id, email: u.email ?? "",
  requestedUsername: typeof u.user_metadata?.username === "string" ? u.user_metadata.username : undefined,
});

export const supabaseAuth: AuthProvider = {
  async currentUser() {
    const { data } = await (await supabaseServer()).auth.getUser(); // verified with the auth server
    return data.user ? toUser(data.user) : null;
  },
  async signUp(email, password, username) {
    const { data, error } = await (await supabaseServer()).auth.signUp({
      email, password,
      options: { data: { username }, emailRedirectTo: `${siteUrl()}/auth/callback` },
    });
    if (error) throw new AppError(error.code ?? "signup_failed", error.message, error.status ?? 400);
    if (!data.session || !data.user) return { status: "confirm_email" };
    return { status: "signed_in", user: toUser(data.user) };
  },
  async signIn(email, password) {
    const { data, error } = await (await supabaseServer()).auth.signInWithPassword({ email, password });
    if (error) {
      throw error.code === "email_not_confirmed"
        ? new AppError("confirm_email", "Confirm your email first. The link is in your inbox.", 401)
        : new AppError("bad_credentials", "Email or password is incorrect.", 401);
    }
    return toUser(data.user);
  },
  async signOut() { await (await supabaseServer()).auth.signOut(); },
};
