// General search and selected institutions show public figures.
// Typing in the institution filter lists institutions only.
import assert from "node:assert/strict";
import { webkit, chromium } from "playwright";
import { startServer } from "./udx_page.mjs";

async function run(type, viewport, name) {
  const server = await startServer();
  const browser = await type.launch();
  try {
    for (const mode of ["search", "institution"]) {
      const context = await browser.newContext({
        viewport,
        hasTouch: viewport.width < 500,
        isMobile: viewport.width < 500,
      });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("**/ultredex-share/public-figures.json", (r) => r.abort());
      await page.goto("http://127.0.0.1:" + server.port + "/?embed=1&rail=v5");
      await page.waitForFunction(() => document.body?.dataset.full === "1", null, { timeout: 30000 });
      if (mode === "search") {
        await page.locator("#q").click({ force: true });
        await page.locator("#q").fill("John Roberts");
        await page.waitForFunction(
          () => document.querySelector('#list li[data-id="pf:john-g-roberts-jr"]'),
          null,
          { timeout: 15000 },
        );
      } else {
        await page.locator("#instLbl").click({ force: true });
        await page.waitForTimeout(200);
        await page.locator("#dq").fill("");
        await page.locator("#dq").type("John Roberts", { delay: 12 });
        await page.waitForTimeout(1000);
        assert.equal(
          await page.locator('#list li[data-person="1"], #list li[data-id^="pf:"], #list li[data-id^="bioguide:"]').count(),
          0,
          name + " institution typing lists no people",
        );
        await page.locator("#dq").fill("");
        await page.locator("#dq").type("Supreme Court of the United States", { delay: 12 });
        const court = page.locator('#list li[data-id="pf-inst:supreme-court-of-the-united-states"]').first();
        await court.waitFor({ state: "attached", timeout: 15000 });
        await court.dispatchEvent("click");
        await page.waitForFunction(
          () => document.querySelectorAll('#list li[data-person="1"][data-id^="pf:"]').length === 9,
          null,
          { timeout: 15000 },
        );
        await page.waitForTimeout(500);
        assert.equal(await page.locator('#list li[data-person="1"][data-id^="pf:"]').count(), 9);
      }
      assert.deepEqual(errors, [], name + " page errors");
      await context.close();
    }
    console.log("PASS", name);
  } finally {
    await browser.close();
    await server.close();
  }
}

await run(webkit, { width: 390, height: 844 }, "webkit-390");
await run(webkit, { width: 320, height: 693 }, "webkit-320");
await run(chromium, { width: 1440, height: 900 }, "chromium-1440");
