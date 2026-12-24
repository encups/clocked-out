// The few Supabase Auth endpoints the email flow touches, with their real response shapes.
import { createServer } from "node:http";
const user = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", email: "new@example.com", user_metadata: { username: "newbie" }, app_metadata: {}, identities: [], created_at: new Date().toISOString() };
const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const session = () => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return { access_token: `${b({ alg: "HS256", typ: "JWT" })}.${b({ sub: user.id, exp, role: "authenticated" })}.c2ln`, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "r", user };
};
createServer((req, res) => {
  let raw = "";
  req.on("data", (d) => (raw += d)).on("end", () => {
    const url = new URL(req.url, "http://x"), body = raw ? JSON.parse(raw) : {};
    const send = (status, data) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(data)); };
    const fail = (status, code) => send(status, { code: status, error_code: code, msg: code });
    if (url.pathname === "/auth/v1/signup") return send(200, { ...user, email: body.email, confirmation_sent_at: user.created_at });
    if (url.pathname === "/auth/v1/resend") return body.email.startsWith("limited") ? fail(429, "over_email_send_rate_limit") : send(200, {});
    if (url.pathname === "/auth/v1/user") return req.headers.authorization?.includes(".") ? send(200, user) : fail(401, "no_authorization");
    if (url.pathname === "/auth/v1/verify") return body.token_hash === "good" ? send(200, session()) : fail(403, "otp_expired");
    if (url.pathname === "/auth/v1/token") {
      if (url.searchParams.get("grant_type") === "pkce") return body.auth_code === "good" && body.code_verifier ? send(200, session()) : fail(404, "flow_state_not_found");
      return fail(400, body.password === "wrong-password" ? "invalid_credentials" : "email_not_confirmed");
    }
    fail(404, "not_found");
  });
}).listen(Number(process.argv[2]), "127.0.0.1");
