import type { Browser, Page } from "@playwright/test";
import { expect, getHired, noOverflow, test, watch } from "./helpers";

async function person(browser: Browser, problems: string[]): Promise<Page> {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  watch(page, problems);
  return page;
}
const SHOTS = process.env.E2E_SHOTS;
const snap = async (p: Page, n: string) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true }); };

test("a company: create, invite, join, start a season, see the matchup", async ({ browser }) => {
  const problems: string[] = [], boss = await person(browser, problems), bob = await person(browser, problems);
  const bossName = await getHired(boss);
  await boss.goto("/companies");
  await boss.getByLabel("Company name").fill("Vandelay Exports");
  await boss.getByRole("button", { name: "Pie chart" }).click();
  await boss.getByRole("button", { name: "Start company" }).click();
  await boss.waitForURL(/companies\/[0-9a-f-]{36}/);
  const code = (await boss.getByTestId("invite-code").textContent())!;

  await bob.goto(`/join/${code}`);
  await bob.getByRole("main").getByRole("link", { name: "Get hired" }).click();
  await bob.waitForURL("**/hired**");
  const bobName = await getHired(bob);
  await bob.getByRole("button", { name: "Accept and join" }).click();
  await bob.waitForURL(/companies\//);
  await expect(bob.getByRole("button", { name: "Start season" })).toHaveCount(0);

  await boss.reload();
  await boss.getByRole("button", { name: "Start season" }).click();
  await expect(boss.getByTestId("match-card")).toContainText(bobName);
  await expect(boss.getByTestId("standings")).toContainText(bossName);
  await noOverflow(boss); await snap(boss, "company");
  await bob.goto("/desk");
  await expect(bob.getByTestId("match-card")).toContainText(bossName);
  await noOverflow(bob); await snap(bob, "desk-company");

  await boss.getByText(`Manage ${bobName}`).click();
  await boss.getByRole("button", { name: "Remove" }).click();
  await boss.getByRole("button", { name: "Yes, remove" }).click();
  await expect(boss.getByText("Employees (1/12)")).toBeVisible();
  expect((await bob.goto(boss.url()))!.status()).toBe(404);
  expect(problems.filter((p) => !p.includes("404"))).toEqual([]);
});

test("a party: three phones, secret answers, host leaves, game finishes, rematch", async ({ browser }) => {
  const problems: string[] = [], [host, ann, raj] = await Promise.all([0, 1, 2].map(() => person(browser, problems)));
  await host.goto("/party");
  const form = host.locator("#host");
  await form.getByLabel("Your name").fill("Holly");
  await form.getByLabel("Questions").selectOption("3");
  await form.getByRole("button", { name: "Create room" }).click();
  const code = (await host.getByTestId("room-code").textContent())!;
  for (const [p, name] of [[ann, "Ann"], [raj, "Raj"]] as const) {
    await p.goto(`/party/${code}`);
    await p.getByLabel("Your name").fill(name);
    await p.getByRole("button", { name: "Join party" }).click();
    await p.getByRole("button", { name: "I'm ready" }).click();
  }
  await expect(host.getByText("Everyone is ready.")).toBeVisible(); await snap(host, "party-lobby");
  await host.getByRole("button", { name: "Start the fun" }).click();
  const phase = (p: Page, v: string) => expect(p.getByTestId("party")).toHaveAttribute("data-phase", v, { timeout: 8000 });
  const answer = async (p: Page, mine: "a" | "b", guess: "a" | "b") => {
    await phase(p, "question");
    await p.locator(`[data-side=${mine}]`).click();
    await expect(p.getByText("Now guess")).toBeVisible();
    await p.locator(`[data-side=${guess}]`).click();
  };
  await answer(host, "a", "a"); await answer(ann, "a", "b");
  await expect(ann.getByText("Waiting for Raj.")).toBeVisible(); await phase(raj, "question");
  await raj.reload(); // reconnects into the same seat
  await answer(raj, "b", "a");
  await Promise.all([host, ann, raj].map((p) => phase(p, "reveal")));
  await expect(raj.getByText("You read the room. +100")).toBeVisible(); await host.waitForTimeout(700); await snap(raj, "party-reveal");
  for (const p of [host, ann, raj]) await noOverflow(p);

  await host.getByRole("button", { name: "Leave", exact: true }).click();
  await host.getByTestId("party").getByRole("button", { name: "Leave", exact: true }).click();
  await host.waitForURL("**/party");
  await ann.getByRole("button", { name: "Next question" }).click(); // Ann inherited hosting
  for (let i = 2; i <= 3; i++) { await answer(ann, "a", "a"); await answer(raj, "a", "a"); await phase(ann, "reveal"); await ann.getByRole("button", { name: /Next question|Final standings/ }).click(); }
  await phase(raj, "final"); await expect(raj.getByRole("heading", { level: 1 })).toContainText("Raj"); await snap(raj, "party-final");
  await ann.getByRole("button", { name: "Rematch" }).click(); await phase(raj, "lobby");
  expect(problems.filter((p) => !p.includes("403"))).toEqual([]);
});
