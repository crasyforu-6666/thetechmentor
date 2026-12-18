// `pay` Edge Function: Cashfree checkout for courses, digital products and practice servers on youronementor.com.
//
//   POST /order    {kind, ...item, name, email, phone, test?}  -> {order_id, payment_session_id, mode, amount, program}
//   POST /verify   {order_id}                                  -> {paid, status, order_id, payment_id, amount, program, format}
//   POST /webhook  Cashfree payment webhook (signed)           -> {ok}
//   GET  /health
//
// The amount always comes from catalog.json (built from the site's own price list), never from the browser.
// A sale is saved (pay_orders.status = 'paid' + a "sale" row in public.leads) only after Cashfree says the order is PAID,
// whether the browser comes back to /verify or only the webhook arrives.
import { createClient } from "npm:@supabase/supabase-js@2";
import { cashfree, CashfreeError, cf, cfNote, cfPhone, readWebhook } from "../_shared/cashfree.ts";
import catalog from "./catalog.json" with { type: "json" };
import coupons from "./coupons.json" with { type: "json" };

type Catalog = {
  courses: Record<string, { name: string; short: string; format: string; label: string; amount: number }>;
  addons: { id: string; group: string; short: string; price: number; ask: string }[];
  products: Record<string, { title: string; amount: number }>;
  server: {
    title: string;
    modules: Record<string, { label: string; tier: string }>;
    durations: Record<string, { label: string }>;
    pricing: Record<string, Record<string, number>>;
  };
};
const C = catalog as Catalog;
type Coupon = { kind: string; duration: string; modules: string[]; amount: number; limit: number };
const COUPONS = coupons as Record<string, Coupon>;

const SITE = Deno.env.get("PAY_SITE_URL") ?? "https://youronementor.com";
const TEST_TOKEN = Deno.env.get("PAY_TEST_TOKEN") ?? ""; // ?paytest=<token> on the site charges ₹1 (owner test)
// deno-lint-ignore no-explicit-any
let _db: any = null;
// deno-lint-ignore no-explicit-any
const db = (): any =>
  _db ??= createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

/** Tests swap in an in-memory database. */
// deno-lint-ignore no-explicit-any
export const setDb = (d: any) => { _db = d; };

class Bad extends Error {
  constructor(public status: number, msg: string) { super(msg); }
}

function cors(req: Request): Record<string, string> {
  const o = req.headers.get("origin") ?? "";
  const ok = /^https:\/\/([a-z0-9-]+\.)*youronementor\.com$/.test(o) || /^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(o) ||
    /^http:\/\/localhost:\d+$/.test(o);
  return {
    "Access-Control-Allow-Origin": ok ? o : SITE,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}
const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const emailOk = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) && e.length >= 6 && e.length <= 100;

type Priced = {
  kind: "course" | "digital" | "server"; item: string; program: string; amount: number; format: string | null; addons: string[];
  coupon?: string; list?: number;
};

/** Checks a coupon against the item; throws a clear message when it does not apply. */
function couponFor(code: string, kind: string, module: string, duration: string): Coupon {
  const c = COUPONS[code];
  if (!c) throw new Bad(422, "Invalid coupon code");
  if (c.kind !== kind || c.duration !== duration || !c.modules.includes(module)) {
    throw new Bad(422, `Coupon ${code} is valid only for the 3-month server of ${c.modules.map((m) => m.toUpperCase()).join(", ")}`);
  }
  return c;
}

/** Paid (non-test) sales that used the coupon, and how many are left. */
async function couponLeft(code: string): Promise<number> {
  const c = COUPONS[code];
  const { count, error } = await db().from("pay_orders").select("order_id", { count: "exact", head: true })
    .eq("status", "paid").eq("test", false).eq("data->>coupon", code);
  if (error) { console.error("coupon count", error.message); throw new Bad(500, "Could not check the coupon, please try again"); }
  return Math.max(0, c.limit - (count ?? 0));
}

/** Preview for the checkout: is the coupon valid for this item, and what is the price. */
async function checkCoupon(b: Record<string, unknown>) {
  const p = price(b);
  if (!p.coupon) throw new Bad(422, "Enter a coupon code");
  const left = await couponLeft(p.coupon);
  if (left <= 0) throw new Bad(410, `Coupon ${p.coupon} is sold out`);
  return { ok: true, coupon: p.coupon, amount: p.amount, list: p.list, remaining: left };
}

