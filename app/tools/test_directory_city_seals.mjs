// Directory city rows use the v4 place-seal map, keyed by muni:place:<GEOID>.
// Geo stays a place shape. A city with a null seal keeps the current icon.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { webkit, chromium } from "playwright";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "../public");
const map = JSON.parse(readFileSync(join(pub, "img/cities/place-seal-map.json"), "utf8"));
assert.equal(map.cities.length, 100, "place-seal-map lists 100 cities");
const sealed = map.cities.filter((city) => city.seal);
const bare = map.cities.filter((city) => !city.seal);
assert.equal(sealed.length, 85, "85 cities have seals");
assert.equal(bare.length, 15, "15 cities keep the current icon");
for (const city of sealed) {
  assert.equal(city.directory_id, "muni:place:" + city.place_geoid, city.city);
  assert.equal(city.seal, "img/cities/" + city.place_geoid + ".png", city.city);
  const file = join(pub, city.seal);
  assert.equal(existsSync(file), true, city.seal + " missing");
  const bytes = readFileSync(file);
  assert.equal(bytes.subarray(0, 4).toString("hex"), "89504e47", city.seal + " is not a PNG");
}

const app = readFileSync(join(pub, "app.js"), "utf8");
assert.match(app, /function udxCitySealSrc\(/);
assert.match(app, /\/img\/cities\/1714000\.png/);
assert.equal(app.includes('"/img/cities/0455000.png"'), false, "Phoenix has no seal file");

async function boot(page, url) {
  await page.goto(url, { waitUntil: "load", timeout: 45000 });
  await page.waitForFunction(
    () => document.body?.classList.contains("d096") && document.getElementById("dq") && document.body.dataset.full === "1",
    { timeout: 30000 },
  );
}

async function typeInst(page, text) {
  await page.locator("#instLbl").click({ force: true });
  await page.waitForTimeout(200);
  const dq = page.locator("#dq");
  await dq.fill("");
  await dq.type(text, { delay: 12 });
}

function rowIcon(id) {
  const li = document.querySelector(`#list li[data-id="${id}"]`);
  const img = li?.querySelector("img");
  return {
    id,
    text: (li?.innerText || "").replace(/\s+/g, " ").trim(),
    src: img ? (img.getAttribute("src") || img.getAttribute("data-src") || "") : "",
    svg: !!li?.querySelector("svg"),
  };
}

async function run(browserType, viewport, name) {
  const server = await startServer();
  const browser = await browserType.launch();
  const context = await browser.newContext({
    viewport,
    hasTouch: viewport.width < 500,
    isMobile: viewport.width < 500,
  });
  const page = await context.newPage();
  const base = `http://127.0.0.1:${server.port}`;
  try {
    for (const city of [
      { q: "Chicago city", id: "muni:place:1714000", seal: "/img/cities/1714000.png" },
      { q: "New York city", id: "muni:place:3651000", seal: "/img/cities/3651000.png" },
      { q: "Houston city", id: "muni:place:4835000", seal: "/img/cities/4835000.png" },
      { q: "Philadelphia city", id: "muni:place:4260000", seal: "/img/cities/4260000.png" },
    ]) {
      await boot(page, `${base}/`);
      await typeInst(page, city.q);
      await page.waitForFunction(
        (id) => [...document.querySelectorAll("#list li[data-id]")].some((el) => el.dataset.id === id),
        city.id,
        { timeout: 15000 },
      );
      await page.waitForFunction(
        ({ id, seal }) => {
          const li = document.querySelector(`#list li[data-id="${id}"]`);
          const img = li?.querySelector("img");
          const src = img ? (img.getAttribute("src") || img.getAttribute("data-src") || "") : "";
          return src === seal;
        },
        city,
        { timeout: 15000 },
      );
      const icon = await page.evaluate(rowIcon, city.id);
      assert.equal(icon.src, city.seal, name + " " + city.q + " uses the city seal: " + JSON.stringify(icon));
    }

    await boot(page, `${base}/`);
    await typeInst(page, "Phoenix city");
    await page.waitForFunction(
      () => [...document.querySelectorAll("#list li[data-id]")].some((el) => el.dataset.id === "muni:place:0455000"),
      { timeout: 15000 },
    );
    const phoenix = await page.evaluate(rowIcon, "muni:place:0455000");
    assert.equal(phoenix.src.includes("/img/cities/"), false, name + " Phoenix keeps the current icon: " + JSON.stringify(phoenix));

    await boot(page, `${base}/`);
    await page.locator("#q").click({ force: true });
    await page.locator("#q").fill("");
    await page.locator("#q").type("Chicago city", { delay: 12 });
    await page.waitForFunction(
      () => {
        const li = document.querySelector('#list li[data-id="muni:place:1714000"], #listExtra li[data-id="muni:place:1714000"]');
        const img = li?.querySelector("img");
        const src = img ? (img.getAttribute("src") || img.getAttribute("data-src") || "") : "";
        return src === "/img/cities/1714000.png";
      },
      { timeout: 15000 },
    );

    await boot(page, `${base}/`);
    await typeInst(page, "Chicago city");
    await page.waitForFunction(
      () => [...document.querySelectorAll("#list li[data-id]")].some((el) => el.dataset.id === "muni:place:1714000"),
      { timeout: 15000 },
    );
    await page.locator('#list li[data-id="muni:place:1714000"]').click({ force: true });
    await page.waitForFunction(
      () => (document.getElementById("instSum")?.textContent || "").includes("Chicago"),
      { timeout: 8000 },
    );
    await page.waitForFunction(
      () => (document.getElementById("th2")?.innerHTML || "").includes("/img/cities/1714000.png"),
      { timeout: 8000 },
    );
    const picked = await page.evaluate(() => ({
      inst: (document.getElementById("instSum")?.textContent || "").trim(),
      th2: document.getElementById("th2")?.innerHTML || "",
      geoImg: document.querySelector("#th3 img")?.getAttribute("src") || "",
      geoHtml: document.getElementById("th3")?.innerHTML || "",
      place: document.getElementById("gq")?.placeholder || "",
    }));
    assert.match(picked.inst, /Chicago/, name + " choosing Chicago city keeps the institution");
    assert.match(picked.th2, /\/img\/cities\/1714000\.png/, name + " selected Chicago city shows the seal on the institution row");
    assert.equal(picked.geoImg.includes("/img/cities/"), false, name + " Geo row does not use the city seal: " + picked.geoImg);
    assert.match(picked.place, /United States/, name + " choosing the city does not change the place");

    console.log("PASS", name);
  } finally {
    await browser.close();
    await server.close();
  }
}

await run(webkit, { width: 390, height: 844 }, "webkit-390");
await run(chromium, { width: 1440, height: 900 }, "chromium-1440");
