// deno test --allow-all supabase/functions/tests/pay-test.ts
// node:assert so the test runs without jsr.io access.
import { deepStrictEqual as assertEquals, ok as assert } from "node:assert";

Deno.env.set("CASHFREE_APP_ID", "app_test"); Deno.env.set("CASHFREE_SECRET_KEY", "secret_test");
Deno.env.set("SUPABASE_URL", "https://x.supabase.co"); Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "k");
Deno.env.set("PAY_TEST_TOKEN", "owner-token");
const { handle, price, setDb } = await import("../pay/handler.ts");
const { hmacBase64 } = await import("../_shared/cashfree.ts");

// ---- tiny in-memory stand-in for the supabase-js calls handler.ts makes
const tables: Record<string, Record<string, unknown>[]> = { pay_orders: [], leads: [] };
function q(table: string) {
  const filters: [string, unknown][] = [];
  let patch: Record<string, unknown> | null = null;
  const get = (r: Record<string, unknown>, k: string) =>
    k.startsWith("data->>") ? (r.data as Record<string, unknown> | undefined)?.[k.slice(7)] : r[k];
  const rows = () => tables[table].filter((r) => filters.every(([k, v]) => get(r, k) === v));
  const api = {
    insert: (row: Record<string, unknown>) => { tables[table].push({ ...row, status: row.status ?? "created" }); return Promise.resolve({ error: null }); },
    select: () => api,
    update: (p: Record<string, unknown>) => { patch = p; return api; },
    eq: (k: string, v: unknown) => { filters.push([k, v]); return api; },
    maybeSingle: () => Promise.resolve({ data: rows()[0] ?? null }),
    then: (ok: (v: unknown) => unknown) => {
      const hit = rows();
      if (patch) hit.forEach((r) => Object.assign(r, patch));
      return Promise.resolve({ data: hit, count: hit.length, error: null }).then(ok);
    },
  };
  return api;
}
setDb({ from: q });

// ---- fake Cashfree
const orders: Record<string, Record<string, unknown>> = {};
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = String(input);
  if (!url.startsWith("https://api.cashfree.com/pg")) return realFetch(input, init);
  const h = new Headers(init?.headers);
  assertEquals(h.get("x-client-id"), "app_test");
  const path = url.replace("https://api.cashfree.com/pg", "");
  if (init?.method === "POST" && path === "/orders") {
    const b = JSON.parse(String(init.body));
    orders[b.order_id] = { ...b, order_status: "ACTIVE", payment_session_id: "session_" + b.order_id };
    return Response.json(orders[b.order_id]);
  }
  const m = /^\/orders\/([^/]+)(\/payments)?$/.exec(path);
  if (m && orders[m[1]]) {
    if (m[2]) return Response.json(orders[m[1]].order_status === "PAID" ? [{ cf_payment_id: 555, payment_status: "SUCCESS" }] : []);
    return Response.json(orders[m[1]]);
  }
  return new Response("{}", { status: 404 });
}) as typeof fetch;

const call = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  handle(new Request(`https://x.supabase.co/functions/v1/pay${path}`, {
    method: "POST", body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { origin: "https://youronementor.com", "content-type": "application/json", ...headers },
  }));
const buyer = { name: "Test Buyer", email: "buyer@example.com", phone: "+91 98765 43210" };

Deno.test("prices come from the catalog, not the browser", () => {
  assertEquals(price({ kind: "course", slug: "sap-mm-recorded", amount: 1 }).amount, 4999);
  assertEquals(price({ kind: "course", slug: "sap-mm-recorded", addons: ["server3", "live"] }).amount, 4999 + 1800 + 3500);
  assertEquals(price({ kind: "course", slug: "sap-mm-live", addons: ["live"] }).amount, 29999); // add-ons are recorded-only
  assertEquals(price({ kind: "digital", product: "iq-sd-o2c" }).amount, 299);
  assertEquals(price({ kind: "server", module: "ewm", duration: "3m" }).amount, 2099);
});

Deno.test("bad requests are refused", async () => {
  assertEquals((await call("/order", { kind: "course", slug: "nope", ...buyer })).status, 422);
  assertEquals((await call("/order", { kind: "digital", product: "resume-mm-pack", ...buyer })).status, 422); // free item
  assertEquals((await call("/order", { kind: "course", slug: "sap-mm-recorded", addons: ["server1", "server3"], ...buyer })).status, 422);
  assertEquals((await call("/order", { kind: "course", slug: "sap-mm-recorded", ...buyer, email: "x" })).status, 422);
  // recorded courses other than MM and EWM are "Coming soon": not for sale
  assert((await call("/order", { kind: "course", slug: "sap-fico-recorded", ...buyer })).status >= 400);
  assertEquals((await call("/order", { kind: "course", slug: "sap-fico-live", ...buyer })).status, 200);
});

