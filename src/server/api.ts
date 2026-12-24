import "server-only";
import { NextResponse } from "next/server";
import { AppError } from "./errors";

const MAX_BODY = 200_000;

/** Same-origin JSON endpoint: parses, runs, and maps errors to safe responses. */
export function jsonRoute<P = Record<string, never>>(fn: (body: unknown, params: P) => Promise<unknown>) {
  return async (req: Request, ctx: { params: Promise<P> }) => {
    try {
      const origin = req.headers.get("origin");
      const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
      if (origin && new URL(origin).host !== host) throw new AppError("bad_origin", "Request came from elsewhere.", 403);
      if (!req.headers.get("content-type")?.includes("application/json")) throw new AppError("bad_type", "Send JSON.", 415);
      const text = await req.text();
      if (text.length > MAX_BODY) throw new AppError("too_large", "That is far too much paperwork.", 413);
      let body: unknown;
      try { body = text ? JSON.parse(text) : {}; } catch { throw new AppError("bad_json", "Unreadable submission.", 400); }
      return NextResponse.json(await fn(body, await ctx.params), { headers: { "cache-control": "no-store" } });
    } catch (e) { return errorResponse(e); }
  };
}

export function errorResponse(e: unknown) {
  if (e instanceof AppError) return NextResponse.json({ error: e.code, message: e.message }, { status: e.status });
  console.error(e);
  return NextResponse.json({ error: "internal", message: "Something broke. Facilities has been told." }, { status: 500 });
}
