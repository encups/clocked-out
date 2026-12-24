import { randomUUID } from "node:crypto";
import Stripe from "stripe";
import { expect, getHired, noOverflow, playPunchIn, test } from "./helpers";

const WIDTHS = [375, 390, 768, 1024, 1440];
const PAGES = ["/", "/desk", "/arcade", "/companies", "/party", "/employee", "/store", "/performance-review", "/benefits", "/hired", "/sign-in", "/play/punch-in"];

for (const width of WIDTHS) {
  test(`guest pages fit and load cleanly at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 700 ? 780 : 900 });
    for (const path of PAGES) {
      const res = await page.goto(path);
      expect(res!.status(), path).toBe(200);
      await expect(page.locator("h1").first()).toBeAttached();
      await noOverflow(page);
    }
  });
  test(`employee pages fit at ${width}px, and every internal link resolves`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await getHired(page);
    await page.request.post("/api/dev/seed"); // a longer balance is the harder case
    const links = new Set<string>();
    for (const path of ["/desk", "/arcade", "/companies", "/party", "/employee", "/store", "/memos", "/performance-review?range=week"]) {
      await page.goto(path);
      await noOverflow(page);
      for (const h of await page.locator("a[href^='/']").evaluateAll((as) => as.map((a) => a.getAttribute("href")!))) links.add(h.split("#")[0]);
    }
    for (const h of links) expect((await page.request.get(h)).status(), h).toBe(200);
  });
}

test("a visitor is playing within five seconds of arriving", async ({ page }) => {
  const t0 = Date.now();
  await page.goto("/");
  await page.getByRole("link", { name: "Play now" }).click();
  await page.getByRole("button", { name: "Start assignment" }).click();
  await page.getByTestId("punch-surface").waitFor();
  expect(Date.now() - t0).toBeLessThan(5000);
});

test("the landing page clock is really playable", async ({ page }) => {
  await page.goto("/");
  await page.waitForTimeout(1100);
  await page.getByRole("button", { name: "Punch in" }).click();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});

test("a guest score becomes official on hire, once, and survives reload and sign-in", async ({ page }) => {
  await page.goto("/play/daily");
  await page.getByRole("button", { name: "Start assignment" }).click();
  const got = await playPunchIn(page);
  await page.goto("/desk");
  await expect(page.getByText("Not ranked yet")).toBeVisible();
  const name = await getHired(page);
  await expect(page.getByTestId("today-score")).toHaveText(String(got));
  await expect(page.getByText("Filed and official.")).toBeVisible();
  await expect(page.getByTestId("streak")).toHaveText("1");
  const pto = await page.getByTestId("pto-balance").textContent();
  await page.reload();
  await expect(page.getByTestId("pto-balance")).toHaveText(pto!);
  await page.goto("/performance-review");
  await expect(page.getByText(`${name} (you)`)).toBeVisible();

  await page.goto("/employee");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL("/");
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(`${name}@example.com`);
  await page.getByLabel("Password").fill("wrong password");
  await page.locator("form").getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("form [role=alert]")).toContainText("incorrect");
  await page.getByLabel("Password").fill("correct horse");
  await page.locator("form").getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/desk");
  await expect(page.getByTestId("today-score")).toHaveText(String(got));
});

test("ranked play pays once and can't be replayed or resubmitted", async ({ page }) => {
  await getHired(page);
  await page.goto("/play/daily");
  const submitted = page.waitForRequest((r) => r.url().includes("/submit"));
  await page.getByRole("button", { name: "Start assignment" }).click();
  const got = await playPunchIn(page);
  await expect(page.getByTestId("rewards")).toContainText("+25 PTO");
  const req = await submitted, origin = new URL(page.url()).origin;
  const again = await page.request.post(req.url(), { data: { log: { stops: [1500, 1500, 1500, 1500, 1500] } }, headers: { origin } });
  expect(await again.json()).toMatchObject({ status: "duplicate", rewards: null, result: { normalized: got } });
  expect((await page.request.post("/api/attempts", { data: {}, headers: { origin } })).status()).toBe(409);
  expect((await page.request.post("/api/attempts", { data: {}, headers: { origin: "https://evil.example" } })).status()).toBe(403);
  await page.goto("/play/daily");
  await expect(page.getByTestId("final-score")).toHaveText(String(got));
});

test("badge edits save and export", async ({ page }) => {
  await page.goto("/play/daily");
  await page.getByRole("button", { name: "Start assignment" }).click();
  await playPunchIn(page);
  await getHired(page);
  await page.goto("/employee");
  await page.getByRole("button", { name: "Edit badge" }).click();
  await page.getByLabel("Job title").fill("Regional Napper");
  await page.getByRole("button", { name: "Headset" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("#my-badge")).toContainText("REGIONAL NAPPER");
  await page.reload();
  await expect(page.locator("#my-badge")).toContainText("REGIONAL NAPPER");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Share badge" }).click()]);
  expect(file.suggestedFilename()).toMatch(/badge\.png$/);
});

test("cosmetics: too expensive, then bought once, worn, and taken off", async ({ page }) => {
  await getHired(page);
  await page.goto("/store");
  const pick = page.getByRole("button", { name: /Conference Carpet/ });
  await pick.click();
  await expect(page.getByText("You need 50 more PTO.")).toBeVisible();
  await page.request.post("/api/dev/seed");
  await page.reload();
  await expect(page.getByTestId("pto-balance")).toHaveText("500");
  await pick.click();
  await page.getByRole("button", { name: "Buy for 50 PTO" }).dblclick();
  await expect(page.getByTestId("pto-balance")).toHaveText("450");
  await page.getByRole("button", { name: "Equip", exact: true }).click();
  await expect(pick).toContainText("Equipped");
  await page.reload();
  await expect(pick).toContainText("Equipped");
  await expect(page.getByTestId("pto-balance")).toHaveText("450");
  await pick.click();
  await page.getByRole("button", { name: "Unequip" }).click();
  await expect(pick).toContainText("Owned");
});

test("billing webhooks need a valid signature and apply once", async ({ page }) => {
  const object = { id: "sub_e2e", object: "subscription", status: "active", customer: "cus_e2e", metadata: { profile_id: randomUUID() }, items: { data: [] } };
  const data = JSON.stringify({ id: `evt_${randomUUID()}`, object: "event", type: "customer.subscription.updated", created: Math.floor(Date.now() / 1000), data: { object } });
  const signature = new Stripe("sk_test_e2e").webhooks.generateTestHeaderString({ payload: data, secret: "whsec_e2e" });
  const send = async (sig: string) => page.request.post("/api/stripe/webhook", { data: Buffer.from(data), headers: { "stripe-signature": sig, "content-type": "application/json" } });
  expect((await send("t=1,v1=bad")).status()).toBe(400);
  expect(await (await send(signature)).json()).toEqual({ outcome: "unknown_profile" });
  expect(await (await send(signature)).json()).toEqual({ outcome: "duplicate" });
  await page.goto("/benefits");
  await expect(page.getByRole("heading", { name: "Enrollment isn't open" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Enroll" })).toHaveCount(0);
});

test("offline page and manifest are served", async ({ page }) => {
  expect((await page.request.get("/offline.html")).ok()).toBe(true);
  const m = await (await page.request.get("/manifest.webmanifest")).json();
  for (const i of m.icons) expect((await page.request.get(i.src)).ok()).toBe(true);
});
