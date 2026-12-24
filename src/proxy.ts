import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isConfigured, isLocal, supabaseKey, supabaseUrl } from "@/server/env";

/** What works before a database is connected. Everything else shows the setup page. */
const OPEN = /^\/($|arcade$|play\/|setup$|.*\.[a-z]+$)/;

/** Closes unfinished deployments politely, and keeps Supabase sessions fresh. Not an authorization layer. */
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (!isConfigured() && !OPEN.test(path)) {
    return path.startsWith("/api/")
      ? NextResponse.json({ error: "not_open", message: "This part isn't open yet." }, { status: 503 })
      : NextResponse.rewrite(new URL("/setup", request.url));
  }
  // Supabase falls back to the front page when the callback address isn't on its allow list.
  const q = request.nextUrl.searchParams;
  if (path === "/" && !isLocal() && (q.has("code") || q.has("token_hash") || q.has("error_code"))) {
    return NextResponse.redirect(new URL(`/auth/callback${request.nextUrl.search}`, request.url));
  }
  const url = supabaseUrl(), key = supabaseKey();
  let response = NextResponse.next({ request });
  if (isLocal() || !url || !key || !request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) return response;
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (all) => {
        all.forEach((c) => request.cookies.set(c.name, c.value));
        response = NextResponse.next({ request });
        all.forEach((c) => response.cookies.set(c.name, c.value, c.options));
      },
    },
  });
  await supabase.auth.getUser();
  return response;
}
export const config = { matcher: ["/((?!_next/|fonts/|icons/|sw.js|offline.html|favicon.ico|manifest.webmanifest).*)"] };
