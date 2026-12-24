// dex349: embed Directory #dq must tell the parent what the person typed.
// Chromium 1280x800 and WebKit 393x852. Local parent page, 127.0.0.1 only.
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import { ensureLocalBoot } from "./minify_boot.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "../public");
const ORIGIN = process.env.UDX_ORIGIN || "https://ultredex.ultredex.workers.dev";
const CACHE = process.env.UDX_SNAP_CACHE || join(tmpdir(), "udx-snap-cache");
mkdirSync(CACHE, { recursive: true });

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".pmtiles": "application/octet-stream",
};

const PARENT_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><title>embed parent</title></head>
<body>
<iframe id="app" referrerpolicy="no-referrer" style="width:100%;height:100vh;border:0"></iframe>
<script>
  window.__msgs = [];
  window.addEventListener("message", (event) => {
    window.__msgs.push({ origin: event.origin, data: event.data, fromParent: event.source === window });
  });
  const src = new URLSearchParams(location.search).get("src") || "/?embed=1";
  document.getElementById("app").src = src;
</script>
</body></html>`;

function typeOf(file) {
  const dot = file.lastIndexOf(".");
  return TYPES[file.slice(dot)] || "application/octet-stream";
}

async function cachedSnap(path, search) {
  const key = (path + search).replace(/[^a-zA-Z0-9._-]+/g, "_");
  const file = join(CACHE, key);
  if (existsSync(file) && statSync(file).isFile()) return readFileSync(file);
  const upstream = await fetch(ORIGIN + path + search, { signal: AbortSignal.timeout(20000) });
  const buf = Buffer.from(await upstream.arrayBuffer());
  if (upstream.ok) writeFileSync(file, buf);
  return { status: upstream.status, buf, type: upstream.headers.get("content-type") };
}

function startServer() {
  const bad = [];
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://127.0.0.1");
      if (url.pathname === "/__embed_parent.html") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" });
        res.end(PARENT_HTML);
        return;
      }
      if (url.pathname.startsWith("/snap/") || url.pathname === "/valid-to.json") {
        const hit = await cachedSnap(url.pathname, url.search);
        const buf = Buffer.isBuffer(hit) ? hit : hit.buf;
        const status = Buffer.isBuffer(hit) ? 200 : hit.status;
        if (status >= 400) bad.push(status + " " + url.pathname);
        res.writeHead(status, { "content-type": "application/octet-stream", "cache-control": "no-cache" });
        res.end(buf);
        return;
      }
      const path = decodeURIComponent(url.pathname);
      let rel = path === "/" ? "index.html" : path.replace(/^\/+/, "");
      if (/^app\.dex\d+\.[0-9a-f]{32}\.js$/.test(rel) && !existsSync(join(pub, rel))) rel = "app.js";
      const file = normalize(join(pub, rel));
      if (file.startsWith(pub) && existsSync(file) && statSync(file).isFile()) {
        res.writeHead(200, { "content-type": typeOf(file), "cache-control": "no-cache" });
        createReadStream(file).pipe(res);
        return;
      }
      const hit = await cachedSnap(path, url.search);
      const buf = Buffer.isBuffer(hit) ? hit : hit.buf;
      const status = Buffer.isBuffer(hit) ? 200 : hit.status;
      if (status >= 400) bad.push(status + " " + path);
      res.writeHead(status, { "content-type": typeOf(path), "cache-control": "no-cache" });
      res.end(buf);
    } catch (err) {
      bad.push("502 " + req.url);
      res.writeHead(502);
      res.end(String(err && err.message || err));
    }
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      resolve({
        port: server.address().port,
        bad,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function searchMsgs(msgs) {
  return (msgs || []).map((m) => m.data).filter((d) => d && d.v === 1 && d.type === "unisearch");
}

function appFrame(page) {
  return page.frameLocator("#app");
}

async function waitFrameReady(page) {
  await appFrame(page).locator("#dq").waitFor({ state: "attached", timeout: 25000 });
  await appFrame(page).locator("body[data-ready='1']").waitFor({ timeout: 25000 });
}

async function frameEval(page, fn, arg) {
  const frame = page.frames().find((f) => f !== page.mainFrame() && /embed=1/.test(f.url()));
  if (!frame) throw new Error("embed frame missing");
  return frame.evaluate(fn, arg);
}

async function snap(page) {
  return frameEval(page, () => {
    const dq = document.getElementById("dq");
    return {
      dq: dq ? dq.value : "",
      q: (document.getElementById("q") || {}).value || "",
      active: document.activeElement && document.activeElement.id,
      fltfs: document.body.classList.contains("fltfs"),
      search: location.search,
      href: location.href,
      list: [...document.querySelectorAll("#list li[data-id]")].slice(0, 8).map((li) => (li.innerText || "").replace(/\s+/g, " ").trim()),
      storage: (() => {
        try { return JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }); }
        catch (e) { return ""; }
      })(),
    };
  });
}

async function typeDq(page, text) {
  await frameEval(page, () => {
    document.getElementById("instLbl").click();
    document.getElementById("dq").focus();
  });
  const dq = appFrame(page).locator("#dq");
  await dq.fill("");
  if (text) await dq.pressSequentially(text, { delay: 15 });
  await appFrame(page).locator("#dq").waitFor({ timeout: 5000 });
  const started = Date.now();
  while (Date.now() - started < 5000) {
    if ((await dq.inputValue()) === text) return;
    await sleep(40);
  }
  throw new Error("dq value " + (await dq.inputValue()) + " != " + text);
}

async function parentSend(page, msg, targetOrigin) {
  await page.evaluate(({ payload, target }) => {
    document.getElementById("app").contentWindow.postMessage(payload, target || location.origin);
  }, { payload: msg, target: targetOrigin || "" });
}

async function parentMsgs(page) {
  return page.evaluate(() => window.__msgs || []);
}

async function waitSearch(page, pred, label) {
  const started = Date.now();
  let last = [];
  while (Date.now() - started < 4000) {
    last = searchMsgs(await parentMsgs(page));
    if (pred(last)) return last;
    await sleep(40);
  }
  throw new Error(label + " " + JSON.stringify(last));
}

async function openParent(browser, base, viewport) {
  const page = await browser.newPage({ viewport });
  page.setDefaultTimeout(30000);
  await page.goto(base + "/__embed_parent.html?src=" + encodeURIComponent("/?embed=1"), { waitUntil: "domcontentloaded" });
  await waitFrameReady(page);
  return page;
}

async function exercise(browserType, name, viewport, launchOpts = {}) {
  const server = await startServer();
  const browser = await browserType.launch(launchOpts);
  const base = `http://127.0.0.1:${server.port}`;
  const errors = [];
  try {
    // Typing is posted after the parent speaks.
    {
      const page = await openParent(browser, base, viewport);
      page.on("pageerror", (err) => errors.push(name + " type " + err.message));
      await parentSend(page, { v: 1, type: "getState" });
      await sleep(80);
      await typeDq(page, "starbucks");
      const posted = await waitSearch(page, (rows) => rows.some((d) => (d.payload && d.payload.q) === "starbucks" || d.q === "starbucks"), name + " typing");
      const last = posted[posted.length - 1];
      assert.equal(last.v, 1);
      assert.equal(last.type, "unisearch");
      assert.equal((last.payload && last.payload.q) || last.q, "starbucks");
      const typed = await snap(page);
      assert.equal(typed.dq, "starbucks");
      assert.equal(typed.search.includes("starbucks"), false, name + " typed text stayed out of the URL");
      assert.equal(/starbucks/i.test(typed.storage), false, name + " typed text stayed out of storage");
      await page.close();
    }

    // Clearing posts immediately.
    {
      const page = await openParent(browser, base, viewport);
      await parentSend(page, { v: 1, type: "getState" });
      await typeDq(page, "maine");
      await waitSearch(page, (rows) => rows.some((d) => ((d.payload && d.payload.q) || d.q) === "maine"), name + " typed maine");
      const beforeClear = searchMsgs(await parentMsgs(page)).length;
      await page.frameLocator("#app").locator("#dq").fill("");
      const cleared = await waitSearch(page, (rows) => rows.length > beforeClear && (((rows[rows.length - 1].payload && rows[rows.length - 1].payload.q) || rows[rows.length - 1].q) === ""), name + " clear");
      assert.equal(((cleared[cleared.length - 1].payload && cleared[cleared.length - 1].payload.q) || cleared[cleared.length - 1].q), "");
      assert.equal((await snap(page)).dq, "");
      await page.close();
    }

    // Restore appears in #dq, matches typed results, and does not take focus.
    {
      const typedPage = await openParent(browser, base, viewport);
      await parentSend(typedPage, { v: 1, type: "getState" });
      await typeDq(typedPage, "starbucks");
      {
        const started = Date.now();
        let ready = false;
        while (Date.now() - started < 8000) {
          const now = await snap(typedPage);
          if (now.list.some((row) => /Starbucks/.test(row))) { ready = true; break; }
          await sleep(40);
        }
        if (!ready) throw new Error(name + " typed results did not settle");
      }
      const typedSnap = await snap(typedPage);
      await typedPage.close();

      const page = await openParent(browser, base, viewport);
      await parentSend(page, { v: 1, type: "unisearch", payload: { q: "starbucks" } });
      await appFrame(page).locator("#dq").waitFor({ timeout: 8000 });
      {
        const started = Date.now();
        let ok = false;
        while (Date.now() - started < 8000) {
          const now = await snap(page);
          if (now.dq === "starbucks" && now.list.some((row) => /Starbucks/.test(row))) { ok = true; break; }
          await sleep(40);
        }
        if (!ok) throw new Error(name + " restore did not show starbucks results");
      }
      await sleep(80);
      const restored = await snap(page);
      assert.equal(restored.dq, "starbucks", name + " restore writes #dq");
      assert.notEqual(restored.active, "dq", name + " restore does not focus #dq");
      const directoryName = (row) => row.replace(/\s·\s[\d,]+(?: locations?| in .+ · [\d,]+ total)$/, "");
      assert.deepEqual(restored.list.map(directoryName), typedSnap.list.map(directoryName), name + " restore matches typed results");
      const echoed = searchMsgs(await parentMsgs(page));
      assert.equal(echoed.length, 0, name + " restore is not echoed " + JSON.stringify(echoed));

      await parentSend(page, { v: 1, type: "unisearch", payload: { q: "starbucks" } });
      await sleep(200);
      assert.equal(searchMsgs(await parentMsgs(page)).length, 0, name + " second restore still silent");

      await typeDq(page, "maine");
      await parentSend(page, { v: 1, type: "unisearch", payload: { q: "starbucks" } });
      await sleep(200);
      assert.equal((await snap(page)).dq, "maine", name + " restore does not overwrite typing");

      await parentSend(page, { v: 1, type: "unisearch", payload: { q: "" } });
      await sleep(150);
      assert.equal((await snap(page)).dq, "maine", name + " empty restore does not overwrite typing");
      await page.close();
    }

    // Empty restore clears an untouched box.
    {
      const page = await openParent(browser, base, viewport);
      await parentSend(page, { v: 1, type: "unisearch", payload: { q: "maine" } });
      {
        const started = Date.now();
        while (Date.now() - started < 8000 && (await snap(page)).dq !== "maine") await sleep(40);
        assert.equal((await snap(page)).dq, "maine", name + " restore maine");
      }
      await parentSend(page, { v: 1, type: "unisearch", payload: { q: "" } });
      {
        const started = Date.now();
        while (Date.now() - started < 5000 && (await snap(page)).dq !== "") await sleep(40);
        assert.equal((await snap(page)).dq, "", name + " empty restore clears");
      }
      assert.equal(searchMsgs(await parentMsgs(page)).length, 0, name + " empty restore is not echoed");
      await page.close();
    }

    // Disallowed origin is ignored.
    {
      const evil = await startServer();
      const evilBase = `http://evil.example:${evil.port}`;
      const page = await browser.newPage({ viewport });
      await page.goto(evilBase + "/__embed_parent.html?src=" + encodeURIComponent(base + "/?embed=1"), { waitUntil: "domcontentloaded" });
      await waitFrameReady(page);
      await parentSend(page, { v: 1, type: "getState" }, base);
      await typeDq(page, "starbucks");
      await sleep(300);
      assert.equal(searchMsgs(await parentMsgs(page)).length, 0, name + " disallowed origin gets no search");
      await parentSend(page, { v: 1, type: "unisearch", payload: { q: "maine" } }, base);
      await sleep(250);
      assert.equal((await snap(page)).dq, "starbucks", name + " disallowed restore ignored");
      await page.close();
      await evil.close();
    }

    // A message whose source is not the parent does not teach the origin.
    {
      const page = await openParent(browser, base, viewport);
      await frameEval(page, () => {
        window.postMessage({ v: 1, type: "getState" }, location.origin);
      });
      await typeDq(page, "starbucks");
      await sleep(300);
      assert.equal(searchMsgs(await parentMsgs(page)).length, 0, name + " non-parent source does not unlock posts");
      await parentSend(page, { v: 1, type: "getState" });
      const posted = await waitSearch(page, (rows) => rows.some((d) => ((d.payload && d.payload.q) || d.q) === "starbucks"), name + " parent source unlocks");
      assert.ok(posted.length >= 1);
      await page.close();
    }

    // Typing before the parent has spoken is held, then the latest value is sent.
    {
      const page = await openParent(browser, base, viewport);
      await typeDq(page, "star");
      await sleep(200);
      assert.equal(searchMsgs(await parentMsgs(page)).length, 0, name + " no post before parent speaks");
      await typeDq(page, "starbucks");
      await sleep(200);
      assert.equal(searchMsgs(await parentMsgs(page)).length, 0, name + " still silent before parent speaks");
      await parentSend(page, { v: 1, type: "getState" });
      const posted = await waitSearch(page, (rows) => rows.some((d) => ((d.payload && d.payload.q) || d.q) === "starbucks"), name + " latest value after parent speaks");
      assert.equal(((posted[posted.length - 1].payload && posted[posted.length - 1].payload.q) || posted[posted.length - 1].q), "starbucks");
      assert.equal(posted.some((d) => ((d.payload && d.payload.q) || d.q) === "star"), false, name + " stale intermediate value is not required");
      await page.close();
    }

    // Enter, pick, Escape, and tap-away keep the posted value aligned with the box.
    {
      const page = await openParent(browser, base, viewport);
      await parentSend(page, { v: 1, type: "getState" });
      await typeDq(page, "starbucks");
      await waitSearch(page, (rows) => rows.some((d) => ((d.payload && d.payload.q) || d.q) === "starbucks"), name + " before enter");
      await page.frameLocator("#app").locator("#dq").press("Escape");
      await sleep(200);
      let box = await snap(page);
      let last = searchMsgs(await parentMsgs(page)).at(-1);
      assert.equal(((last.payload && last.payload.q) || last.q), box.dq, name + " escape matches box");

      await typeDq(page, "starbucks");
      await waitSearch(page, (rows) => rows.some((d) => ((d.payload && d.payload.q) || d.q) === "starbucks"), name + " before tap away");
      await frameEval(page, () => {
        document.getElementById("dq").blur();
        document.body.focus();
      });
      await sleep(250);
      box = await snap(page);
      last = searchMsgs(await parentMsgs(page)).at(-1);
      assert.equal(((last.payload && last.payload.q) || last.q), box.dq, name + " tap away matches box");

      await typeDq(page, "Starbucks");
      await waitSearch(page, (rows) => rows.some((d) => ((d.payload && d.payload.q) || d.q) === "Starbucks"), name + " before enter pick");
      await page.frameLocator("#app").locator("#dq").press("Enter");
      {
        const started = Date.now();
        while (Date.now() - started < 8000 && (await snap(page)).dq !== "") await sleep(40);
        assert.equal((await snap(page)).dq, "", name + " enter clears box");
      }
      await waitSearch(page, (rows) => (((rows.at(-1).payload && rows.at(-1).payload.q) || rows.at(-1).q) === ""), name + " enter clears posted value");
      assert.equal((await snap(page)).dq, "");
      await page.close();
    }

    // Picking a result clears the box and the parent hears that clear.
    {
      const page = await openParent(browser, base, viewport);
      await parentSend(page, { v: 1, type: "getState" });
      await typeDq(page, "starbucks");
      await waitSearch(page, (rows) => rows.some((d) => ((d.payload && d.payload.q) || d.q) === "starbucks"), name + " before pick");
      await frameEval(page, () => {
        const row = [...document.querySelectorAll("#list li[data-id]")].find((li) => /Starbucks/.test(li.innerText || ""));
        if (!row) throw new Error("starbucks row missing");
        row.click();
      });
      {
        const started = Date.now();
        while (Date.now() - started < 8000 && (await snap(page)).dq !== "") await sleep(40);
        assert.equal((await snap(page)).dq, "", name + " pick clears box");
      }
      await waitSearch(page, (rows) => (((rows.at(-1).payload && rows.at(-1).payload.q) || rows.at(-1).q) === ""), name + " pick posts cleared box");
      assert.equal((await snap(page)).dq, "");
      await page.close();
    }

    // Standalone stays unchanged: typing still filters, and nothing is posted.
    {
      const page = await browser.newPage({ viewport });
      const standaloneMsgs = [];
      await page.exposeFunction("__udxNote", (data) => { standaloneMsgs.push(data); });
      await page.addInitScript(() => {
        window.addEventListener("message", (event) => { window.__udxNote && window.__udxNote(event.data); });
      });
      await page.goto(base + "/", { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => document.body && document.body.dataset.ready === "1" && document.getElementById("dq"), null, { timeout: 25000 });
      await page.evaluate(() => {
        const dir = document.getElementById("navDir");
        if (dir) dir.click();
      });
      await sleep(150);
      await page.evaluate(() => {
        document.getElementById("instLbl").click();
        document.getElementById("dq").focus();
      });
      await page.locator("#dq").pressSequentially("starbucks", { delay: 15 });
      await page.waitForFunction(() => document.getElementById("dq").value === "starbucks", null, { timeout: 5000 });
      await sleep(250);
      const standalone = await page.evaluate(() => ({
        dq: document.getElementById("dq").value,
        embed: document.documentElement.classList.contains("udx-embed"),
        search: location.search,
        list: [...document.querySelectorAll("#list li[data-id]")].slice(0, 4).map((li) => (li.innerText || "").replace(/\s+/g, " ").trim()),
      }));
      assert.equal(standalone.embed, false);
      assert.equal(standalone.dq, "starbucks");
      assert.equal(standalone.search.includes("starbucks"), false);
      assert.ok(standalone.list.some((row) => /Starbucks/.test(row)), name + " standalone typing still filters");
      assert.equal(standaloneMsgs.filter((d) => d && d.type === "unisearch").length, 0, name + " standalone posts no unisearch");
      await page.close();
    }

    assert.deepEqual(errors, [], name + " page errors");
    assert.deepEqual(server.bad, [], name + " server errors");
    console.log(`${name} ${viewport.width}x${viewport.height} embed dq parent sync ok`);
  } finally {
    await browser.close();
    await server.close();
  }
}

await ensureLocalBoot();

const runs = [
  [chromium, "chromium", { width: 1280, height: 800 }, { args: ["--host-resolver-rules=MAP evil.example 127.0.0.1"] }],
  [webkit, "webkit", { width: 393, height: 852 }, {}],
];
for (const [type, label, viewport, opts] of runs) {
  await exercise(type, label, viewport, opts);
}
console.log("embed dq parent sync ok");
