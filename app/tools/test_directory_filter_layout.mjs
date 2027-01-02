// Directory rows, institution filter, location style, geo-out, wheel zoom, and ?dq=.
// WebKit 390x844 and Chromium 1440x900.
import assert from "node:assert/strict";
import { webkit, chromium } from "playwright";
import { startServer } from "./udx_page.mjs";

const MCD = "wikidata:Q38076";
const HARVARD = "wikidata:Q13371";
const CHURCH = "church:rcc";
const JETBLUE = "wikidata:Q161086";

async function boot(page, url) {
  await page.goto(url, { waitUntil: "load", timeout: 45000 });
  await page.waitForFunction(
    () => document.body?.classList.contains("d096") && document.getElementById("dq") && window.__map && document.body.dataset.full === "1",
    { timeout: 30000 },
  );
}

function rowSnap() {
  const inst = document.getElementById("instLbl");
  const q = document.getElementById("q");
  const gq = document.getElementById("gq");
  return {
    qParent: q?.closest("#barSearch") ? "barSearch" : (q?.parentElement?.id || ""),
    qVisible: !!(q && getComputedStyle(q).display !== "none" && q.getBoundingClientRect().height > 8),
    qPlaceholder: q?.placeholder || "",
    instParent: inst?.parentElement?.id || "",
    inst: (document.getElementById("instSum")?.textContent || "").trim(),
    instVis: inst ? getComputedStyle(inst).visibility : "",
    geoBar: document.getElementById("geoLbl") ? getComputedStyle(document.getElementById("geoLbl")).display : "none",
    place: (gq?.placeholder || gq?.dataset?.ph || "").trim(),
    bottom: (document.getElementById("geoCap")?.textContent || gq?.placeholder || "").trim(),
    th2: document.getElementById("th2")?.innerHTML || "",
  };
}

async function pickMcDonalds(page) {
  await page.locator("#instLbl").click({ force: true });
  await page.waitForTimeout(200);
  const dq = page.locator("#dq");
  await dq.fill("");
  await dq.type("McDonald's", { delay: 12 });
  await page.waitForFunction(
    () => [...document.querySelectorAll("#list li[data-id]")].some((el) => el.dataset.id === "wikidata:Q38076"),
    { timeout: 15000 },
  );
  await page.locator(`#list li[data-id="${MCD}"]`).first().click();
  await page.waitForFunction(
    () => (document.getElementById("instSum")?.textContent || "").includes("McDonald"),
    { timeout: 15000 },
  );
}

