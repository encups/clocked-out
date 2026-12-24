import type { Page } from "@playwright/test";
import { expect, noOverflow, test } from "./helpers";

const SHOTS = process.env.E2E_SHOTS;
const SIZES = { phone: { width: 375, height: 667 }, desktop: { width: 1440, height: 900 } };
const snap = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
const score = async (page: Page, timeout = 5000) => {
  await page.getByTestId("final-score").waitFor({ timeout });
  return Number(await page.getByTestId("final-score").textContent());
};
const begin = async (page: Page, id: string) => { await page.goto(`/play/${id}`); await page.getByRole("button", { name: "Start practice" }).click(); };

for (const [device, viewport] of Object.entries(SIZES)) {
  test.describe(device, () => {
    test.use({ viewport, hasTouch: device === "phone" });

    test("Inbox Zero: following the printed rules scores well", async ({ page }) => {
      test.setTimeout(80_000);
      await begin(page, "inbox-zero");
      await page.getByTestId("inbox-surface").waitFor();
      await noOverflow(page);
      const until = Date.now() + 61_000;
      for (let i = 0; Date.now() < until; i++) {
        const subject = page.getByTestId("subject").last();
        if (!(await subject.isVisible().catch(() => false))) break;
        const [text, from] = [await subject.textContent(), await page.locator("article p").last().textContent()].map((s) => s ?? "");
        const folder = !from.endsWith("@work.biz") ? "junk" : /\d:\d\d (AM|PM)|noon/.test(text) ? "meetings" : from === "hr@work.biz" ? "hr" : "action";
        if (i === 6) await snap(page, `inbox-${device}`);
        if (device === "phone") await page.locator(`[data-folder=${folder}]`).tap({ timeout: 1000 }).catch(() => {});
        else await page.keyboard.press({ junk: "1", meetings: "2", hr: "3", action: "4" }[folder]!);
        await page.waitForTimeout(1300);
      }
      expect(await score(page)).toBeGreaterThanOrEqual(90);
    });

    test("Mandatory Training: sequences can be watched, repeated and failed", async ({ page }) => {
      await begin(page, "mandatory-training");
      const surface = page.getByTestId("training-surface");
      await surface.waitFor();
      await noOverflow(page);
      const seq = await page.evaluate(() => new Promise<number[]>((ok) => {
        const el = document.querySelector("[data-testid=training-surface]")!, seen: number[] = [];
        let was = "";
        new MutationObserver((_, o) => {
          const lit = el.getAttribute("data-lit")!;
          if (lit !== was && lit) seen.push(Number(lit));
          was = lit;
          if (el.getAttribute("data-mode") === "repeat") { o.disconnect(); ok(seen); }
        }).observe(el, { attributes: true });
      }));
      expect(seq).toHaveLength(3);
      for (const s of seq) { await page.locator(`[data-symbol="${s}"]`).click(); await page.waitForTimeout(160); }
      await expect(surface).toHaveAttribute("data-mode", "right");
      await snap(page, `training-${device}`);
      for (let i = 0; i < 3; i++) {
        await expect(surface).toHaveAttribute("data-mode", "repeat", { timeout: 9000 });
        await page.locator(`[data-symbol="${(seq[0] + 1) % 6}"]`).click();
      }
      expect(await score(page)).toBe(2); // one module of twelve, minus two mistakes
    });

    test("Paper Trail: every folder can be solved by dragging", async ({ page }) => {
      await begin(page, "paper-trail");
      await page.getByTestId("paper-surface").waitFor();
      await noOverflow(page);
      for (let folder = 1; folder <= 3; folder++) {
        await page.getByText(`Folder ${folder} of 3`).waitFor();
        const ends = await page.locator("[data-end]").evaluateAll((els) => els.map((e) => [Number(e.getAttribute("data-pair")), Number(e.getAttribute("data-end"))]));
        const size = folder + 4, answer = solve(size, ends)!;
        expect(answer).toBeTruthy();
        const box = (await page.locator("[role=application]").boundingBox())!;
        const at = (c: number) => [box.x + ((c % size) + 0.5) * (box.width / size), box.y + (Math.floor(c / size) + 0.5) * (box.height / size)] as const;
        for (const [i, path] of answer.entries()) {
          await page.mouse.move(...at(path[0])); await page.mouse.down();
          for (const c of path.slice(1)) await page.mouse.move(...at(c), { steps: 2 });
          await page.waitForTimeout(80);
          await page.mouse.up();
          if (folder === 3 && i === 4) await snap(page, `paper-${device}`);
        }
      }
      expect(await score(page)).toBeGreaterThanOrEqual(97);
    });

    test("Trashketball: throws fly, score, and stop at the buzzer", async ({ page }) => {
      test.setTimeout(90_000);
      await begin(page, "trashketball");
      const surface = page.getByTestId("trash-surface");
      await surface.waitFor();
      await noOverflow(page);
      const k = Math.min(viewport.width / 900, (viewport.height - 56) / 1100), cx = viewport.width / 2, cy = viewport.height * 0.6;
      const until = Date.now() + 61_500;
      for (let i = 0; Date.now() < until; i++) {
        const pull = [-(45 + (i % 9) * 6) * k, 285 * k];
        await page.mouse.move(cx, cy); await page.mouse.down();
        await page.mouse.move(cx + pull[0], cy + pull[1], { steps: 4 });
        if (i === 2) await snap(page, `trash-${device}`);
        await page.mouse.up();
        await page.waitForTimeout(1500);
        if (i === 0) await expect(surface).toContainText(/Counts|Nothing|Missed/, { timeout: 4000 });
      }
      expect(await score(page, 9000)).toBeGreaterThan(0);
    });
  });
}