Deno.test("order -> unpaid verify -> paid verify records one sale -> webhook is idempotent", async () => {
  const r = await call("/order", { kind: "course", slug: "sap-mm-recorded", addons: ["server1"], ...buyer });
  assertEquals(r.status, 200);
  const o = await r.json();
  assertEquals(o.amount, 5899);
  assertEquals(o.payment_session_id, "session_" + o.order_id);
  const sent = orders[o.order_id] as Record<string, any>;
  assertEquals(sent.order_amount, 5899);
  assertEquals(sent.customer_details.customer_phone, "9876543210");
  assert(String(sent.order_meta.return_url).startsWith("https://youronementor.com/thank-you.html?order_id="));

  assertEquals((await (await call("/verify", { order_id: o.order_id })).json()).paid, false);
  assertEquals(tables.leads.length, 0);

  orders[o.order_id].order_status = "PAID";
  const v = await (await call("/verify", { order_id: o.order_id })).json();
  assertEquals([v.paid, v.payment_id, v.amount], [true, "555", 5899]);
  assertEquals(tables.leads.length, 1);
  assertEquals((tables.leads[0].data as Record<string, unknown>).verified, true);

  const ev = JSON.stringify({ type: "PAYMENT_SUCCESS_WEBHOOK", data: { order: { order_id: o.order_id } } });
  const ts = String(Date.now());
  assertEquals((await call("/webhook", ev, { "x-webhook-timestamp": ts, "x-webhook-signature": "bad" })).status, 400);
  const sig = await hmacBase64("secret_test", new TextEncoder().encode(ts + ev));
  assertEquals((await call("/webhook", ev, { "x-webhook-timestamp": ts, "x-webhook-signature": sig })).status, 200);
  assertEquals(tables.leads.length, 1); // still one sale
});

Deno.test("webhook alone settles an order whose browser never came back", async () => {
  const o = await (await call("/order", { kind: "server", module: "mm", duration: "1m", ...buyer })).json();
  orders[o.order_id].order_status = "PAID";
  const ev = JSON.stringify({ type: "PAYMENT_SUCCESS_WEBHOOK", data: { order: { order_id: o.order_id } } });
  const ts = String(Date.now());
  const sig = await hmacBase64("secret_test", new TextEncoder().encode(ts + ev));
  assertEquals((await call("/webhook", ev, { "x-webhook-timestamp": ts, "x-webhook-signature": sig })).status, 200);
  assertEquals(tables.pay_orders.find((r) => r.order_id === o.order_id)?.status, "paid");
});

Deno.test("₹1 owner test only with the secret token", async () => {
  assertEquals((await (await call("/order", { kind: "course", slug: "sap-mm-recorded", test: "guess", ...buyer })).json()).amount, 4999);
  const t = await (await call("/order", { kind: "course", slug: "sap-mm-recorded", test: "owner-token", ...buyer })).json();
  assertEquals(t.amount, 1);
  assert(t.program.startsWith("[TEST ₹1]"));
});

Deno.test("coupon S4B: 3-month MM/SD/FICO/QM/PM server only, ₹1500, max 30 paid sales", async () => {
  const srv = (module: string, duration: string, coupon = "s4b") => ({ kind: "server", module, duration, coupon });
  for (const m of ["mm", "sd", "fico", "qm", "pm"]) assertEquals(price(srv(m, "3m")).amount, 1500);
  assertEquals(price({ kind: "server", module: "mm", duration: "3m" }).amount, 2099);
  for (const bad of [srv("abap", "3m"), srv("ewm", "3m"), srv("mm", "1m"), srv("mm", "3m", "NOPE"),
    { kind: "digital", product: Object.keys((await import("../pay/catalog.json", { with: { type: "json" } })).default.products)[0], coupon: "S4B" },
    { kind: "course", slug: "sap-mm-recorded", coupon: "S4B" }]) {
    let threw = false; try { price(bad); } catch { threw = true; } assert(threw, JSON.stringify(bad));
  }
  const post = (path: string, b: unknown) => handle(new Request("https://x/pay" + path, { method: "POST", body: JSON.stringify(b) }));
  let r = await post("/coupon", srv("sd", "3m"));
  assertEquals(r.status, 200); const j = await r.json(); assertEquals([j.amount, j.list, j.remaining], [1500, 2099, 30]);
  r = await post("/order", { ...srv("qm", "3m"), name: "Asha", email: "asha@example.com", phone: "9876543210" });
  assertEquals(r.status, 200); const o = await r.json(); assertEquals(o.amount, 1500);
  const row = tables.pay_orders.find((x) => x.order_id === o.order_id)!;
  assertEquals((row.data as Record<string, unknown>).coupon, "S4B");
  for (let i = 0; i < 30; i++) tables.pay_orders.push({ order_id: "ttm_fill" + i, status: "paid", test: false, data: { coupon: "S4B" } });
  r = await post("/coupon", srv("mm", "3m")); assertEquals(r.status, 410); await r.body?.cancel();
  r = await post("/order", { ...srv("mm", "3m"), name: "Ravi", email: "ravi@example.com", phone: "9876543211" });
  assertEquals(r.status, 410); await r.body?.cancel();
});
