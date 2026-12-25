// Institution menu stacks All → category → parent → subsidiary → location.
// Ancestor rows step back. Inline typing, #bCf, and embed alignment stay intact.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
const css = readFileSync(join(here, "../public/app.css"), "utf8");
const html = readFileSync(join(here, "../public/index.html"), "utf8");

assert.equal(app.includes("udx:constituent-ready"), true, "constituent-ready message missing");
assert.equal(app.includes("ownsButton"), true, "ownsButton missing");
assert.equal(app.includes("Official results stay unchanged"), false);
assert.equal(app.includes("hosted polls"), false);
assert.equal(css.includes("Official results stay unchanged"), false);
assert.equal(html.includes("Official results stay unchanged"), false);
assert.equal(css.includes("hosted polls"), false);
assert.match(css, /html\.udx-embed body\.d096:not\(\.srchfs\) #barSearch[\s\S]*height: calc\(49px \+ var\(--sat\)\) !important/);
assert.match(css, /html\.udx-embed body\.d096:not\(\.listv\) #barGeo[\s\S]*top: calc\(var\(--sat\) \+ 56px\) !important/);
assert.match(css, /html\.udx-embed body\.d096\.d096 #bInst:is\(\.on, :not\(\.on\), :hover, :active, :focus, :focus-visible\) \{\s*top: calc\(var\(--sat\) \+ 57px\) !important/);
assert.equal(css.includes("73px"), false, "73px rule returned");
assert.equal(app.includes("73px"), false, "73px rule returned in app.js");

const server = await startServer();
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/opt/google/chrome/chrome",
  args: ["--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
});

async function boot(page, embed) {
  await page.goto(`http://127.0.0.1:${server.port}/${embed ? "?embed=1" : ""}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => document.body?.dataset.full === "1" && document.getElementById("iq") && window.__udxSetParent, null, { timeout: 40000 });
  await page.evaluate(() => {
    document.getElementById("navDir")?.click();
    const g = document.getElementById("bGlobe");
    if (g && !g.classList.contains("on")) g.click();
  });
  await page.waitForTimeout(250);
}

async function stack(page) {
  return page.evaluate(() => ({
    hier: [...document.querySelectorAll("#instHier .udx-anc[data-step][data-step]")].map((el) => (el.textContent || "").trim()),
    self: ((document.querySelector("#instHier [data-self]") || {}).textContent || "").replace(/\s*·\s*All locations\s*$/, "").trim(),
    names: [...document.querySelectorAll("#list li[data-id] .nm")].map((el) => (el.textContent || "").trim()),
    locN: document.querySelectorAll("#locList .lrow").length,
    loc0: ((document.querySelector("#locList .lrow .nm") || {}).textContent || "").trim(),
    fltfs: document.body.classList.contains("fltfs"),
    people: [...document.querySelectorAll("#catMenu .mi")].some((el) => /^People\b/.test((el.innerText || "").trim())),
  }));
}

async function drill(view, embed) {
  const label = `${view.w}x${view.h} ${embed ? "embed" : "standalone"}`;
  const page = await browser.newPage({
    viewport: { width: view.w, height: view.h },
    isMobile: view.w < 500,
    hasTouch: view.w < 500,
  });
  const messages = [];
  let frame = page;
  try {
    if (embed) {
      await page.exposeFunction("udxNoteMessage", (data) => { messages.push(data); });
      await page.setContent(`<!doctype html><html><body style="margin:0">
        <iframe id="slot" src="http://127.0.0.1:${server.port}/?embed=1" style="position:absolute;inset:0;width:100%;height:100%;border:0"></iframe>
        <script>
          window.addEventListener("message", (ev) => {
            if (ev.data && ev.data.type === "udx:constituent-ready") window.udxNoteMessage(ev.data);
          });
        </script>
      </body></html>`);
      const handle = await page.waitForSelector("#slot");
      frame = await handle.contentFrame();
      await frame.waitForFunction(() => document.body?.dataset.full === "1" && document.getElementById("iq") && window.__udxSetParent, null, { timeout: 40000 });
      await frame.evaluate(() => {
        document.getElementById("navDir")?.click();
        const g = document.getElementById("bGlobe");
        if (g && !g.classList.contains("on")) g.click();
      });
      await frame.waitForTimeout(250);
    } else {
      await boot(page, false);
    }
    const ui = frame;

    await ui.locator("#iq").click({ force: true });
    await ui.waitForFunction(() => document.activeElement?.id === "iq" && document.getElementById("iq").value === "", null, { timeout: 5000 });
    await ui.waitForFunction(() => [...document.querySelectorAll("#catMenu .mi")].some((el) => /^All\b/.test((el.innerText || "").trim())), null, { timeout: 5000 });
    const top = await stack(ui);
    assert.equal(top.people, false, label + " People leaked into the Institution menu");

    await ui.evaluate(() => document.querySelector('#catMenu .mi[data-a="fam:company"]')?.click());
    await ui.waitForFunction(() => [...document.querySelectorAll("#instHier .udx-anc[data-step]")].map((el) => el.textContent.trim()).join("|") === "All|Companies", null, { timeout: 15000 });
    const companies = await stack(ui);
    assert.equal(companies.fltfs, true, label + " Companies closed the menu");
    assert.ok(companies.names.includes("Starbucks"), label + " Companies list " + companies.names.slice(0, 5).join(","));

    await ui.evaluate(() => window.__udxSetParent("wikidata:Q1141173"));
    await ui.waitForFunction(() => [...document.querySelectorAll("#instHier .udx-anc[data-step]")].map((el) => el.textContent.trim()).includes("Marriott"), null, { timeout: 8000 });
    await ui.waitForFunction(() => [...document.querySelectorAll("#list li[data-id] .nm")].some((el) => (el.textContent || "").trim() === "Courtyard by Marriott"), null, { timeout: 8000 });
    const parent = await stack(ui);
    assert.deepEqual(parent.hier, ["All", "Companies", "Marriott"], label + " parent stack " + JSON.stringify(parent.hier));
    assert.equal(parent.self, "Marriott", label + " parent self option missing");
    assert.ok(parent.names.includes("Courtyard by Marriott"), label + " subsidiaries missing");

    await ui.evaluate(() => document.querySelector('#list li[data-id="wikidata:Q1053170"]')?.click());
    await ui.waitForFunction(() => {
      const rows = [...document.querySelectorAll("#locList .lrow")];
      const name = ((rows[0] && (rows[0].querySelector(".nm") || rows[0]).textContent) || "").trim();
      return rows.length > 0 && name && !/Loading/i.test(name);
    }, null, { timeout: 15000 });
    const sub = await stack(ui);
    assert.deepEqual(sub.hier, ["All", "Companies", "Marriott", "Courtyard by Marriott"], label + " subsidiary stack " + JSON.stringify(sub.hier));
    assert.ok(sub.locN > 0, label + " subsidiary locations missing");

    const locName = sub.loc0;
    await ui.evaluate(() => document.querySelector("#locList .lrow")?.click());
    await ui.waitForFunction((name) => [...document.querySelectorAll("#instHier .udx-anc[data-step]")].map((el) => el.textContent.trim()).includes(name), locName, { timeout: 5000 });
    const loc = await stack(ui);
    assert.deepEqual(loc.hier, ["All", "Companies", "Marriott", "Courtyard by Marriott", locName], label + " location stack " + JSON.stringify(loc.hier));
    assert.equal(loc.fltfs, true, label + " location pick closed the stacked menu");

    await ui.evaluate(() => document.querySelector('#instHier [data-id="wikidata:Q1141173"]')?.click());
    await ui.waitForFunction(() => [...document.querySelectorAll("#instHier .udx-anc[data-step]")].map((el) => el.textContent.trim()).join("|") === "All|Companies|Marriott", null, { timeout: 8000 });
    const backParent = await stack(ui);
    assert.ok(backParent.names.includes("Courtyard by Marriott"), label + " tapping Marriott did not restore subsidiaries");

    await ui.evaluate(() => document.querySelector('#instHier [data-step="fam"]')?.click());
    await ui.waitForFunction(() => [...document.querySelectorAll("#instHier .udx-anc[data-step]")].map((el) => el.textContent.trim()).join("|") === "All|Companies", null, { timeout: 15000 });

    await ui.evaluate(() => document.querySelector('#instHier [data-step="all"]')?.click());
    await ui.waitForFunction(() => (document.querySelector("#vtitle .udxBarLab")?.textContent || "").trim() === "All" && !document.body.classList.contains("fltfs"), null, { timeout: 8000 });

    await ui.locator("#iq").click({ force: true });
    await ui.waitForFunction(() => document.activeElement?.id === "iq" && document.getElementById("iq").value === "", null, { timeout: 5000 });
    await ui.locator("#iq").pressSequentially("Marriott", { delay: 15 });
    await ui.waitForFunction(() => [...document.querySelectorAll("#list li[data-id] .nm")].some((el) => (el.textContent || "").trim() === "Courtyard by Marriott"), null, { timeout: 8000 });
    await ui.evaluate(() => document.querySelector('#list li[data-id="wikidata:Q1053170"]')?.click());
    await ui.waitForFunction(() => {
      const hier = [...document.querySelectorAll("#instHier .udx-anc[data-step]")].map((el) => el.textContent.trim());
      return hier.includes("Marriott") && hier.includes("Courtyard by Marriott") && document.querySelectorAll("#locList .lrow").length > 0;
    }, null, { timeout: 15000 });
    const typed = await stack(ui);
    assert.deepEqual(typed.hier.slice(0, 4), ["All", "Companies", "Marriott", "Courtyard by Marriott"], label + " typed stack " + JSON.stringify(typed.hier));

    await ui.locator("#iq").press("Escape");
    await ui.waitForFunction(() => /Courtyard by Marriott/.test(document.querySelector("#vtitle .udxBarLab")?.textContent || ""), null, { timeout: 8000 });
    await ui.locator("#iq").click({ force: true });
    await ui.waitForFunction(() => document.activeElement?.id === "iq" && document.getElementById("iq").value === "", null, { timeout: 4000 });
    await ui.locator("#iq").press("Escape");
    await ui.waitForFunction(() => /Courtyard by Marriott/.test(document.querySelector("#vtitle .udxBarLab")?.textContent || "") && !document.body.classList.contains("udx-iq-on"), null, { timeout: 8000 });

    const cf = await ui.evaluate(() => {
      const btn = document.getElementById("bCf");
      return { present: !!btn, text: document.body.innerText };
    });
    assert.equal(cf.present, true, label + " #bCf missing");
    assert.equal(cf.text.includes("Official results stay unchanged"), false, label + " disclaimer");
    assert.equal(cf.text.includes("hosted polls"), false, label + " hosted polls");
    await ui.evaluate(() => {
      if (document.body.classList.contains("fltfs")) document.getElementById("bInst")?.click();
    });
    await ui.waitForTimeout(200);
    await ui.evaluate(() => document.getElementById("bCf")?.click());
    await ui.waitForFunction(() => document.getElementById("cfRow") && !document.getElementById("cfRow").hidden, null, { timeout: 4000 });
    await ui.evaluate(() => document.querySelector('#cfRow .lbtn[data-k="company"]')?.click());
    await ui.waitForFunction(() => document.getElementById("bCf")?.classList.contains("on"), null, { timeout: 8000 });

    if (embed) {
      await page.waitForTimeout(200);
      assert.equal(messages.some((m) => m && m.type === "udx:constituent-ready" && m.ownsButton === true), true, label + " constituent-ready missing " + JSON.stringify(messages));
    }

    const metrics = await ui.evaluate(() => {
      const box = (id) => {
        const r = document.getElementById(id).getBoundingClientRect();
        return { y: Math.round(r.y), h: Math.round(r.height) };
      };
      return { search: box("barSearch"), geo: box("barGeo"), inst: box("bInst") };
    });
    if (embed) {
      assert.equal(metrics.search.h, 49, label + " embed search height " + JSON.stringify(metrics.search));
      assert.equal(metrics.geo.y, 56, label + " embed geo top " + JSON.stringify(metrics.geo));
      assert.equal(metrics.inst.y, 57, label + " embed inst top " + JSON.stringify(metrics.inst));
    }
    console.log(label + ": stacked " + loc.hier.join(" → "));
  } finally {
    await page.close();
  }
}

try {
  for (const view of [{ w: 390, h: 844 }, { w: 1280, h: 900 }]) {
    await drill(view, false);
    await drill(view, true);
  }
  console.log("institution hierarchy stack ok");
} finally {
  await browser.close();
  await server.close();
}
