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

const callback = () => `${siteUrl()}/auth/callback`;

export const supabaseAuth: AuthProvider = {
  async currentUser() {
    const { data } = await (await supabaseServer()).auth.getUser(); // verified with the auth server
    return data.user ? toUser(data.user) : null;
  },
  async signUp(email, password, username) {
    const { data, error } = await (await supabaseServer()).auth.signUp({
      email, password,
      options: { data: { username }, emailRedirectTo: callback() },
    });
    if (error) throw new AppError(error.code ?? "signup_failed", error.message, error.status ?? 400);
    if (!data.session || !data.user) return { status: "confirm_email" };
    return { status: "signed_in", user: toUser(data.user) };
  },
  async signIn(email, password) {
    const client = (await supabaseServer()).auth;
    const { data, error } = await client.signInWithPassword({ email, password });
    if (error?.code === "email_not_confirmed") {
      const again = await client.resend({ type: "signup", email, options: { emailRedirectTo: callback() } });
      throw new AppError("confirm_email", again.error
        ? "Your email isn't confirmed yet, and we can't send another link right now. Check your inbox and spam folder, or try again in an hour."
        : `Your email isn't confirmed yet. We just sent a new link to ${email}.`, 401);
    }
    if (error?.code === "invalid_credentials") throw new AppError("bad_credentials", "Email or password is incorrect.", 401);
    if (error) throw new AppError(error.code ?? "signin_failed", "Signing in isn't working right now. Try again in a minute.", 503);
    return toUser(data.user);
  },
  async signOut() { await (await supabaseServer()).auth.signOut(); },
};