/** Works out what is being bought and what it costs, from the server's price list only. */
export function price(b: Record<string, unknown>): Priced {
  const kind = str(b.kind, 20);
  if (kind !== "server" && str(b.coupon, 30)) couponFor(str(b.coupon, 30).toUpperCase(), kind, "", "");
  if (kind === "course") {
    const slug = str(b.slug, 80);
    const course = C.courses[slug];
    if (!course) throw new Bad(422, "Unknown course");
    const wanted = Array.isArray(b.addons) ? b.addons.map((a) => String(a)) : [];
    const extras = course.format === "recorded" ? C.addons.filter((a) => wanted.includes(a.id)) : [];
    if (new Set(extras.map((a) => a.group)).size !== extras.length) throw new Bad(422, "Pick one option per add-on group");
    return {
      kind, item: slug, format: course.format, addons: extras.map((a) => a.id),
      amount: course.amount + extras.reduce((n, a) => n + a.price, 0),
      program: `${course.short} — ${course.label}` + extras.map((a) => ` + ${a.short}`).join(""),
    };
  }
  if (kind === "digital") {
    const id = str(b.product, 80);
    const p = C.products[id];
    if (!p) throw new Bad(422, "Unknown product");
    return { kind, item: id, format: null, addons: [], amount: p.amount, program: `Digital: ${p.title}` };
  }
  if (kind === "server") {
    const mod = C.server.modules[str(b.module, 40)], dur = C.server.durations[str(b.duration, 10)];
    const amount = mod && dur ? C.server.pricing[mod.tier]?.[str(b.duration, 10)] : undefined;
    if (!mod || !dur || !amount) throw new Bad(422, "Unknown server plan");
    const program = `Digital: ${C.server.title} — ${mod.label} — ${dur.label}`;
    const item = `${str(b.module, 40)}:${str(b.duration, 10)}`;
    const code = str(b.coupon, 30).toUpperCase();
    if (code) {
      const c = couponFor(code, kind, str(b.module, 40), str(b.duration, 10));
      return { kind, item, format: null, addons: [], amount: c.amount, list: amount, coupon: code, program: `${program} (coupon ${code})` };
    }
    return { kind, item, format: null, addons: [], amount, program };
  }
  throw new Bad(422, "kind must be course, digital or server");
}

async function createOrder(req: Request, b: Record<string, unknown>) {
  if (!cashfree.ready) throw new Bad(503, "Payments are not set up yet");
  const p = price(b);
  if (p.coupon && await couponLeft(p.coupon) <= 0) throw new Bad(410, `Coupon ${p.coupon} is sold out`);
  const name = str(b.name, 100), email = str(b.email, 100), phone = cfPhone(str(b.phone, 30));
  if (name.length < 2) throw new Bad(422, "Please enter your name");
  if (!emailOk(email)) throw new Bad(422, "Please enter a valid email");
  if (!phone) throw new Bad(422, "Please enter a valid WhatsApp number");
  const test = Boolean(TEST_TOKEN) && str(b.test, 200) === TEST_TOKEN;
  const amount = test ? 1 : p.amount;
  const program = (test ? "[TEST ₹1] " : "") + p.program;
  const orderId = `ttm_${Date.now().toString(36)}_${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;

  const { error } = await db().from("pay_orders").insert({
    order_id: orderId, kind: p.kind, item: p.item, program: program.slice(0, 300), amount_inr: amount, name, email,
    phone, format: p.format, addons: p.addons, test, data: { page: str(b.page, 300), list_amount: p.list ?? p.amount, ...(p.coupon ? { coupon: p.coupon } : {}) },
  });
  if (error) { console.error("pay_orders insert", error.message); throw new Bad(500, "Could not start the payment, please try again"); }

  const origin = req.headers.get("origin") ?? "";
  const returnBase = /^https:\/\/([a-z0-9-]+\.)*youronementor\.com$|^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(origin) ? origin : SITE;
  const fnUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/pay`;
  let order: Record<string, unknown>;
  try {
    order = await cf("POST", "/orders", {
      order_id: orderId,
      order_amount: amount,
      order_currency: "INR",
      customer_details: { customer_id: `cust${phone.replace(/\D/g, "")}`.slice(0, 50), customer_name: name, customer_email: email, customer_phone: phone },
      order_meta: {
        return_url: `${returnBase}/thank-you.html?order_id={order_id}`,
        notify_url: `${fnUrl}/webhook`,
      },
      order_note: cfNote(program) || "theTechMentor order",
      order_tags: { kind: p.kind, item: p.item.slice(0, 200), source: "youronementor.com" },
    }, orderId);
  } catch (e) {
    if (e instanceof CashfreeError) throw new Bad(502, "Payment service refused the request, please try again");
    throw e;
  }
  return { order_id: orderId, payment_session_id: order.payment_session_id, mode: cashfree.mode, amount, program, format: p.format, coupon: p.coupon ?? null };
}

