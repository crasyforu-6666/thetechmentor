// End-to-end tests for the `interview` Edge Function against a real Postgres with the migration and seeds applied.
// Runs with the mock LLM and HS256 test tokens; no network calls.
//
//   TEST_DATABASE_URL=postgres://postgres@127.0.0.1:55432/postgres \
//     deno test --allow-all --config supabase/functions/interview/deno.json supabase/functions/tests/interview-test.ts

// node:assert so the tests run without jsr.io access.
import { deepStrictEqual as assertEquals, ok as assert } from "node:assert";
import { SignJWT } from "jose";

const DB = Deno.env.get("TEST_DATABASE_URL") ?? "postgres://postgres@127.0.0.1:55432/postgres";
const SECRET = "test-secret-at-least-32-characters-long!!";
Object.entries({
  SUPABASE_DB_URL: DB, ENVIRONMENT: "test", MOCK_LLM: "true", JWT_SECRET: SECRET, ESCALATION_WAIT_SECONDS: "8",
  FINISH_WAIT_SECONDS: "10", CASHFREE_APP_ID: "cf_test_app", CASHFREE_SECRET_KEY: "cf_test_secret",
}).forEach(([k, v]) => Deno.env.set(k, v));

const { handle } = await import("../interview/handler.ts");
const { sql } = await import("../interview/db.ts");
const { drainBackground } = await import("../interview/engine.ts");

const BASE = "http://localhost/functions/v1/interview";
const ORIGIN = "https://youronementor.com";

async function token(sub: string, extra: Record<string, unknown> = {}) {
  return await new SignJWT({ email: `${sub.slice(0, 8)}@example.com`, user_metadata: { full_name: "Test Candidate" }, ...extra })
    .setProtectedHeader({ alg: "HS256" }).setSubject(sub).setAudience("authenticated")
    .setExpirationTime("1h").setIssuedAt().sign(new TextEncoder().encode(SECRET));
}

async function newUser(extra: Record<string, unknown> = {}) {
  const id = crypto.randomUUID();
  await sql`insert into auth.users (id) values (${id})`;
  return { id, tok: await token(id, extra) };
}

