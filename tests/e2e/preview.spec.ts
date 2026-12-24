import { expect, noOverflow, playPunchIn, test } from "./helpers";

/** A deployment with no database: nothing may crash, pretend, or offer what it can't do. */
test.skip(!!process.env.E2E_BASE_URL, "needs its own unconfigured server");
test.use({ baseURL: `http://localhost:${Number(process.env.E2E_PORT ?? 3210) + 100}` });

for (const [width, height] of [[375, 667], [1222, 672]]) {
  test(`works without settings at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Play now" })).toBeInViewport({ ratio: 1 });
    for (const path of ["/", "/arcade", "/play/punch-in", "/setup"]) {
      expect((await page.goto(path))!.status(), path).toBe(200);
      await expect(page.getByText("Out of order.")).toHaveCount(0);
      await noOverflow(page);
    }
    for (const path of ["/desk", "/companies", "/party", "/employee", "/store", "/hired", "/sign-in", "/memos", "/performance-review", "/benefits", "/join/ABC123"]) {
      expect((await page.goto(path))!.status(), path).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Still moving in.");
      await noOverflow(page);
    }
  });
}
test("today's game plays as practice, and the API declines", async ({ page }) => {
  await page.goto("/play/daily");
  await expect(page).toHaveURL(/\/play\/(?!daily)/);
  await expect(page.getByRole("button", { name: "Start practice" })).toBeVisible();
  await page.goto("/play/punch-in");
  await page.getByRole("button", { name: "Start practice" }).click();
  expect(await playPunchIn(page)).toBeGreaterThanOrEqual(0);
  for (const url of ["/api/attempts", "/api/party", "/api/dev/seed"]) expect((await page.request.post(url, { data: {} })).status()).toBe(503);
});
