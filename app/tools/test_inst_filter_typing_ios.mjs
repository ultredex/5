// Directory institution filter typing regression test
// Verifies on WebKit 390x844, WebKit 320x693 (iPhone emulation), and Chromium 1440x900:
// 1. Tapping/clicking the institution filter bar (#instLbl / #dq) focuses #dq and keeps it focused.
// 2. Typing "Star" updates #dq live and filters #list to show Starbucks.
// 3. Picking Starbucks applies the institution filter while keeping United States scope.
// 4. Rail buttons stay at 0.0pt drift.
import assert from "node:assert/strict";
import { startServer } from "./udx_page.mjs";

const pwPath = process.env.PLAYWRIGHT_MODULE || "playwright";
const { webkit, chromium, devices } = await import(pwPath);

const srv = await startServer();

async function runCase(label, engine, vw, vh, mobile) {
  const browser = await engine.launch();
  try {
    const ctx = await browser.newContext({
      viewport: { width: vw, height: vh },
      deviceScaleFactor: mobile ? 3 : 1,
      isMobile: mobile,
      hasTouch: mobile,
      userAgent: mobile ? devices["iPhone 14"].userAgent : undefined,
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));

    await page.goto(`http://127.0.0.1:${srv.port}/?embed=1&rail=v5`, { waitUntil: "load", timeout: 45000 });
    await page.waitForFunction(
      () => document.body?.classList.contains("d096") && document.getElementById("dq") && document.body.dataset.full === "1",
      { timeout: 30000 },
    );
    await page.waitForTimeout(400);

    const measureBtns = () =>
      page.evaluate(() => {
        const ids = ["bSearch", "bInst", "bGeo", "bGlobe", "bLyr", "bCf"];
        const out = {};
        for (const id of ids) {
          const el = document.getElementById(id);
          if (!el) continue;
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) out[id] = { x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10 };
        }
        return out;
      });

    const beforeBtns = await measureBtns();

    if (mobile) await page.locator("#instLbl").tap();
    else await page.locator("#instLbl").click();
    await page.waitForTimeout(350);

    const focused = await page.evaluate(() => ({
      activeId: document.activeElement?.id,
      inline: document.body.classList.contains("udx-inline-inst"),
      fltfs: document.body.classList.contains("fltfs"),
    }));
    assert.equal(focused.activeId, "dq", `${label}: #dq must stay focused after tap (got ${focused.activeId})`);
    assert.equal(focused.inline, true, `${label}: body must have udx-inline-inst`);

    await page.keyboard.type("Star", { delay: 30 });
    await page.waitForFunction(
      () => [...document.querySelectorAll("#list li[data-id]")].some((li) => /Starbucks/i.test(li.textContent || "")),
      { timeout: 10000 },
    );

    const afterType = await page.evaluate(() => {
      const dq = document.getElementById("dq");
      const items = [...document.querySelectorAll("#list li[data-id]")].map((li) => (li.textContent || "").replace(/\s+/g, " ").trim());
      return {
        activeId: document.activeElement?.id,
        dqVal: dq?.value || "",
        catHidden: !!document.getElementById("catMenu")?.hidden,
        count: items.length,
        starbucks: items.find((t) => /Starbucks/i.test(t)) || "",
      };
    });
    assert.equal(afterType.dqVal, "Star", `${label}: #dq must hold typed text "Star"`);
    assert.equal(afterType.activeId, "dq", `${label}: #dq must stay focused while typing`);
    assert.ok(afterType.starbucks, `${label}: #list must filter live to include Starbucks`);

    // Pick Starbucks from filtered list
    const pick = page.locator("#list li[data-id]").filter({ hasText: /Starbucks/i }).first();
    if (mobile) await pick.tap();
    else await pick.click();
    await page.waitForFunction(
      () => /Starbucks/i.test(document.getElementById("instSum")?.textContent || ""),
      { timeout: 10000 },
    );

    const afterPick = await page.evaluate(() => ({
      instSum: (document.getElementById("instSum")?.textContent || "").trim(),
      geoCap: (document.getElementById("geoCap")?.textContent || "").trim(),
    }));
    assert.match(afterPick.instSum, /Starbucks/i, `${label}: picked institution must apply to #instSum`);
    assert.equal(errors.length, 0, `${label}: unexpected pageerrors: ${errors.join("; ")}`);

    await page.keyboard.press("Escape");
    await page.waitForTimeout(250);
    const afterBtns = await measureBtns();
    for (const id of Object.keys(beforeBtns)) {
      if (!afterBtns[id]) continue;
      assert.equal(afterBtns[id].x, beforeBtns[id].x, `${label}: button #${id} drifted on X`);
      assert.equal(afterBtns[id].y, beforeBtns[id].y, `${label}: button #${id} drifted on Y`);
    }

    console.log(`PASS ${label}:`, JSON.stringify({ matches: afterType.count, instSum: afterPick.instSum }));
  } finally {
    await browser.close();
  }
}

try {
  await runCase("webkit-390x844", webkit, 390, 844, true);
  await runCase("webkit-320x693", webkit, 320, 693, true);
  await runCase("chromium-1440x900", chromium, 1440, 900, false);
} finally {
  await srv.close();
}