async function call(method: string, path: string, tok?: string, body?: unknown, headers: Record<string, string> = {}) {
  const r = await handle(new Request(BASE + path, {
    method,
    headers: { Origin: ORIGIN, ...(tok ? { Authorization: `Bearer ${tok}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}), ...headers },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  }));
  return r;
}

async function getJson(method: string, path: string, tok?: string, body?: unknown) {
  const r = await call(method, path, tok, body);
  return { status: r.status, body: await r.json(), headers: r.headers };
}

type Ev = { event: string; data: Record<string, unknown> };
async function sse(method: string, path: string, tok: string, body?: unknown): Promise<{ status: number; events: Ev[] }> {
  const r = await call(method, path, tok, body);
  if (r.headers.get("content-type")?.startsWith("application/json")) return { status: r.status, events: [{ event: "http", data: await r.json() }] };
  const text = await r.text();
  const events = text.split("\n\n").filter(Boolean).map((block) => {
    const ev = block.match(/^event: (.*)$/m)![1];
    return { event: ev, data: JSON.parse(block.match(/^data: (.*)$/m)![1]) };
  });
  await drainBackground();
  return { status: r.status, events };
}

/** A strong answer for the current question: names every artifact in the key and gives a detailed project example. */
async function strongAnswer(sessionId: string): Promise<string> {
  const [row] = await sql<{ expected_answer: Record<string, Record<string, string[]>> }[]>`
    select q.expected_answer from interview.turns t join interview.questions q on q.id = t.question_id
    where t.session_id = ${sessionId} order by t.position desc limit 1`;
  const a = row.expected_answer.part_2_artifacts;
  const arts = [...a.tcodes, ...a.tables, ...a.reports].join(", ");
  const filler = "We explained the business process, the configuration and the reasons behind every design choice to the client. ".repeat(12);
  return `${filler} The key artifacts are ${arts}. In my project for a pharma client we had a go-live issue during cutover, ` +
    `we did a root-cause analysis in the support ticket and fixed it in two days, and the plant ran without stock errors after that.`;
}

Deno.test({
  name: "interview edge function",
  sanitizeResources: false,
  sanitizeOps: false,
  fn: async (t) => {
    await t.step("public endpoints and CORS", async () => {
      const h = await getJson("GET", "/health");
      assertEquals(h.body.status, "ok");
      assertEquals(h.headers.get("access-control-allow-origin"), ORIGIN);
      const plans = await getJson("GET", "/plans");
      assertEquals(plans.body.plans.map((p: { key: string }) => p.key), ["pro_yearly", "pro_monthly", "unlimited_yearly", "unlimited_monthly"]);
      assertEquals(plans.body.plans[0].price_per_month_inr, 499);
      assertEquals(plans.body.plans[0].billed_inr, 5988);
      assertEquals(plans.body.payments_enabled, true);
      const mods = await getJson("GET", "/modules");
      assertEquals(mods.body.length, 8);
      assertEquals(mods.body.find((m: { module: string }) => m.module === "SAP_MM").questions, 50);
      const pre = await call("OPTIONS", "/sessions");
      assertEquals(pre.status, 200);
      assert(pre.headers.get("access-control-allow-headers")!.includes("authorization"));
      // also reachable with the old /api/v1 prefix
      assertEquals((await getJson("GET", "/api/v1/health")).status, 200);
    });

    await t.step("auth is required and checked", async () => {
      assertEquals((await getJson("GET", "/me/plan")).status, 401);
      assertEquals((await getJson("GET", "/me/plan", "not-a-jwt")).status, 401);
      const wrong = await new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setSubject(crypto.randomUUID())
        .setAudience("authenticated").setExpirationTime("1h").sign(new TextEncoder().encode("another-secret-of-32-characters!!!"));
      assertEquals((await getJson("GET", "/me/plan", wrong)).status, 401);
    });

    await t.step("free interview: 4 basic questions, canned turns, probe, scorecard, once per account", async () => {
      const u = await newUser();
      const plan = await getJson("GET", "/me/plan", u.tok);
      assertEquals(plan.body.plan, "free");
      assertEquals(plan.body.free_interviews_left, 1);

      // whatever level is picked, the free interview asks basic (0-2 years) questions
      const c = await getJson("POST", "/sessions", u.tok, { module: "SAP_MM", experience_tier: "7-10_years", num_questions: 10 });
      assertEquals(c.status, 201);
      assertEquals(c.body.num_questions, 4);
      assertEquals(c.body.experience_tier, "0-2_years");
      assertEquals(c.body.access, "free");
      const id = c.body.session_id;

      const start = await sse("POST", `/sessions/${id}/start`, u.tok);
      const names = start.events.map((e) => e.event);
      assertEquals(names.at(-1), "done");
      assert(names.includes("token") && names.includes("question"));
      assert(String(start.events.find((e) => e.event === "token")!.data.text).startsWith("Hello Test"));
      assertEquals((await getJson("POST", `/sessions/${id}/start`, u.tok)).status, 409);

      const st = await getJson("GET", `/sessions/${id}`, u.tok);
      assertEquals(st.body.phase, "awaiting_answer");
      assertEquals(st.body.position, 1);
      assert(st.body.current_question.length > 20);
      assert(!("expected_answer" in st.body));

      // a middling answer -> the (mock) probe decision asks the suggested probe
      const a1 = await sse("POST", `/sessions/${id}/answer`, u.tok, { answer: "The process starts with a purchase requisition and then a purchase order is created for the vendor." });
      const probe = a1.events.find((e) => e.event === "probe");
      assert(probe, "expected a probe");
      assertEquals((await getJson("GET", `/sessions/${id}`, u.tok)).body.current_probe, probe!.data.text);
      const a1b = await sse("POST", `/sessions/${id}/answer`, u.tok, { answer: "I don't know" });
      const q2 = a1b.events.find((e) => e.event === "question");
      assertEquals(q2?.data.position, 2);

      let a2 = await sse("POST", `/sessions/${id}/answer`, u.tok, { answer: await strongAnswer(id) });
      for (let i = 0; i < 6 && a2.events.filter((e) => e.event === "state").at(-1)!.data.phase !== "interview_over"; i++) {
        a2 = await sse("POST", `/sessions/${id}/answer`, u.tok, { answer: await strongAnswer(id) });
      }
      const last = a2.events.filter((e) => e.event === "state").at(-1)!;
      assertEquals(last.data.phase, "interview_over");
      assertEquals((await getJson("POST", `/sessions/${id}/answer`, u.tok, { answer: "more" })).status, 409);

      const card = await getJson("POST", `/sessions/${id}/finish`, u.tok);
      assertEquals(card.status, 200);
      assertEquals(card.body.title, "YourOneMentor Readiness Scorecard");
      assertEquals(card.body.questions_graded, 4);
      assertEquals(card.body.questions.length, 4);
      assertEquals(card.body.access, "free");
      assertEquals(card.body.full_interview, false);
      assert(card.body.upgrade.plans.length === 4);
      // the ₹599 Full Mock Interview is offered after the free one
      const featured = card.body.upgrade.passes.find((p: { featured: boolean }) => p.featured);
      assertEquals([featured.key, featured.price_inr, featured.interviews], ["pro_interview", 599, 1]);
      assert(card.body.overall_score > 0 && card.body.overall_score <= 10);
      // idempotent, and available on GET
      assertEquals((await getJson("POST", `/sessions/${id}/finish`, u.tok)).body.overall_score, card.body.overall_score);
      assertEquals((await getJson("GET", `/sessions/${id}/scorecard`, u.tok)).body.overall_score, card.body.overall_score);
      // free turns spend no AI tokens on small talk; graded with the mock -> zero cost
      const list = await getJson("GET", "/sessions", u.tok);
      assertEquals(list.body[0].status, "completed");

      // other users cannot see it
      const other = await newUser();
      assertEquals((await getJson("GET", `/sessions/${id}`, other.tok)).status, 404);

      // one free interview per account, ever
      assertEquals((await getJson("GET", "/me/plan", u.tok)).body.free_interviews_left, 0);
      const blocked = await getJson("POST", "/sessions", u.tok, { module: "SAP_SD", experience_tier: "2-5_years" });
      assertEquals(blocked.status, 402);
      assertEquals(blocked.body.detail.code, "upgrade_required");
      assert(blocked.body.detail.upgrade.plans.length === 4);
    });

    await t.step("pro interview: escalation after two strong answers, one turn at a time", async () => {
      const u = await newUser({ plan: "pro" });
      const plan = await getJson("GET", "/me/plan", u.tok);
      assertEquals(plan.body.plan, "pro");
      assertEquals(plan.body.interviews_left, 10);
      assertEquals(plan.body.upgrade.plans.map((p: { tier: string }) => p.tier), ["unlimited", "unlimited"]);

      const c = await getJson("POST", "/sessions", u.tok, { module: "SAP_FICO", experience_tier: "2-5_years", num_questions: 5, candidate_name: "Priya Sharma" });
      assertEquals(c.body.num_questions, 5);
      assertEquals(c.body.access, "pro");
      const id = c.body.session_id;
      await sse("POST", `/sessions/${id}/start`, u.tok);

      // two concurrent answers: one runs, the other gets 409
      const ans = await strongAnswer(id);
      const [r1, r2] = await Promise.all([call("POST", `/sessions/${id}/answer`, u.tok, { answer: ans }), call("POST", `/sessions/${id}/answer`, u.tok, { answer: ans })]);
      assertEquals([r1.status, r2.status].sort(), [200, 409]);
      await (r1.status === 200 ? r1 : r2).text();
      await (r1.status === 200 ? r2 : r1).body?.cancel();
      await drainBackground();

      const a2 = await sse("POST", `/sessions/${id}/answer`, u.tok, { answer: await strongAnswer(id) });
      assert(a2.events.some((e) => e.event === "question"));
      const rows = await sql<{ position: number; experience_tier: string; escalated: boolean; total_score: number | null }[]>`
        select position, experience_tier, escalated, total_score from interview.turns where session_id = ${id} order by position`;
      assertEquals(rows.length, 3);
      assert(rows[0].total_score! >= 8.5 && rows[1].total_score! >= 8.5, `scores ${rows.map((r) => r.total_score)}`);
      assertEquals(rows[2].escalated, true);
      assertEquals(rows[2].experience_tier, "5-7_years");
      const [s] = await sql<{ escalations: number; highest_tier: string }[]>`select escalations, highest_tier from interview.sessions where id = ${id}`;
      assertEquals(s.escalations, 1);
      assertEquals(s.highest_tier, "5-7_years");

      // early finish is allowed
      const card = await getJson("POST", `/sessions/${id}/finish`, u.tok);
      assertEquals(card.body.questions_answered, 2);
      assertEquals(card.body.questions_planned, 5);
      assertEquals(card.body.escalations, 1);
      assertEquals(card.body.upgrade, null);
      assertEquals(card.body.band, "Client-Ready");

      const [usage] = await sql<{ n: number }[]>`select count(*)::int as n from interview.sessions where user_id = ${u.id}`;
      assertEquals(usage.n, 1);
      assertEquals((await getJson("GET", "/me/plan", u.tok)).body.interviews_left, 9);
    });

    await t.step("validation", async () => {
      const u = await newUser({ plan: "pro" });
      assertEquals((await getJson("POST", "/sessions", u.tok, { module: "MM", experience_tier: "0-2_years" })).status, 422);
      assertEquals((await getJson("POST", "/sessions", u.tok, { module: "SAP_MM", experience_tier: "3_years" })).status, 422);
      assertEquals((await getJson("POST", "/sessions", u.tok, { module: "SAP_XX", experience_tier: "0-2_years" })).status, 404);
      assertEquals((await getJson("POST", "/sessions", u.tok, { module: "SAP_MM", experience_tier: "0-2_years", num_questions: 99 })).status, 422);
      assertEquals((await getJson("POST", "/sessions", u.tok, "not json")).status, 422);
      assertEquals((await getJson("GET", "/sessions/not-a-uuid", u.tok)).status, 404);
    });

    await t.step("billing: subscribe, verify, upgrade, webhook", async () => {
      const cfk = fakeCashfree();
      try {
        const u = await newUser();
        assertEquals((await getJson("POST", "/billing/subscribe", u.tok, { plan: "pro_yearly" })).body.detail.code, "phone_required");
        const s = await getJson("POST", "/billing/subscribe", u.tok, { plan: "pro_yearly", phone: "98765 43210" });
        assertEquals(s.status, 200);
        assertEquals(s.body.checkout.kind, "subscription");
        assertEquals(s.body.checkout.mode, "production");
        assert(s.body.checkout.description.includes("₹5,988/year"));
        const sid = s.body.subscription_id;
        const sent = cfk.subs[sid] as Record<string, any>;
        assertEquals(sent.plan_details.plan_id, "ttm_pro_yearly_5988");
        assertEquals(sent.authorization_details.authorization_amount, 5988);
        assertEquals(sent.customer_details.customer_phone, "9876543210");
        const plan = cfk.plans["ttm_pro_yearly_5988"] as Record<string, any>;
        assertEquals([plan.plan_type, plan.plan_recurring_amount, plan.plan_interval_type], ["PERIODIC", 5988, "YEAR"]);

        // not authorised yet: still free, reported as pending
        const pending = await getJson("POST", "/billing/verify", u.tok, { subscription_id: sid });
        assertEquals([pending.body.plan, pending.body.pending], ["free", true]);
        const stranger = await newUser();
        assertEquals((await getJson("POST", "/billing/verify", stranger.tok, { subscription_id: sid })).status, 404);

        cfk.activate(sid, 365);
        const v = await getJson("POST", "/billing/verify", u.tok, { subscription_id: sid });
        assertEquals(v.status, 200);
        assertEquals(v.body.plan, "pro");
        assertEquals(v.body.plan_key, "pro_yearly");
        assertEquals(v.body.billing, "yearly");
        assert(new Date(v.body.pro_until).getTime() > Date.now() + 360 * 86400_000);
        assertEquals((await getJson("POST", "/billing/subscribe", u.tok, { plan: "pro_monthly", phone: "9876543210" })).status, 409);

        // upgrade to Unlimited: the old Pro subscription stops renewing
        const up = await getJson("POST", "/billing/subscribe", u.tok, { plan: "unlimited_monthly", phone: "9876543210" });
        cfk.activate(up.body.subscription_id, 30);
        const v2 = await getJson("POST", "/billing/verify", u.tok, { subscription_id: up.body.subscription_id });
        assertEquals(v2.body.plan, "unlimited");
        assertEquals(v2.body.interviews_per_month, 30);
        assert(cfk.calls.includes(`POST /subscriptions/${sid}/manage`));
        assertEquals(v2.body.upgrade, null);

        // webhook: signed, and the state is read back from Cashfree
        const w = await newUser();
        const ws = await getJson("POST", "/billing/subscribe", w.tok, { plan: "unlimited_yearly", phone: "9876543210" });
        const hookId = ws.body.subscription_id;
        cfk.activate(hookId, 365);
        const event = JSON.stringify({ type: "SUBSCRIPTION_STATUS_CHANGED", data: { subscription_details: { subscription_id: hookId, subscription_status: "ACTIVE" } } });
        assertEquals((await call("POST", "/billing/webhook", undefined, event, cfk.sign(event, "bad"))).status, 400);
        const ok = await call("POST", "/billing/webhook", undefined, event, await cfk.sign(event));
        assertEquals(ok.status, 200);
        await ok.body?.cancel();
        const wp = await getJson("GET", "/me/plan", w.tok);
        assertEquals(wp.body.plan, "unlimited");
        assertEquals(wp.body.plan_key, "unlimited_yearly");
        // a failed renewal (ON_HOLD) keeps the paid period
        cfk.subs[hookId].subscription_status = "ON_HOLD";
        const late = JSON.stringify({ type: "SUBSCRIPTION_PAYMENT_FAILED", data: { subscription_id: hookId } });
        const lr = await call("POST", "/billing/webhook", undefined, late, await cfk.sign(late));
        await lr.body?.cancel();
        const held = await getJson("GET", "/me/plan", w.tok);
        assertEquals([held.body.plan, held.body.subscription_status], ["unlimited", "pending"]);

        // cancel: no more renewals, access until the period ends
        const c = await getJson("POST", "/billing/cancel", u.tok);
        assertEquals(c.status, 200);
        assertEquals(c.body.plan, "unlimited");
      } finally {
        cfk.restore();
      }
    });

    await t.step("day / week pass: order, verify, interviews, webhook", async () => {
      const cfk = fakeCashfree();
      try {
        const plans = await getJson("GET", "/plans");
        assertEquals(plans.body.passes.map((p: { key: string }) => p.key), ["day_pass", "week_pass", "pro_interview"]);
        assertEquals(plans.body.passes[0].price_inr, 149);
        assertEquals(plans.body.passes[0].interviews, 3);
        assertEquals(plans.body.passes[1].valid_for, "7 days");

        const u = await newUser();
        assertEquals((await getJson("POST", "/billing/pass", u.tok, { pass: "month_pass", phone: "9876543210" })).status, 422);
        const o = await getJson("POST", "/billing/pass", u.tok, { pass: "day_pass", phone: "9876543210" });
        assertEquals(o.status, 200);
        assertEquals(o.body.checkout.kind, "order");
        const oid = o.body.order_id;
        assertEquals((cfk.orders[oid] as Record<string, unknown>).order_amount, 149);
        assertEquals(o.body.checkout.payment_session_id, "session_" + oid);
        assertEquals((await getJson("GET", "/me/plan", u.tok)).body.plan, "free"); // not paid yet

        const unpaid = await getJson("POST", "/billing/pass/verify", u.tok, { order_id: oid });
        assertEquals([unpaid.body.plan, unpaid.body.pending], ["free", true]);
        cfk.orders[oid].order_status = "PAID";
        const other = await newUser();
        assertEquals((await getJson("POST", "/billing/pass/verify", other.tok, { order_id: oid })).status, 404);
        const v = await getJson("POST", "/billing/pass/verify", u.tok, { order_id: oid });
        assertEquals(v.status, 200);
        assertEquals(v.body.plan, "pro");
        assertEquals(v.body.plan_name, "Day Pass");
        assertEquals(v.body.source, "pass");
        assertEquals(v.body.interviews_per_month, 3);
        assertEquals(v.body.interviews_left, 3);
        const until = new Date(v.body.pass.valid_until).getTime();
        assert(until > Date.now() + 23 * 3600_000 && until < Date.now() + 25 * 3600_000);
        // verifying twice does not extend the pass
        const again = await getJson("POST", "/billing/pass/verify", u.tok, { order_id: oid });
        assertEquals(again.body.pass.valid_until, v.body.pass.valid_until);

        // full-length interviews, counted against the pass
        for (let i = 0; i < 3; i++) {
          const c = await getJson("POST", "/sessions", u.tok, { module: "SAP_MM", experience_tier: "2-5_years" });
          assertEquals(c.status, 201);
          assertEquals(c.body.access, "pro");
          assertEquals(c.body.num_questions, 10);
        }
        const used = await getJson("GET", "/me/plan", u.tok);
        assertEquals(used.body.plan, "free"); // all 3 used: back to the free plan
        const f = await getJson("POST", "/sessions", u.tok, { module: "SAP_MM", experience_tier: "2-5_years" });
        assertEquals(f.body.access, "free");

        // paid while the browser closed: the webhook unlocks it; a pass holder can still buy a subscription
        const w = await newUser();
        const o2 = await getJson("POST", "/billing/pass", w.tok, { pass: "week_pass", phone: "9876543210" });
        const oid2 = o2.body.order_id;
        assertEquals((cfk.orders[oid2] as Record<string, unknown>).order_amount, 1099);
        cfk.orders[oid2].order_status = "PAID";
        const event = JSON.stringify({ type: "PAYMENT_SUCCESS_WEBHOOK", data: { order: { order_id: oid2 }, payment: { payment_status: "SUCCESS" } } });
        const ok = await call("POST", "/billing/webhook", undefined, event, await cfk.sign(event));
        assertEquals(ok.status, 200);
        await ok.body?.cancel();
        const wp = await getJson("GET", "/me/plan", w.tok);
        assertEquals(wp.body.plan_name, "Week Pass");
        assertEquals(wp.body.interviews_per_month, 3);
        assert(wp.body.upgrade.plans.some((p: { key: string }) => p.key === "pro_monthly"));
        assertEquals((await getJson("POST", "/billing/subscribe", w.tok, { plan: "pro_monthly", phone: "9876543210" })).status, 200);
      } finally {
        cfk.restore();
      }
    });

    await t.step("Full Mock Interview (₹599): one long interview from the candidate's level up to senior, report on WhatsApp", async () => {
      const cfk = fakeCashfree();
      try {
        const u = await newUser();
        const o = await getJson("POST", "/billing/pass", u.tok, { pass: "pro_interview", phone: "9876543210" });
        assertEquals(o.status, 200);
        const oid = o.body.order_id;
        assertEquals((cfk.orders[oid] as Record<string, unknown>).order_amount, 599);
        cfk.orders[oid].order_status = "PAID";
        const v = await getJson("POST", "/billing/pass/verify", u.tok, { order_id: oid });
        assertEquals([v.body.plan, v.body.plan_name, v.body.interviews_left], ["pro", "Full Mock Interview", 1]);

        const c = await getJson("POST", "/sessions", u.tok, { module: "SAP_MM", experience_tier: "2-5_years", num_questions: 5 });
        assertEquals(c.status, 201);
        assertEquals([c.body.access, c.body.num_questions, c.body.full_interview], ["pro", 15, true]);
        const id = c.body.session_id;
        const tiers = (await sql<{ experience_tier: string }[]>`
          select q.experience_tier from interview.sessions s, jsonb_array_elements_text(s.plan) code
          join interview.questions q on q.question_code = code where s.id = ${id}`).map((r) => r.experience_tier);
        assertEquals(tiers.length, 15);
        assert(!tiers.includes("0-2_years"), "starts at the candidate's level");
        assert(tiers.includes("10+_years"), "climbs to senior questions");

        await sse("POST", `/sessions/${id}/start`, u.tok);
        await sse("POST", `/sessions/${id}/answer`, u.tok, { answer: await strongAnswer(id) });
        const card = await getJson("POST", `/sessions/${id}/finish`, u.tok);
        assertEquals(card.status, 200);
        assertEquals(card.body.full_interview, true);
        assert(String(card.body.report_whatsapp_url).startsWith("https://wa.me/917848942021?text="));
        const [lead] = await sql<{ type: string; data: { session_id: string } }[]>`
          select type, data from public.leads where data->>'session_id' = ${id}`;
        assertEquals(lead.type, "interview_report");

        // the pass is used up: next interview is the free intro
        const next = await getJson("POST", "/sessions", u.tok, { module: "SAP_MM", experience_tier: "2-5_years" });
        assertEquals([next.body.access, next.body.num_questions], ["free", 4]);
      } finally {
        cfk.restore();
      }
    });

    await sql.end();
  },
});

/** In-memory Cashfree PG API (orders, plans, subscriptions) for the billing tests. */
function fakeCashfree() {
  const realFetch = globalThis.fetch;
  const calls: string[] = [];
  const orders: Record<string, Record<string, unknown>> = {};
  const plans: Record<string, Record<string, unknown>> = {};
  const subs: Record<string, Record<string, unknown>> = {};
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!url.startsWith("https://api.cashfree.com/pg")) return realFetch(input, init);
    assertEquals(new Headers(init?.headers).get("x-client-secret"), "cf_test_secret");
    const method = init?.method ?? "GET";
    const path = url.replace("https://api.cashfree.com/pg", "");
    calls.push(`${method} ${path}`);
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    const nf = () => Response.json({ message: "not found" }, { status: 404 });
    if (method === "POST" && path === "/orders") {
      orders[body.order_id] = { ...body, order_status: "ACTIVE", cf_order_id: 1, payment_session_id: "session_" + body.order_id };
      return Response.json(orders[body.order_id]);
    }
    let m = /^\/orders\/([^/]+)(\/payments)?$/.exec(path);
    if (m) {
      const o = orders[m[1]];
      if (!o) return nf();
      return Response.json(m[2] ? (o.order_status === "PAID" ? [{ cf_payment_id: 777, payment_status: "SUCCESS" }] : []) : o);
    }
    if (method === "POST" && path === "/plans") { plans[body.plan_id] = { ...body, plan_status: "ACTIVE" }; return Response.json(plans[body.plan_id]); }
    m = /^\/plans\/([^/]+)$/.exec(path);
    if (m) return plans[m[1]] ? Response.json(plans[m[1]]) : nf();
    if (method === "POST" && path === "/subscriptions") {
      subs[body.subscription_id] = { ...body, subscription_status: "INITIALIZED", subscription_session_id: "sub_session", next_schedule_date: null,
        plan_details: { ...plans[body.plan_details.plan_id] }, authorisation_details: { authorization_status: "PENDING" } };
      return Response.json(subs[body.subscription_id]);
    }
    m = /^\/subscriptions\/([^/]+)(\/manage)?$/.exec(path);
    if (m) {
      const s = subs[m[1]];
      if (!s) return nf();
      if (m[2] && body.action === "CANCEL") s.subscription_status = "CANCELLED";
      return Response.json(s);
    }
    return new Response("not stubbed", { status: 500 });
  }) as typeof fetch;
  return {
    calls, orders, plans, subs,
    activate(id: string, days: number) {
      Object.assign(subs[id], { subscription_status: "ACTIVE", next_schedule_date: new Date(Date.now() + days * 86400_000).toISOString(),
        authorisation_details: { authorization_status: "ACTIVE" } });
    },
    // deno-lint-ignore no-explicit-any
    sign(body: string, forced?: string): any {
      const ts = String(Date.now());
      if (forced) return { "x-webhook-timestamp": ts, "x-webhook-signature": forced };
      return hmacB64("cf_test_secret", ts + body).then((sig) => ({ "x-webhook-timestamp": ts, "x-webhook-signature": sig }));
    },
    restore() { globalThis.fetch = realFetch; },
  };
}

async function hmacB64(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)))));
}