async function typeInstitution(page, text) {
  await page.locator("#instLbl").click({ force: true });
  await page.waitForTimeout(200);
  const dq = page.locator("#dq");
  await dq.fill("");
  await dq.type(text, { delay: 12 });
  await page.waitForTimeout(700);
  return page.evaluate(() => ({
    dq: document.getElementById("dq")?.value || "",
    parent: document.getElementById("instLbl")?.parentElement?.id || "",
    hits: [...document.querySelectorAll("#list li[data-id]")].slice(0, 12).map((el) => ({
      id: el.dataset.id || "",
      person: el.dataset.person || "",
      text: (el.innerText || "").replace(/\s+/g, " ").trim(),
    })),
    people: [...document.querySelectorAll("#list li[data-person], #list li")].filter((el) => /Darlene McDonald|Kristen McDonald Rivet/.test(el.innerText || "")).map((el) => (el.innerText || "").replace(/\s+/g, " ").trim()),
  }));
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
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const base = `http://127.0.0.1:${server.port}`;
  try {
    await boot(page, `${base}/?embed=1&rail=v5`);
    const closed = await page.evaluate(rowSnap);
    assert.equal(closed.qParent, "barSearch", name + " top row is Directory search");
    assert.equal(closed.qVisible, true, name + " top search is visible");
    assert.match(closed.qPlaceholder, /Directory/, name + " top search names the Directory");
    assert.equal(closed.instParent, "barGeo", name + " institution filter is the second row");
    assert.equal(closed.geoBar, "none", name + " second row is not the place field");

    await pickMcDonalds(page);
    await page.waitForTimeout(500);
    const picked = await page.evaluate(rowSnap);
    assert.match(picked.inst, /McDonald/, name + " second row keeps McDonald's");
    assert.equal(picked.instParent, "barGeo", name + " McDonald's stays on the second row");
    assert.equal(picked.instVis, "visible", name + " second-row institution stays visible");
    assert.match(picked.place, /United States/, name + " bottom bar keeps United States");
    assert.equal(picked.qParent, "barSearch", name + " top row stays Directory search after the pick");
    assert.doesNotMatch(picked.inst, /United States|Indiana/, name + " second row is not the place");
    assert.match(picked.th2, /logo|img|dic/, name + " second row keeps the institution logo");

    const rows = await page.evaluate(() => {
      const list = [...document.querySelectorAll("#locList .lrow")].filter((el) => el.getBoundingClientRect().height > 8).slice(0, 6);
      return list.map((el) => {
        const th = el.querySelector(".th");
        const nm = el.querySelector(".nm");
        return {
          h: Math.round(el.getBoundingClientRect().height),
          thW: th ? Math.round(th.getBoundingClientRect().width) : 0,
          weight: nm ? getComputedStyle(nm).fontWeight : "",
        };
      });
    });
    assert.ok(rows.length >= 3, name + " location rows render");
    for (const row of rows) {
      assert.equal(row.h, 52, name + " aligned location row height " + JSON.stringify(row));
      assert.equal(row.thW, 30, name + " aligned small logo " + JSON.stringify(row));
      assert.ok(Number(row.weight) <= 500, name + " location name stays regular weight");
    }

    await page.locator("#bInst").click({ force: true });
    await page.waitForTimeout(400);
    const sheetClosed = await page.evaluate(() => {
      const list = [...document.querySelectorAll("#locList .lrow")].filter((el) => el.getBoundingClientRect().height > 8).slice(0, 6);
      return {
        inst: (document.getElementById("instSum")?.textContent || "").trim(),
        parent: document.getElementById("instLbl")?.parentElement?.id || "",
        rows: list.map((el) => {
          const th = el.querySelector(".th");
          const nm = el.querySelector(".nm");
          return {
            h: Math.round(el.getBoundingClientRect().height),
            thW: th ? Math.round(th.getBoundingClientRect().width) : 0,
            weight: nm ? getComputedStyle(nm).fontWeight : "",
          };
        }),
      };
    });
    assert.match(sheetClosed.inst, /McDonald/, name + " closing the sheet keeps McDonald's on the second row");
    assert.equal(sheetClosed.parent, "barGeo", name + " closing the sheet leaves the institution on the second row");
    for (const row of sheetClosed.rows) {
      assert.equal(row.h, 52, name + " closed sheet keeps aligned row height");
      assert.equal(row.thW, 30, name + " closed sheet keeps the small logo");
      assert.ok(Number(row.weight) <= 500, name + " closed sheet keeps regular name weight");
    }

    const gq = page.locator("#gq");
    await gq.click({ force: true });
    await gq.fill("");
    await gq.type("Indiana", { delay: 12 });
    await page.waitForTimeout(500);
    const typingPlace = await page.evaluate(rowSnap);
    assert.match(typingPlace.inst, /McDonald/, name + " typing a place keeps McDonald's on the second row");
    assert.equal(typingPlace.instParent, "barGeo", name + " place typing does not move the institution");
    await page.locator("#gq").press("Enter");
    await page.locator("#gq").blur();
    await page.waitForFunction(
      () => /Indiana/.test(document.getElementById("gq")?.placeholder || document.getElementById("gq")?.dataset?.ph || document.getElementById("geoCap")?.textContent || ""),
      { timeout: 8000 },
    );
    const indiana = await page.evaluate(rowSnap);
    assert.match(indiana.inst, /McDonald/, name + " picking Indiana keeps McDonald's on the second row");
    assert.match(indiana.place + " " + indiana.bottom, /Indiana/, name + " bottom bar shows Indiana");

    await page.locator("#bGlobe").click({ force: true });
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__map.setView([39.5, -98.35], 4, { animate: false }));
    await page.waitForTimeout(2000);
    await page.waitForFunction(
      () => /United States/.test(document.getElementById("gq")?.placeholder || document.getElementById("geoCap")?.textContent || ""),
      { timeout: 8000 },
    );
    const zoomed = await page.evaluate(() => ({
      inst: (document.getElementById("instSum")?.textContent || "").trim(),
      parent: document.getElementById("instLbl")?.parentElement?.id || "",
      place: document.getElementById("gq")?.placeholder || "",
      profileHidden: document.getElementById("profile")?.hidden,
      h1: document.querySelector("#profile h1")?.textContent || "",
    }));
    assert.match(zoomed.inst, /McDonald/, name + " zoom-out keeps McDonald's on the second row");
    assert.equal(zoomed.parent, "barGeo", name + " zoom-out leaves the institution on the second row");
    assert.match(zoomed.place, /United States/, name + " zoom-out returns the bottom place to United States");
    assert.equal(zoomed.profileHidden, true, name + " zoom-out does not open the United States place card");
    assert.equal(/United States/.test(zoomed.h1), false, name + " United States profile stays closed");

    await page.evaluate(() => window.__udxEt("country:us"));
    await page.waitForTimeout(500);
    const country = await page.evaluate(() => ({
      profileHidden: document.getElementById("profile")?.hidden,
      inst: (document.getElementById("instSum")?.textContent || "").trim(),
      parent: document.getElementById("instLbl")?.parentElement?.id || "",
    }));
    assert.equal(country.profileHidden, true, name + " country:us with a company selected does not open the place card");
    assert.match(country.inst, /McDonald/, name + " country:us keeps the company on the second row");
    assert.equal(country.parent, "barGeo", name + " country:us leaves the institution on the second row");

    const wheel = await page.evaluate(() => {
      const map = window.__map;
      const root = map.getContainer();
      const r = root.getBoundingClientRect();
      const z0 = map.getZoom();
      root.dispatchEvent(new WheelEvent("wheel", {
        bubbles: true, cancelable: true, deltaY: -240,
        clientX: r.left + r.width / 2, clientY: r.top + r.height * 0.45,
      }));
      return { z0, z1: map.getZoom(), cursor: getComputedStyle(root).cursor, dragging: root.classList.contains("leaflet-dragging") };
    });
    assert.ok(wheel.z1 > wheel.z0 + 0.05, name + " wheel zoomed in: " + JSON.stringify(wheel));
    assert.equal(wheel.dragging, false, name + " grab cursor does not stick after wheel");
    assert.notEqual(wheel.cursor, "grabbing", name + " cursor is not stuck grabbing");

    if (viewport.width >= 900) {
      const box = await page.locator("#map").boundingBox();
      const zBefore = await page.evaluate(() => window.__map.getZoom());
      await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.45);
      await page.mouse.wheel(0, -240);
      await page.waitForTimeout(200);
      const wheeled = await page.evaluate(() => window.__map.getZoom());
      assert.ok(wheeled > zBefore + 0.05, name + " mouse wheel zooms the map");
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height * 0.45 + 20);
      await page.mouse.up();
      await page.mouse.move(box.x + 8, box.y + 8);
      const cursor = await page.evaluate(() => {
        const root = window.__map.getContainer();
        return { cursor: getComputedStyle(root).cursor, dragging: root.classList.contains("leaflet-dragging") };
      });
      assert.equal(cursor.dragging, false, name + " grab cursor releases after drag");
      assert.notEqual(cursor.cursor, "grabbing", name + " cursor is not stuck grabbing after drag");
    }

    await boot(page, `${base}/?embed=1&rail=v5`);
    await page.locator("#instLbl").click({ force: true });
    await page.locator("#dq").fill("");
    await page.locator("#dq").type("McDonald", { delay: 12 });
    await page.waitForFunction(
      () => {
        const ids = [...document.querySelectorAll("#list li[data-id]")].map((el) => el.dataset.id);
        return ids.includes("wikidata:Q38076") && ids.includes("school:3905022") && ids.includes("school:2920610") && ids.includes("county:29119");
      },
      { timeout: 15000 },
    );
    const typed = await page.evaluate(() => ({
      parent: document.getElementById("instLbl")?.parentElement?.id || "",
      hits: [...document.querySelectorAll("#list li[data-id]")].map((el) => ({
        id: el.dataset.id || "",
        person: el.dataset.person || "",
        text: (el.innerText || "").replace(/\s+/g, " ").trim(),
      })),
      people: [...document.querySelectorAll("#list li")].filter((el) => /Darlene McDonald|Kristen McDonald Rivet/.test(el.innerText || "")).map((el) => (el.innerText || "").replace(/\s+/g, " ").trim()),
    }));
    assert.equal(typed.parent, "barGeo", name + " typed institution filter stays on the second row");
    assert.ok(typed.hits.some((hit) => hit.id === MCD), name + " institution filter lists McDonald's: " + JSON.stringify(typed.hits));
    assert.ok(typed.hits.some((hit) => hit.id === "school:3905022"), name + " institution filter lists McDonald Local School District: " + JSON.stringify(typed.hits));
    assert.ok(typed.hits.some((hit) => hit.id === "school:2920610"), name + " institution filter lists McDonald County R-I School District: " + JSON.stringify(typed.hits));
    const logos = await page.evaluate(() => {
      const read = (id) => {
        const li = document.querySelector(`#list li[data-id="${id}"]`);
        const img = li?.querySelector("img");
        return {
          id,
          img: img ? (img.getAttribute("src") || img.getAttribute("data-src") || "") : "",
          svg: !!li?.querySelector("svg"),
        };
      };
      return ["wikidata:Q38076", "school:3905022", "school:2920610", "wikidata:Q12061542"].map(read);
    });
    const arches = "/img/logos/mcdonalds-golden-arches.svg";
    assert.equal(logos.find((row) => row.id === "wikidata:Q38076")?.img, arches, name + " McDonald's row uses the golden arches logo: " + JSON.stringify(logos));
    assert.equal(logos.find((row) => row.id === "wikidata:Q12061542")?.img, arches, name + " McDonald's Israel uses the McDonald's logo from its brand link: " + JSON.stringify(logos));
    for (const id of ["school:3905022", "school:2920610"]) {
      const row = logos.find((item) => item.id === id);
      assert.equal(row?.img, "", name + " school district keeps the school icon: " + JSON.stringify(row));
      assert.equal(row?.svg, true, name + " school district row draws the school icon: " + JSON.stringify(row));
    }
    assert.equal(typed.people.length, 0, name + " institution filter does not list people: " + JSON.stringify(typed.people));
    assert.equal(typed.hits.some((hit) => hit.person === "1" || /^fec:|^bioguide:/.test(hit.id)), false, name + " institution filter rows are not people");
    assert.ok(typed.hits.some((hit) => hit.id === "county:29119" || /McDonald County/.test(hit.text) && /County/.test(hit.text)), name + " institution filter lists McDonald County the government: " + JSON.stringify(typed.hits));
    assert.ok(typed.hits.some((hit) => /^muni:/.test(hit.id) && /Municipality|government/.test(hit.text)), name + " institution filter lists a McDonald municipality government: " + JSON.stringify(typed.hits));

    const org = await typeInstitution(page, "Harvard University");
    assert.ok(org.hits.some((hit) => hit.id === HARVARD), name + " institution filter lists the organization Harvard University: " + JSON.stringify(org.hits));
    const group = await typeInstitution(page, "Catholic Church");
    assert.ok(group.hits.some((hit) => hit.id === CHURCH), name + " institution filter lists the institution Catholic Church: " + JSON.stringify(group.hits));
    const tagged = await typeInstitution(page, "JetBlue");
    assert.ok(tagged.hits.some((hit) => hit.id === JETBLUE), name + " institution filter lists JetBlue, typed as a company: " + JSON.stringify(tagged.hits));

    const county = await typeInstitution(page, "Miami-Dade");
    const countyHit = county.hits.find((hit) => hit.id === "county:12086");
    assert.ok(countyHit, name + " institution filter lists Miami-Dade County: " + JSON.stringify(county.hits));
    assert.match(countyHit.text, /County/, name + " Miami-Dade County is labeled as the county government: " + countyHit.text);
    assert.equal(county.people.length, 0, name + " county search lists no people");
    const countyIcon = await page.evaluate(() => {
      const li = document.querySelector('#list li[data-id="county:12086"]');
      const img = li?.querySelector("img");
      return {
        star: !!li?.querySelector(".star, [data-star='1']"),
        src: img ? img.getAttribute("src") || img.getAttribute("data-src") || "" : "",
        html: li?.querySelector(".th")?.innerHTML || "",
      };
    });
    assert.equal(countyIcon.star, false, name + " Miami-Dade County does not use the Geo star: " + countyIcon.html.slice(0, 180));
    assert.match(countyIcon.src, /Seal_of_Miami_Dade_County/, name + " Miami-Dade County shows its seal: " + countyIcon.src);

    const house = await typeInstitution(page, "AL State House District 1");
    assert.equal(house.hits.some((hit) => hit.id === "sldl:01001" || /state_house|State House/.test(hit.text)), false, name + " institution filter leaves out state House districts: " + JSON.stringify(house.hits));
    await boot(page, `${base}/?embed=1&rail=v5`);
    await page.locator("#bSearch").click({ force: true });
    await page.locator("#q").fill("AL State House District 1");
    await page.locator("#q").dispatchEvent("input");
    await page.waitForFunction(
      () => [...document.querySelectorAll("#list li[data-id], #listExtra li[data-id]")].some((el) => el.dataset.id === "sldl:01001"),
      { timeout: 15000 },
    );

    await boot(page, `${base}/?embed=1&rail=v5`);
    const city = await typeInstitution(page, "Philadelphia city");
    const cityHit = city.hits.find((hit) => hit.id === "muni:place:4260000");
    assert.ok(cityHit, name + " institution filter lists Philadelphia city: " + JSON.stringify(city.hits));
    assert.match(cityHit.text, /Municipality|government/, name + " Philadelphia city is labeled as the municipal government: " + cityHit.text);

    await boot(page, `${base}/?embed=1&rail=v5`);
    await page.locator("#gq").click({ force: true });
    await page.locator("#gq").fill("Florida");
    await page.locator("#gq").press("Enter");
    await page.waitForFunction(() => /Florida/.test(document.getElementById("gq")?.placeholder || ""), { timeout: 8000 });
    await page.locator("#instLbl").click({ force: true });
    await page.locator("#dq").fill("");
    await page.locator("#dq").type("McDonald's", { delay: 12 });
    await page.waitForFunction(
      () => /in FL/.test(document.querySelector('#list li[data-id="wikidata:Q38076"]')?.innerText || ""),
      { timeout: 15000 },
    );
    const floridaCompany = await page.evaluate(() => ({
      place: document.getElementById("gq")?.placeholder || "",
      text: document.querySelector('#list li[data-id="wikidata:Q38076"]')?.innerText || "",
    }));
    assert.match(floridaCompany.place, /Florida/, name + " Geo stays Florida while the institution filter lists McDonald's");
    assert.match(floridaCompany.text, /in FL/, name + " McDonald's with Florida selected shows Florida locations: " + floridaCompany.text);
    await page.locator('#list li[data-id="wikidata:Q38076"]').click({ force: true });
    await page.waitForFunction(() => (document.getElementById("instSum")?.textContent || "").includes("McDonald"), { timeout: 8000 });
    const companyPicked = await page.evaluate(() => ({
      inst: (document.getElementById("instSum")?.textContent || "").trim(),
      place: document.getElementById("gq")?.placeholder || "",
    }));
    assert.match(companyPicked.inst, /McDonald/, name + " choosing McDonald's keeps the company");
    assert.match(companyPicked.place, /Florida/, name + " choosing McDonald's does not clear Florida");

    await boot(page, `${base}/?embed=1&rail=v5`);
    await page.locator("#gq").click({ force: true });
    await page.locator("#gq").fill("Florida");
    await page.locator("#gq").press("Enter");
    await page.waitForFunction(() => /Florida/.test(document.getElementById("gq")?.placeholder || ""), { timeout: 8000 });
    await page.locator("#instLbl").click({ force: true });
    await page.locator("#dq").fill("");
    await page.locator("#dq").type("Miami-Dade", { delay: 12 });
    await page.waitForFunction(
      () => [...document.querySelectorAll("#list li[data-id]")].some((el) => el.dataset.id === "county:12086"),
      { timeout: 15000 },
    );
    await page.locator('#list li[data-id="county:12086"]').click({ force: true });
    await page.waitForFunction(() => (document.getElementById("instSum")?.textContent || "").includes("Miami-Dade"), { timeout: 8000 });
    const countyPicked = await page.evaluate(() => ({
      inst: (document.getElementById("instSum")?.textContent || "").trim(),
      place: document.getElementById("gq")?.placeholder || "",
      profileHidden: document.getElementById("profile")?.hidden,
    }));
    assert.match(countyPicked.inst, /Miami-Dade/, name + " choosing the county government sets the institution");
    assert.match(countyPicked.place, /Florida/, name + " choosing the county government does not clear Florida");

    await page.evaluate(() => document.getElementById("geoX")?.click());
    await page.waitForFunction(() => /United States/.test(document.getElementById("gq")?.placeholder || ""), { timeout: 8000 });
    const geoCleared = await page.evaluate(() => ({
      inst: (document.getElementById("instSum")?.textContent || "").trim(),
      place: document.getElementById("gq")?.placeholder || "",
    }));
    assert.match(geoCleared.inst, /Miami-Dade/, name + " clearing Geo leaves the county government selected");
    assert.match(geoCleared.place, /United States/, name + " clearing Geo returns the place to United States");

    await page.evaluate(() => document.getElementById("instX")?.click());
    await page.waitForTimeout(400);
    const instCleared = await page.evaluate(() => ({
      inst: (document.getElementById("instSum")?.textContent || "").trim(),
      place: document.getElementById("gq")?.placeholder || "",
    }));
    assert.equal(/Miami-Dade/.test(instCleared.inst), false, name + " clearing the institution drops Miami-Dade County: " + instCleared.inst);
    assert.match(instCleared.place, /United States/, name + " clearing the institution does not change the cleared place");

    await boot(page, `${base}/?embed=1&rail=v5&dq=McDonald`);
    await page.waitForFunction(
      () => (document.getElementById("dq")?.value || "").includes("McDonald")
        && ["wikidata:Q38076", "school:3905022", "school:2920610"].every((id) => [...document.querySelectorAll("#list li[data-id]")].some((el) => el.dataset.id === id)),
      { timeout: 15000 },
    );
    const dqUrl = await page.evaluate(() => ({
      dq: document.getElementById("dq")?.value || "",
      parent: document.getElementById("instLbl")?.parentElement?.id || "",
      srch: document.body.classList.contains("srchfs"),
      hits: [...document.querySelectorAll("#list li")].map((el) => (el.innerText || "").replace(/\s+/g, " ").trim()),
      ids: [...document.querySelectorAll("#list li[data-id]")].map((el) => el.dataset.id || ""),
      people: [...document.querySelectorAll("#list li")].filter((el) => /Darlene McDonald|Kristen McDonald Rivet/.test(el.innerText || "")).length,
    }));
    assert.equal(dqUrl.dq, "McDonald", name + " ?dq= restores the second-row institution field");
    assert.equal(dqUrl.parent, "barGeo", name + " ?dq= restores into the second row");
    assert.equal(dqUrl.srch, false, name + " ?dq= does not open general search");
    assert.ok(dqUrl.hits.some((t) => /McDonald's/.test(t) && /Company/.test(t)), name + " ?dq= lists McDonald's: " + JSON.stringify(dqUrl.hits));
    assert.ok(dqUrl.ids.some((id) => /^(county:|muni:|town:)/.test(id)), name + " ?dq= lists matching governments: " + JSON.stringify(dqUrl.ids));
    assert.equal(dqUrl.people, 0, name + " ?dq= does not list people");
    assert.ok(dqUrl.ids.includes("school:3905022"), name + " ?dq= lists McDonald Local School District: " + JSON.stringify(dqUrl.ids));
    assert.ok(dqUrl.ids.includes("school:2920610"), name + " ?dq= lists McDonald County R-I School District: " + JSON.stringify(dqUrl.ids));

    await boot(page, `${base}/?embed=1&rail=v5`);
    await page.locator("#q").click({ force: true });
    await page.locator("#q").fill("");
    await page.locator("#q").type("McDonald", { delay: 12 });
    await page.waitForFunction(
      () => [...document.querySelectorAll("#list li, #listExtra li")].some((el) => /Darlene McDonald|Kristen McDonald Rivet/.test(el.innerText || "")),
      { timeout: 15000 },
    );
    const general = await page.evaluate(() => ({
      q: document.getElementById("q")?.value || "",
      parent: document.getElementById("q")?.closest("#barSearch") ? "barSearch" : "",
      text: [...document.querySelectorAll("#list li, #listExtra li")].map((el) => (el.innerText || "").replace(/\s+/g, " ").trim()).join(" | "),
    }));
    assert.equal(general.q, "McDonald", name + " top Directory search keeps the typed text");
    assert.equal(general.parent, "barSearch", name + " top Directory search stays on the top row");
    assert.match(general.text, /Darlene McDonald|Kristen McDonald Rivet/, name + " general Directory search still returns people: " + general.text.slice(0, 240));
    await page.waitForFunction(
      () => {
        const li = document.querySelector('#list li[data-id="wikidata:Q12061542"], #listExtra li[data-id="wikidata:Q12061542"]');
        const img = li?.querySelector("img");
        return !!(img && (img.getAttribute("src") || img.getAttribute("data-src")));
      },
      { timeout: 15000 },
    );
    const searchLogos = await page.evaluate(() => {
      const read = (id) => {
        const li = document.querySelector(`#list li[data-id="${id}"], #listExtra li[data-id="${id}"]`);
        const img = li?.querySelector("img");
        return img ? (img.getAttribute("src") || img.getAttribute("data-src") || "") : "";
      };
      return { mcdonalds: read("wikidata:Q38076"), israel: read("wikidata:Q12061542") };
    });
    assert.equal(searchLogos.mcdonalds, "/img/logos/mcdonalds-golden-arches.svg", name + " top search McDonald's uses the golden arches logo");
    assert.equal(searchLogos.israel, "/img/logos/mcdonalds-golden-arches.svg", name + " top search McDonald's Israel uses the McDonald's logo");
    await page.evaluate(() => {
      const q = document.getElementById("q");
      q.value = "CVS Pharmacy y";
      q.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.waitForFunction(
      () => [...document.querySelectorAll("#list li[data-id]")].some((el) => el.dataset.id === "wikidata:Q136695801"),
      { timeout: 15000 },
    );
    const cvs = await page.evaluate(() => {
      const li = document.querySelector('#list li[data-id="wikidata:Q136695801"]');
      const img = li?.querySelector("img");
      return img ? (img.getAttribute("src") || img.getAttribute("data-src") || "") : "";
    });
    assert.match(cvs, /CVS_Logo_2016/, name + " a brand_of child with no logo of its own uses the parent brand logo: " + cvs);

    await boot(page, `${base}/?embed=1&rail=v5`);
    await page.evaluate(() => document.getElementById("tPeople")?.click());
    await page.waitForTimeout(400);
    await page.locator("#instLbl").click({ force: true });
    await page.locator("#dq").fill("");
    await page.locator("#dq").type("Miami-Dade", { delay: 12 });
    await page.waitForFunction(
      () => [...document.querySelectorAll("#list li[data-id]")].some((el) => el.dataset.id === "county:12086"),
      { timeout: 15000 },
    );
    const peopleTab = await page.evaluate(() => ({
      ids: [...document.querySelectorAll("#list li[data-id]")].map((el) => el.dataset.id || ""),
      people: [...document.querySelectorAll("#list li")].filter((el) => el.dataset.person === "1" || /Candidate|Member/.test(el.innerText || "")).length,
    }));
    assert.ok(peopleTab.ids.includes("county:12086"), name + " People tab institution filter lists Miami-Dade County: " + JSON.stringify(peopleTab.ids));
    assert.equal(peopleTab.people, 0, name + " People tab institution filter lists no people");
    await boot(page, `${base}/?embed=1&rail=v5`);
    await page.evaluate(() => document.getElementById("tPeople")?.click());
    await page.waitForTimeout(400);
    await page.locator("#q").click({ force: true });
    await page.locator("#q").fill("Darlene McDonald");
    await page.locator("#q").dispatchEvent("input");
    await page.waitForFunction(
      () => [...document.querySelectorAll("#list li")].some((el) => /Darlene McDonald/.test(el.innerText || "")),
      { timeout: 15000 },
    );

    assert.deepEqual(errors, [], name + " page errors");
    console.log("PASS", name, { wheel: wheel.z1 - wheel.z0, rows: sheetClosed.rows.length });
  } finally {
    await browser.close();
    await server.close();
  }
}

await run(webkit, { width: 390, height: 844 }, "webkit-390");
await run(chromium, { width: 1440, height: 900 }, "chromium-1440");
