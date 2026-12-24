// Starts the production build in local mode on a fresh, temporary database.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const dir = mkdtempSync(join(tmpdir(), "clocked-out-e2e-"));
if (!existsSync(".next/BUILD_ID") || process.env.E2E_REBUILD) {
  const built = spawnSync("npx", ["next", "build"], { stdio: "inherit" });
  if (built.status) process.exit(built.status);
}
const child = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", process.env.E2E_PORT ?? "3210"], {
  stdio: "inherit",
  env: { ...process.env, APP_MODE: "local", LOCAL_DATA_DIR: join(dir, "pg"), LOCAL_FORCE_GAME: "punch-in",
    // Dummy values: enough to verify webhook signatures. No price, so enrollment stays closed.
    STRIPE_SECRET_KEY: "sk_test_e2e", STRIPE_WEBHOOK_SECRET: "whsec_e2e", STRIPE_PRICE_ID: "" },
});
const stop = () => { child.kill(); rmSync(dir, { recursive: true, force: true }); process.exit(); };
process.on("SIGTERM", stop); process.on("SIGINT", stop); child.on("exit", (c) => process.exit(c ?? 0));