test("practice pauses, resumes, and leaves nothing running afterwards", async ({ page }) => {
  await page.addInitScript(() => {
    const live = { frames: new Set<number>(), keys: 0 };
    const raf = window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) => { const id = raf((t) => { live.frames.delete(id); f(t); }); live.frames.add(id); return id; };
    window.cancelAnimationFrame = (id) => { live.frames.delete(id); caf(id); };
    const add = window.addEventListener.bind(window), rem = window.removeEventListener.bind(window);
    window.addEventListener = ((t: string, ...a: [EventListener]) => { if (t === "keydown") live.keys++; add(t, ...a); }) as typeof window.addEventListener;
    window.removeEventListener = ((t: string, ...a: [EventListener]) => { if (t === "keydown") live.keys--; rem(t, ...a); }) as typeof window.removeEventListener;
    Object.assign(window, { __live: () => ({ frames: live.frames.size, keys: live.keys }) });
  });
  const live = () => page.evaluate(() => (window as unknown as { __live(): { frames: number; keys: number } }).__live());
  await page.goto("/arcade");
  await page.waitForTimeout(400);
  const before = (await live()).keys;
  for (const name of ["Punch In", "Inbox Zero", "Mandatory Training", "Paper Trail", "Trashketball"]) {
    await page.getByRole("link", { name: `Practice ${name}` }).click();
    await page.getByRole("button", { name: "Start practice" }).click();
    await page.getByRole("button", { name: "Pause" }).click({ timeout: 8000 });
    await expect(page.getByRole("heading", { name: "On break" })).toBeVisible();
    await page.getByRole("button", { name: "Back to work" }).click();
    await page.waitForTimeout(200);
    expect((await live()).frames, name).toBeGreaterThan(0);
    await page.getByRole("link", { name: "Leave and go to Arcade" }).click();
    await page.getByRole("heading", { name: "The Breakroom" }).waitFor();
    await expect.poll(live, { message: `${name} cleaned up` }).toEqual({ frames: 0, keys: before });
  }
});

/** Plain backtracking: shortest routes first, giving up on dead ends early. */
function solve(size: number, ends: number[][]): number[][] | null {
  const pairs: number[][] = [];
  for (const [p, c] of ends) (pairs[p] ??= []).push(c);
  const used = new Set(pairs.flat());
  const near = (c: number) => [c - size, c + size, c % size ? c - 1 : -1, c % size < size - 1 ? c + 1 : -1].filter((x) => x >= 0 && x < size * size);
  const reach = (a: number, b: number) => {
    const seen = new Set([a]), q = [a];
    while (q.length) for (const m of near(q.shift()!)) { if (m === b) return true; if (!used.has(m) && !seen.has(m)) { seen.add(m); q.push(m); } }
    return false;
  };
  const out: number[][] = [];
  const next = (p: number): boolean => {
    if (p === pairs.length) return true;
    if (!pairs.slice(p).every(([a, b]) => reach(a, b))) return false;
    const [a, b] = pairs[p];
    const walk = (path: number[], left: number): boolean => {
      const tip = path[path.length - 1];
      if (near(tip).includes(b)) { out[p] = [...path, b]; return next(p + 1); }
      if (left <= 1) return false;
      for (const m of near(tip)) if (!used.has(m)) { used.add(m); if (walk([...path, m], left - 1)) return true; used.delete(m); }
      return false;
    };
    for (let len = 2; len <= size * 3; len++) if (walk([a], len)) return true;
    return false;
  };
  return next(0) ? out : null;
}
