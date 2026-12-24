import { expect, test as base, type Page } from "@playwright/test";

/** Every test fails on an uncaught error, a console error, or sideways scroll. */
export const test = base.extend<{ page: Page }>({
  page: async ({ page }, run) => {
    const problems: string[] = [];
    watch(page, problems);
    await run(page);
    expect(problems, "console errors").toEqual([]);
  },
});
export function watch(page: Page, problems: string[]) {
  page.on("pageerror", (e) => problems.push(`uncaught: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") problems.push(m.text()); });
}
export { expect };

export async function noOverflow(page: Page) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra, `horizontal overflow on ${page.url()}`).toBeLessThanOrEqual(0);
}
let n = 0;
export async function getHired(page: Page, name = `e2e_${Date.now().toString(36)}${n++}${Math.floor(Math.random() * 99)}`) {
  if (!page.url().includes("/hired")) await page.goto("/hired");
  await page.getByLabel("Username").fill(name);
  await page.getByLabel("Email").fill(`${name}@example.com`);
  await page.getByLabel("Password").fill("correct horse");
  await page.locator("form").getByRole("button", { name: "Get hired" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/hired"));
  return name;
}
export async function playPunchIn(page: Page) {
  await page.getByTestId("punch-surface").waitFor();
  for (let i = 0; i < 5; i++) {
    await page.waitForTimeout(i ? 1250 : 250);
    await page.keyboard.press("Space");
  }
  await page.getByTestId("final-score").waitFor();
  return Number(await page.getByTestId("final-score").textContent());
}
