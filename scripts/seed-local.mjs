// Adds demo coworkers to a running local-mode server.
const base = process.env.SEED_URL ?? "http://localhost:3000";
const res = await fetch(`${base}/api/dev/seed`, { method: "POST" }).catch(() => null);
if (!res) { console.error(`Nothing is running at ${base}. Start "npm run dev" first.`); process.exit(1); }
if (!res.ok) { console.error(res.status === 404 ? "That server isn't in local mode. Seeding is disabled." : await res.text()); process.exit(1); }
console.log((await res.json()).message);
