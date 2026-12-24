import { expect, test } from "@playwright/test";

test.skip(!!process.env.E2E_BASE_URL, "needs its own server and auth stub");
const base = `http://localhost:${Number(process.env.E2E_PORT ?? 3210) + 200}`;
test.use({ baseURL: base, viewport: { width: 390, height: 844 } });

test("a link opened in another browser says the email is confirmed", async ({ page }) => {
  await page.goto("/auth/callback?code=good");
  await expect(page).toHaveURL(/problem=confirmed/);
  await expect(page.getByRole("status")).toHaveText("Your email is confirmed. Sign in to start work.");
});
test("a link that lands on the front page is still handled", async ({ page }) => {
  await page.goto("/?code=good");
  await expect(page.getByText("Your email is confirmed.")).toBeVisible();
  await page.goto("/?error=access_denied&error_code=otp_expired&error_description=x");
  await expect(page.getByText("expired or was already used")).toBeVisible();
});
test("used links are explained, and any-browser links sign you in", async ({ request }) => {
  const go = async (q: string) => (await request.get(`/auth/callback?${q}`, { maxRedirects: 0 })).headers().location;
  expect(await go("token_hash=old&type=signup")).toBe(`${base}/sign-in?problem=expired`);
  expect(await go("token_hash=good&type=signup")).toBe(`${base}/desk?welcome=1`);
  expect(await go("token_hash=good&type=nonsense")).toBe(`${base}/sign-in`);
});
test("signing in unconfirmed really sends a new link, and admits when it can't", async ({ page }) => {
  const attempt = async (email: string, password: string) => {
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill(email); await page.getByLabel("Password").fill(password);
    await page.locator("form").getByRole("button", { name: "Sign in" }).click();
    return page.locator("form [role=alert]");
  };
  await expect(await attempt("new@example.com", "correct horse")).toHaveText("Your email isn't confirmed yet. We just sent a new link to new@example.com.");
  await expect(await attempt("limited@example.com", "correct horse")).toContainText("can't send another link right now");
  await expect(await attempt("new@example.com", "wrong-password")).toHaveText("Email or password is incorrect.");
});