/** Asks Cashfree for the order; if PAID, records the sale once. Safe to call any number of times. */
export async function settle(orderId: string) {
  const { data: row } = await db().from("pay_orders").select("*").eq("order_id", orderId).maybeSingle();
  if (!row) throw new Bad(404, "Order not found");
  const view = (paid: boolean, status: string, paymentId: string | null) => ({
    paid, status, order_id: orderId, payment_id: paymentId, amount: Number(row.amount_inr), program: row.program,
    format: row.format, name: row.name,
  });
  if (row.status === "paid") return view(true, "PAID", row.cf_payment_id);
  const order = await cf("GET", `/orders/${encodeURIComponent(orderId)}`);
  const status = String(order.order_status ?? "");
  if (status !== "PAID" || Number(order.order_amount) < Number(row.amount_inr)) return view(false, status, null);
  let paymentId: string | null = null;
  try {
    const pays = await cf("GET", `/orders/${encodeURIComponent(orderId)}/payments`) as unknown as Record<string, unknown>[];
    const ok = (Array.isArray(pays) ? pays : []).find((x) => x.payment_status === "SUCCESS");
    paymentId = ok ? String(ok.cf_payment_id) : null;
  } catch { /* the order is PAID either way */ }
  const { data: won } = await db().from("pay_orders")
    .update({ status: "paid", cf_payment_id: paymentId, paid_at: new Date().toISOString() })
    .eq("order_id", orderId).eq("status", "created").select("order_id");
  if (won && won.length) {
    // First to settle it: add the verified sale to the admin dashboard's leads.
    const { error } = await db().from("leads").insert({
      type: "sale", name: row.name, email: row.email, phone: row.phone, interest: String(row.program).slice(0, 200),
      page: String(row.data?.page ?? "").slice(0, 500) || null, source: "cashfree",
      data: { verified: true, provider: "cashfree", order_id: orderId, payment_id: paymentId, amount: Number(row.amount_inr), program: row.program, status: "Paid", test: row.test },
    });
    if (error) console.error("leads sale insert", error.message);
  }
  return view(true, "PAID", paymentId);
}

async function webhook(req: Request) {
  const event = await readWebhook(req);
  if (!event) throw new Bad(400, "Bad signature");
  // deno-lint-ignore no-explicit-any
  const orderId = String((event as any)?.data?.order?.order_id ?? "");
  if (String(event.type ?? "").startsWith("PAYMENT_SUCCESS") && orderId.startsWith("ttm_")) {
    try { await settle(orderId); } catch (e) { if (!(e instanceof Bad && e.status === 404)) throw e; }
  }
  return { ok: true };
}

async function body(req: Request): Promise<Record<string, unknown>> {
  try {
    const b = await req.json();
    if (b && typeof b === "object" && !Array.isArray(b)) return b as Record<string, unknown>;
  } catch { /* fall through */ }
  throw new Bad(422, "Request body must be a JSON object");
}

export async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  const path = new URL(req.url).pathname.replace(/\/+$/, "").replace(/^(\/functions\/v1)?\/pay/, "") || "/";
  try {
    if (req.method === "GET" && path === "/health") return json(req, { ok: true, payments: cashfree.ready, mode: cashfree.mode });
    if (req.method === "POST" && path === "/coupon") return json(req, await checkCoupon(await body(req)));
    if (req.method === "POST" && path === "/order") return json(req, await createOrder(req, await body(req)));
    if (req.method === "POST" && path === "/verify") {
      const id = str((await body(req)).order_id, 60);
      if (!/^ttm_[a-z0-9_]+$/.test(id)) throw new Bad(422, "Bad order id");
      return json(req, await settle(id));
    }
    if (req.method === "POST" && path === "/webhook") return json(req, await webhook(req));
    return json(req, { detail: "Not found" }, 404);
  } catch (e) {
    if (e instanceof Bad) return json(req, { detail: e.message }, e.status);
    if (e instanceof CashfreeError) return json(req, { detail: "Payment service is unreachable, please try again" }, 502);
    console.error("pay error", e);
    return json(req, { detail: "Something went wrong, please try again" }, 500);
  }
}
