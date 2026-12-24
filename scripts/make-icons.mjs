// Renders the app icons from the brand mark. Run after changing the mark: npm run icons
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
mkdirSync("public/icons", { recursive: true });
const mark = `<path d="M22 2h20v16H22z" fill="#F6F4EE" stroke="#171717" stroke-width="4"/><path d="M6 12h52v50H6z" fill="#F6F4EE" stroke="#171717" stroke-width="4"/><circle cx="32" cy="38" r="16" fill="#FFCE32" stroke="#171717" stroke-width="4"/><path d="M32 27v11l5.500 9" fill="none" stroke="#F45050" stroke-width="4"/>`;
const browser = await chromium.launch();
for (const [file, size, pad] of [["public/icons/icon-192.png", 192, 8], ["public/icons/icon-512.png", 512, 8], ["public/icons/maskable-512.png", 512, 18], ["src/app/apple-icon.png", 180, 10], ["src/app/icon.png", 48, 2]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  const v = 64 + pad * 2;
  await page.setContent(`<style>body{margin:0}</style><svg width="${size}" height="${size}" viewBox="${-pad} ${-pad} ${v} ${v}" style="display:block"><rect x="${-pad}" y="${-pad}" width="${v}" height="${v}" fill="#FFCE32"/>${mark}</svg>`);
  await page.screenshot({ path: file });
  await page.close();
}
await browser.close();
