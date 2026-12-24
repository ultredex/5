// dex349: the bottom location bar uses dd() bbox lookup. Toronto must not
// resolve to New York, NYC City Hall must resolve to New York County, and
// Attu must resolve across the antimeridian to Alaska. Xr() stays unchanged
// so postal picking keeps the previous bbox behavior.
import { gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
const html = readFileSync(join(here, "../public/index.html"), "utf8");
assert.match(app, /Qo="dex349"/);
assert.match(html, /<!-- dex349 -->/);
assert.match(app, /function udxXrW\(/);
assert.match(app, /function dd\(t,e,n\)\{let s=udxXrW\(e,n,T\.values\(\)\)/);
assert.equal(app.includes("function Xr(t,e,n){let s=null,o=1/0;"), true, "Xr stays the postal bbox picker");
assert.equal(app.includes("let e=Xr(t.lon,t.lat,T.values())"), true, "au() still calls Xr");

const ORIGIN = process.env.UDX_ORIGIN || "https://ultredex.ultredex.workers.dev";
const NY_BOX = [-79.7626, 43.63, -78.8, 45.0159];
const NJ_BOX = [-74.012, 40.7, -73.9, 40.74];

function pip(geom, lng, lat) {
  const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.type === "MultiPolygon" ? geom.coordinates : [];
  let inside = false;
  for (const poly of polys) {
    for (const ring of poly) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [x1, y1] = ring[j];
        const [x2, y2] = ring[i];
        if ((y1 > lat) !== (y2 > lat) && lng < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) inside = !inside;
      }
    }
  }
  return inside;
}

async function loadGz(path) {
  const res = await fetch(ORIGIN + path);
  assert.equal(res.ok, true, path + " " + res.status);
  return JSON.parse(gunzipSync(Buffer.from(await res.arrayBuffer())).toString("utf8"));
}

function assertOutside(geom, box, label) {
  const [w, s, e, n] = box;
  let samples = 0;
  for (let lat = s; lat <= n + 1e-12; lat += 0.005) {
    for (let lng = w; lng <= e + 1e-12; lng += 0.005) {
      samples += 1;
      assert.equal(pip(geom, lng, lat), false, label + " sample inside polygon at " + lng + "," + lat);
    }
  }
  assert.ok(samples > 20, label + " sampled");
  return samples;
}

const states = await loadGz("/snap/udx046/geo/us-state-2024/us.2d4192ed.json.gz");
const nyCounties = await loadGz("/snap/udx046/geo/us-county-2024/36.4d342bef.json.gz");
const njCounties = await loadGz("/snap/udx046/geo/us-county-2024/34.9b58719b.json.gz");
const ny = states.features.find((f) => f.properties.k === "36");
const nj = states.features.find((f) => f.properties.k === "34");
const niagara = nyCounties.features.find((f) => f.properties.k === "36063");
const hudson = njCounties.features.find((f) => f.properties.k === "34017");
const nySamples = assertOutside(ny.geometry, NY_BOX, "NY exclusion");
const njSamples = assertOutside(nj.geometry, NJ_BOX, "NJ exclusion");
assertOutside(niagara.geometry, NY_BOX, "Niagara County exclusion");
assertOutside(hudson.geometry, NJ_BOX, "Hudson County exclusion");
assert.equal(pip(ny.geometry, -79.3832, 43.6532), false, "Toronto is outside New York");
assert.equal(pip(nj.geometry, -74.006, 40.7128), false, "City Hall is outside New Jersey");
assert.equal(pip(ny.geometry, -74.006, 40.7128), true, "City Hall is inside New York");
console.log(`exclusion boxes: NY ${nySamples} samples, NJ ${njSamples} samples, none inside the state or county polygons`);

const cases = [
  { name: "Toronto z6", lat: 43.6532, lng: -79.3832, z: 6, gs: "", gc: "" },
  { name: "Toronto z8", lat: 43.6532, lng: -79.3832, z: 8, gs: "", gc: "" },
  { name: "Toronto z10", lat: 43.6532, lng: -79.3832, z: 10, gs: "", gc: "" },
  { name: "NYC City Hall z10", lat: 40.7128, lng: -74.006, z: 10, gs: "36", gc: "36061" },
  { name: "NYC City Hall z12", lat: 40.7128, lng: -74.006, z: 12, gs: "36", gc: "36061" },
  { name: "Attu z6", lat: 52.8794, lng: 172.9219, z: 6, gs: "02" },
  { name: "Attu z8", lat: 52.8794, lng: 172.9219, z: 8, gs: "02", gc: "02016" },
  { name: "Jersey City", lat: 40.7282, lng: -74.0776, z: 10, gs: "34", gc: "34017" },
  { name: "Hoboken", lat: 40.7440, lng: -74.0324, z: 10, gs: "34", gc: "34017" },
  { name: "Adak", lat: 51.88, lng: -176.6581, z: 8, gs: "02", gc: "02016" },
  { name: "Anchorage", lat: 61.2181, lng: -149.9003, z: 8, gs: "02", gc: "02020" },
  { name: "Honolulu", lat: 21.3069, lng: -157.8583, z: 8, gs: "15", gc: "15003" },
  { name: "Guam", lat: 13.4443, lng: 144.7937, z: 10, gs: "66", gc: "66010" },
  { name: "San Juan PR", lat: 18.4655, lng: -66.1057, z: 10, gs: "72", gc: "72127" },
  { name: "Buffalo", lat: 42.8864, lng: -78.8784, z: 10, gs: "36", gc: "36029" },
  { name: "Niagara Falls NY", lat: 43.0962, lng: -79.0377, z: 10, gs: "36", gc: "36063" },
  { name: "Detroit", lat: 42.3314, lng: -83.0458, z: 10, gs: "26", gc: "26163" },
  { name: "mid-Lake Ontario", lat: 43.62, lng: -78.0, z: 8, gs: "36" },
  { name: "Kansas", lat: 38.5, lng: -98.0, z: 8, gs: "20" },
  { name: "Iowa", lat: 42.0, lng: -93.5, z: 8, gs: "19" },
];

const server = await startServer();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
try {
  await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body && document.body.dataset.full === "1" && window.__map, null, { timeout: 30000 });
  for (const item of cases) {
    await page.evaluate(({ lat, lng, z }) => {
      window.__map.setView([lat, lng], z, { animate: false });
    }, item);
    await page.waitForFunction(({ gs, gc, lat, lng }) => {
      const cam = window.__cam;
      if (!cam) return false;
      if (Math.abs(cam.lat - lat) > 0.02 || Math.abs(cam.lon - lng) > 0.02) return false;
      return cam.gs === gs && (gc === undefined || cam.gc === gc);
    }, item, { timeout: 15000 });
    const cam = await page.evaluate(() => window.__cam);
    assert.equal(cam.gs, item.gs, item.name + " gs " + JSON.stringify(cam));
    if (item.gc !== undefined) assert.equal(cam.gc, item.gc, item.name + " gc " + JSON.stringify(cam));
    console.log(item.name + " -> gs " + (cam.gs || '""') + " gc " + (cam.gc || '""') + " " + cam.label);
  }
} finally {
  await browser.close();
  await server.close();
}
console.log("bottom location bar ok");
