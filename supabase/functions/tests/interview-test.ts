// End-to-end tests for the `interview` Edge Function against a real Postgres with the migration and seeds applied.
// Runs with the mock LLM and HS256 test tokens; no network calls.
//
//   TEST_DATABASE_URL=postgres://postgres@127.0.0.1:55432/postgres \
//     deno test --allow-all --config supabase/functions/interview/deno.json supabase/functions/tests/interview-test.ts

import { assert, assertEquals } from "jsr:@std/assert@1";
import { SignJWT } from "jose";

const DB = Deno.env.get("TEST_DATABASE_URL") ?? "postgres://postgres@127.0.0.1:55432/postgres";
const SECRET = "test-secret-at-least-32-characters-long!!";
Object.entries({
  SUPABASE_DB_URL: DB, ENVIRONMENT: "test", MOCK_LLM: "true", JWT_SECRET: SECRET, ESCALATION_WAIT_SECONDS: "8",
  FINISH_WAIT_SECONDS: "10", RAZORPAY_KEY_ID: "rzp_test_key", RAZORPAY_KEY_SECRET: "rzp_test_secret",
  RAZORPAY_WEBHOOK_SECRET: "whsec_test", RAZORPAY_PLAN_PRO_MONTHLY: "plan_pro_m", RAZORPAY_PLAN_PRO_YEARLY: "plan_pro_y",
  RAZORPAY_PLAN_UNLIMITED_MONTHLY: "plan_unl_m", RAZORPAY_PLAN_UNLIMITED_YEARLY: "plan_unl_y",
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

    await t.step("free interview: 2 questions, canned turns, probe, scorecard, monthly limit", async () => {
      const u = await newUser();
      const plan = await getJson("GET", "/me/plan", u.tok);
      assertEquals(plan.body.plan, "free");
      assertEquals(plan.body.free_interviews_left, 3);

      const c = await getJson("POST", "/sessions", u.tok, { module: "SAP_MM", experience_tier: "0-2_years", num_questions: 10 });
      assertEquals(c.status, 201);
      assertEquals(c.body.num_questions, 2);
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

      const a2 = await sse("POST", `/sessions/${id}/answer`, u.tok, { answer: await strongAnswer(id) });
      const last = a2.events.filter((e) => e.event === "state").at(-1)!;
      assertEquals(last.data.phase, "interview_over");
      assertEquals((await getJson("POST", `/sessions/${id}/answer`, u.tok, { answer: "more" })).status, 409);

      const card = await getJson("POST", `/sessions/${id}/finish`, u.tok);
      assertEquals(card.status, 200);
      assertEquals(card.body.title, "YourOneMentor Readiness Scorecard");
      assertEquals(card.body.questions_graded, 2);
      assertEquals(card.body.questions.length, 2);
      assertEquals(card.body.access, "free");
      assert(card.body.upgrade.plans.length === 4);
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

      // monthly free limit: 3
      for (let i = 0; i < 2; i++) assertEquals((await getJson("POST", "/sessions", u.tok, { module: "SAP_SD", experience_tier: "2-5_years" })).status, 201);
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
      const realFetch = globalThis.fetch;
      const calls: string[] = [];
      const subs: Record<string, Record<string, unknown>> = {};
      globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
        const url = String(input instanceof Request ? input.url : input);
        if (!url.startsWith("https://api.razorpay.com/")) return realFetch(input, init);
        const path = url.replace("https://api.razorpay.com/v1", "");
        calls.push(`${init?.method ?? "GET"} ${path}`);
        if (path === "/subscriptions" && init?.method === "POST") {
          const b = JSON.parse(String(init.body));
          const id = `sub_${crypto.randomUUID().slice(0, 8)}`;
          subs[id] = { id, plan_id: b.plan_id, status: "created", notes: b.notes, short_url: "https://rzp.io/x" };
          return Response.json(subs[id]);
        }
        const m = path.match(/^\/subscriptions\/([^/]+)(\/cancel)?$/)!;
        if (m[2]) subs[m[1]].status = "cancelled";
        return Response.json(subs[m[1]]);
      }) as typeof fetch;
      try {
        const u = await newUser();
        const s = await getJson("POST", "/billing/subscribe", u.tok, { plan: "pro_yearly" });
        assertEquals(s.status, 200);
        assertEquals(s.body.checkout.key, "rzp_test_key");
        assert(s.body.checkout.description.includes("₹5,988/year"));
        const sid = s.body.subscription_id;

        const badSig = await getJson("POST", "/billing/verify", u.tok, { razorpay_payment_id: "pay_1", razorpay_subscription_id: sid, razorpay_signature: "00" });
        assertEquals(badSig.status, 400);
        const sig = await hmac("rzp_test_secret", `pay_1|${sid}`);
        const v = await getJson("POST", "/billing/verify", u.tok, { razorpay_payment_id: "pay_1", razorpay_subscription_id: sid, razorpay_signature: sig });
        assertEquals(v.status, 200);
        assertEquals(v.body.plan, "pro");
        assertEquals(v.body.plan_key, "pro_yearly");
        assertEquals(v.body.billing, "yearly");
        assert(new Date(v.body.pro_until).getTime() > Date.now() + 360 * 86400_000);
        assertEquals((await getJson("POST", "/billing/subscribe", u.tok, { plan: "pro_monthly" })).status, 409);

        // upgrade to Unlimited: the old Pro subscription is cancelled at cycle end
        const up = await getJson("POST", "/billing/subscribe", u.tok, { plan: "unlimited_monthly" });
        const sig2 = await hmac("rzp_test_secret", `pay_2|${up.body.subscription_id}`);
        const v2 = await getJson("POST", "/billing/verify", u.tok, { razorpay_payment_id: "pay_2", razorpay_subscription_id: up.body.subscription_id, razorpay_signature: sig2 });
        assertEquals(v2.body.plan, "unlimited");
        assertEquals(v2.body.interviews_per_month, 30);
        assert(calls.includes(`POST /subscriptions/${sid}/cancel`));
        assertEquals(v2.body.upgrade, null);

        // webhook: signed renewal for a new user's subscription
        const w = await newUser();
        const hookId = `sub_hook_${crypto.randomUUID().slice(0, 8)}`;
        const event = JSON.stringify({
          event: "subscription.activated",
          payload: { subscription: { entity: { id: hookId, plan_id: "plan_unl_y", status: "active", current_end: Math.floor(Date.now() / 1000) + 30 * 86400, notes: { user_id: w.id } } } },
        });
        assertEquals((await call("POST", "/billing/webhook", undefined, event, { "x-razorpay-signature": "bad" })).status, 400);
        const ok = await call("POST", "/billing/webhook", undefined, event, { "x-razorpay-signature": await hmac("whsec_test", event) });
        assertEquals(ok.status, 200);
        await ok.body?.cancel();
        const wp = await getJson("GET", "/me/plan", w.tok);
        assertEquals(wp.body.plan, "unlimited");
        assertEquals(wp.body.plan_key, "unlimited_yearly");
        // a late "authenticated" event must not undo the paid status
        const late = JSON.stringify({ event: "subscription.authenticated", payload: { subscription: { entity: { id: hookId, status: "authenticated", notes: { user_id: w.id } } } } });
        const lr = await call("POST", "/billing/webhook", undefined, late, { "x-razorpay-signature": await hmac("whsec_test", late) });
        await lr.body?.cancel();
        assertEquals((await getJson("GET", "/me/plan", w.tok)).body.subscription_status, "active");
      } finally {
        globalThis.fetch = realFetch;
      }
    });

    await t.step("day / week pass: order, verify, interviews, webhook", async () => {
      const realFetch = globalThis.fetch;
      const orders: Record<string, Record<string, unknown>> = {};
      globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
        const url = String(input instanceof Request ? input.url : input);
        if (!url.startsWith("https://api.razorpay.com/")) return realFetch(input, init);
        const path = url.replace("https://api.razorpay.com/v1", "");
        if (path === "/orders" && init?.method === "POST") {
          const b = JSON.parse(String(init.body));
          const id = `order_${crypto.randomUUID().slice(0, 8)}`;
          orders[id] = { id, amount: b.amount, amount_paid: 0, currency: b.currency, notes: b.notes, status: "created" };
          return Response.json(orders[id]);
        }
        if (path === "/subscriptions" && init?.method === "POST") {
          return Response.json({ id: `sub_${crypto.randomUUID().slice(0, 8)}`, status: "created", notes: JSON.parse(String(init.body)).notes });
        }
        return new Response("not stubbed", { status: 500 });
      }) as typeof fetch;
      try {
        const plans = await getJson("GET", "/plans");
        assertEquals(plans.body.passes.map((p: { key: string }) => p.key), ["day_pass", "week_pass"]);
        assertEquals(plans.body.passes[0].price_inr, 149);
        assertEquals(plans.body.passes[0].interviews, 3);
        assertEquals(plans.body.passes[1].valid_for, "7 days");

        const u = await newUser();
        assertEquals((await getJson("POST", "/billing/pass", u.tok, { pass: "month_pass" })).status, 422);
        const o = await getJson("POST", "/billing/pass", u.tok, { pass: "day_pass" });
        assertEquals(o.status, 200);
        assertEquals(o.body.checkout.amount, 14900);
        const oid = o.body.order_id;
        assertEquals((await getJson("GET", "/me/plan", u.tok)).body.plan, "free"); // not paid yet

        const bad = await getJson("POST", "/billing/pass/verify", u.tok, { razorpay_payment_id: "pay_p1", razorpay_order_id: oid, razorpay_signature: "00" });
        assertEquals(bad.status, 400);
        const sig = await hmac("rzp_test_secret", `${oid}|pay_p1`);
        const other = await newUser();
        assertEquals((await getJson("POST", "/billing/pass/verify", other.tok, { razorpay_payment_id: "pay_p1", razorpay_order_id: oid, razorpay_signature: sig })).status, 404);
        const v = await getJson("POST", "/billing/pass/verify", u.tok, { razorpay_payment_id: "pay_p1", razorpay_order_id: oid, razorpay_signature: sig });
        assertEquals(v.status, 200);
        assertEquals(v.body.plan, "pro");
        assertEquals(v.body.plan_name, "Day Pass");
        assertEquals(v.body.source, "pass");
        assertEquals(v.body.interviews_per_month, 3);
        assertEquals(v.body.interviews_left, 3);
        const until = new Date(v.body.pass.valid_until).getTime();
        assert(until > Date.now() + 23 * 3600_000 && until < Date.now() + 25 * 3600_000);
        // verifying twice does not extend the pass
        const again = await getJson("POST", "/billing/pass/verify", u.tok, { razorpay_payment_id: "pay_p1", razorpay_order_id: oid, razorpay_signature: sig });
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

        // a pass holder can still buy a subscription
        const w = await newUser();
        const o2 = await getJson("POST", "/billing/pass", w.tok, { pass: "week_pass" });
        const oid2 = o2.body.order_id;
        const event = JSON.stringify({
          event: "order.paid",
          payload: {
            order: { entity: { id: oid2, amount: 29900, amount_paid: 29900, status: "paid" } },
            payment: { entity: { id: "pay_w1", order_id: oid2, status: "captured" } },
          },
        });
        const ok = await call("POST", "/billing/webhook", undefined, event, { "x-razorpay-signature": await hmac("whsec_test", event) });
        assertEquals(ok.status, 200);
        await ok.body?.cancel();
        const wp = await getJson("GET", "/me/plan", w.tok);
        assertEquals(wp.body.plan_name, "Week Pass");
        assertEquals(wp.body.interviews_per_month, 5);
        assert(wp.body.upgrade.plans.some((p: { key: string }) => p.key === "pro_monthly"));
        assertEquals((await getJson("POST", "/billing/subscribe", w.tok, { plan: "pro_monthly" })).status, 200);
      } finally {
        globalThis.fetch = realFetch;
      }
    });

    await sql.end();
  },
});

async function hmac(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}
