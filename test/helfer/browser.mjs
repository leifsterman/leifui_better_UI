// Browser für die Tests: startet wie LeifUI selbst (LEIFUI_BROWSER, Playwright-Chromium, Chrome, Edge).
// Ohne Browser werden Browsertests übersprungen. Mit LEIFUI_BROWSERTESTS=pflicht (CI) ist das ein Fehler.
import { browserStarten } from "../../src/browser-start.mjs";

async function finden() {
  try {
    const { chromium } = await import("@playwright/test");
    const launch = (o) => browserStarten(chromium, o, { zuerst: "playwright" });
    await (await launch()).close();
    return { launch };
  } catch (e) {
    if (process.env.LEIFUI_BROWSERTESTS === "pflicht") throw e;
    return null;
  }
}
export const chromium = await finden();
export const skip = !chromium && "kein Browser gefunden (npx playwright install chromium)";
