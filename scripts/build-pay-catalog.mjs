// Builds supabase/functions/pay/catalog.json — the server-side price list the `pay` Edge Function charges from,
// so a buyer can never change the amount in the browser. Sources: src/content/site.ts (course prices, add-ons)
// and legacy/digital-products.html (#dp-data). Runs before every build; redeploy `pay` when the file changes.
import { readFileSync, writeFileSync } from "node:fs";

const site = readFileSync("src/content/site.ts", "utf8");
const objLiteral = (startRe) => {
  const m = startRe.exec(site);
  if (!m) throw new Error(`build-pay-catalog: ${startRe} not found in site.ts`);
  let i = site.indexOf("{", m.index + m[0].length - 1), depth = 0, j = i;
  for (; j < site.length; j++) { if (site[j] === "{") depth++; else if (site[j] === "}" && --depth === 0) break; }
  return site.slice(i, j + 1);
};
const toJson = (src) => Function(`"use strict"; return (${src});`)();

const prices = toJson(objLiteral(/export const prices[^=]*=\s*\{/));
const formatLabels = toJson(objLiteral(/export const formatLabels[^=]*=\s*\{/));
const modules = [...site.matchAll(/\{ key: "([a-z]+)", short: "([^"]+)", name: "([^"]+)"/g)].map(([, key, short, name]) => ({ key, short, name }));
const addonsSrc = /addons:\s*\[([\s\S]*?)\]\s*,\s*\n/.exec(site);
if (!addonsSrc) throw new Error("build-pay-catalog: addons not found");
const addons = toJson(`[${addonsSrc[1]}]`).map(({ id, group, short, price, ask }) => ({ id, group, short, price, ask }));

const recordedAvailable = toJson(/export const recordedAvailable = (\[[^\]]*\])/.exec(site)[1]);
const courses = {};
for (const m of modules) for (const [format, label] of Object.entries(formatLabels)) {
  if (format === "recorded" && !recordedAvailable.includes(m.key)) continue; // "Coming soon": not for sale
  const amount = prices[label]?.[m.short];
  if (amount) courses[`sap-${m.key}-${format}`] = { name: m.name, short: m.short, format, label, amount };
}

const html = readFileSync("legacy/digital-products.html", "utf8");
const dp = JSON.parse(/<script type="application\/json" id="dp-data">([\s\S]*?)<\/script>/.exec(html)[1]);
const products = Object.fromEntries(dp.products.filter((p) => p.price > 0).map((p) => [p.id, { title: p.title, amount: p.price }]));
const server = {
  title: dp.server.title,
  modules: Object.fromEntries(dp.server.modules.map((m) => [m.id, { label: m.label, tier: m.tier }])),
  durations: Object.fromEntries(dp.server.durations.map((d) => [d.id, { label: d.label }])),
  pricing: dp.server.pricing,
};

const out = JSON.stringify({ courses, addons, products, server }, null, 1) + "\n";
const path = "supabase/functions/pay/catalog.json";
let old = ""; try { old = readFileSync(path, "utf8"); } catch {}
if (old !== out) { writeFileSync(path, out); console.log(`build-pay-catalog: ${path} updated — redeploy the pay Edge Function`); }
else console.log("build-pay-catalog: up to date");
