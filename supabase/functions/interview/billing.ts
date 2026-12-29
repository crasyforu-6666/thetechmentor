// Plans and payments (port of backend/app/services/billing.py and routes/billing.py).
//
// Free: FREE_QUESTIONS-question interviews, FREE_INTERVIEWS_PER_MONTH per rolling 30 days.
// Pro: full interviews, 10 per rolling 30 days. ₹699/month monthly, or ₹499/month billed yearly.
// Unlimited: 30 per rolling 30 days (fair use). ₹1,199/month monthly, or ₹999/month billed yearly.
// Cashfree Subscriptions: /billing/subscribe -> subscriptionsCheckout -> /billing/verify; the webhook keeps renewals in sync.
// The authorisation payment is the first period's price; Cashfree charges renewals from the next period on.
// Day / Week pass: one-time Cashfree order. /billing/pass -> checkout -> /billing/pass/verify (webhook: PAYMENT_SUCCESS).
// A pass gives full interviews (Pro grading) up to its count until it expires; validity starts at payment.

import { settings } from "./config.ts";
import { sql } from "./db.ts";
import { HttpError, type User } from "./http.ts";
import { cashfree, CashfreeError, cf, cfNote, cfPhone, readWebhook } from "../_shared/cashfree.ts";

const WINDOW_MS = 30 * 24 * 3600 * 1000;
// Statuses that keep the plan until current_period_end ("pending" = Cashfree ON_HOLD after a failed renewal).
const PAID_STATUSES = ["active", "pending", "cancelled", "completed"];
// A late webhook carrying one of these must not undo a subscription that is already paid.
const PRE_PAYMENT_STATUSES = ["created", "authenticated"];

export const TIER_RANK: Record<string, number> = { free: 0, pro: 1, unlimited: 2 };
const TIER_NAME: Record<string, string> = { free: "Free", pro: "Pro", unlimited: "Unlimited" };

type PaidPlan = { key: string; tier: "pro" | "unlimited"; billing: "monthly" | "yearly" };
export const PLANS: Record<string, PaidPlan> = Object.fromEntries(([
  ["pro_yearly", "pro", "yearly"], ["pro_monthly", "pro", "monthly"],
  ["unlimited_yearly", "unlimited", "yearly"], ["unlimited_monthly", "unlimited", "monthly"],
] as const).map(([key, tier, billing]) => [key, { key, tier, billing }]));

type PassDef = { key: string; name: string; inr: number; interviews: number; hours: number };
export const PASSES: Record<string, PassDef> = {
  day_pass: { key: "day_pass", name: "Day Pass", inr: settings.dayPassInr, interviews: settings.dayPassInterviews, hours: settings.dayPassHours },
  week_pass: { key: "week_pass", name: "Week Pass", inr: settings.weekPassInr, interviews: settings.weekPassInterviews, hours: settings.weekPassHours },
  pro_interview: { key: "pro_interview", name: "Full Mock Interview", inr: settings.proInterviewInr, interviews: 1, hours: settings.proInterviewHours },
};
export const FULL_INTERVIEW = "pro_interview";
const validLabel = (h: number) => (h % 24 === 0 ? (h === 24 ? "24 hours" : `${h / 24} days`) : `${h} hours`);

function passView(p: PassDef) {
  return {
    key: p.key, name: p.name, price_inr: p.inr, interviews: p.interviews, valid_hours: p.hours,
    valid_for: validLabel(p.hours), available: cashfree.ready,
    featured: p.key === FULL_INTERVIEW,
    questions: p.key === FULL_INTERVIEW ? settings.proInterviewQuestions : settings.defaultNumQuestions,
  };
}

const months = (p: PaidPlan) => (p.billing === "yearly" ? 12 : 1);
const monthlyInr = (tier: string) => (tier === "pro" ? settings.proMonthlyInr : settings.unlimitedMonthlyInr);
const perMonthInr = (p: PaidPlan) =>
  p.billing === "yearly" ? (p.tier === "pro" ? settings.proYearlyInrPerMonth : settings.unlimitedYearlyInrPerMonth) : monthlyInr(p.tier);
const billedInr = (p: PaidPlan) => perMonthInr(p) * months(p);
const totalCount = (p: PaidPlan) => (p.billing === "yearly" ? settings.yearlyTotalCount : settings.monthlyTotalCount);

export function quota(tier: string): number {
  return tier === "free" ? settings.freeInterviewsPerMonth : tier === "pro" ? settings.proInterviewsPerMonth : settings.unlimitedInterviewsPerMonth;
}

function planView(p: PaidPlan) {
  const per = perMonthInr(p);
  return {
    key: p.key,
    name: `${TIER_NAME[p.tier]} · ${p.billing === "yearly" ? "Yearly" : "Monthly"}`,
    tier: p.tier,
    billing: p.billing,
    price_per_month_inr: per,
    billed_inr: billedInr(p),
    billed_every: p.billing === "yearly" ? "year" : "month",
    save_percent: p.billing === "yearly" ? Math.round(100 * (1 - per / monthlyInr(p.tier))) : 0,
    interviews_per_month: quota(p.tier),
    available: settings.paymentsEnabled,
  };
}

/** Cashfree plan id for a plan at today's price, e.g. ttm_pro_monthly_699. */
const cashfreePlanId = (p: PaidPlan) => `ttm_${p.key}_${billedInr(p)}`;
const planFromCashfreeId = (id: unknown) => {
  const m = /^ttm_([a-z]+_(?:monthly|yearly))_\d+$/.exec(String(id ?? ""));
  return m && PLANS[m[1]] ? m[1] : null;
};

/** The plans a user on `current` can move to. */
export function upgradeOffer(current = "free") {
  const plans = Object.values(PLANS).filter((p) => TIER_RANK[p.tier] > TIER_RANK[current]).map(planView);
  const headline = current === "pro"
    ? `Need more practice? Unlimited gives you ${settings.unlimitedInterviewsPerMonth} interviews a month`
    : `Take your complete mock interview for ${"\u20b9"}${settings.proInterviewInr}`;
  return {
    headline,
    benefits: [
      `${settings.proInterviewQuestions} questions, about 30 minutes, climbing from your level up to senior (10+ years) questions`,
      "A detailed report: score on every answer, exactly where you are lagging and what to revise",
      "Your report on WhatsApp, plus course recommendations for your weak areas",
    ],
    plans,
    passes: Object.values(PASSES).map(passView),
    payments_enabled: settings.paymentsEnabled,
    passes_enabled: cashfree.ready,
    subscribe_endpoint: "/billing/subscribe",
    pass_endpoint: "/billing/pass",
  };
}

type SubRow = {
  id: bigint; user_id: string; provider: string; provider_subscription_id: string; status: string;
  plan_key: string | null; current_period_end: Date | null; raw: Record<string, unknown> | null;
};

const subPlanKey = (s: SubRow) => s.plan_key ?? planFromCashfreeId(s.raw?.plan_id) ?? "pro_monthly";

export async function activeSubscriptions(userId: string): Promise<SubRow[]> {
  return await sql<SubRow[]>`
    select * from interview.subscriptions
    where user_id = ${userId} and status in ${sql(PAID_STATUSES)} and current_period_end > now()
    order by current_period_end desc`;
}

async function activeSubscription(userId: string): Promise<SubRow | null> {
  const subs = await activeSubscriptions(userId);
  let best: SubRow | null = null;
  for (const s of subs) if (!best || TIER_RANK[PLANS[subPlanKey(s)].tier] > TIER_RANK[PLANS[subPlanKey(best)].tier]) best = s;
  return best;
}

/** Interviews started in the last 30 days (free ones, or paid ones), and when the oldest stops counting. */
async function usage(userId: string, free: boolean): Promise<[number, Date | null]> {
  // The free interview is once per account, ever; paid plans count a rolling 30 days.
  if (free) {
    const [f] = await sql<{ n: number }[]>`
      select count(*)::int as n from interview.sessions where user_id = ${userId} and access = 'free'`;
    return [f.n, null];
  }
  const since = new Date(Date.now() - WINDOW_MS);
  const [r] = await sql<{ n: number; oldest: Date | null }[]>`
    select count(*)::int as n, min(created_at) as oldest from interview.sessions
    where user_id = ${userId} and created_at >= ${since}
      and access <> 'free' and pass_id is null`;
  return [r.n, r.oldest ? new Date(r.oldest.getTime() + WINDOW_MS) : null];
}

export type PlanInfo = {
  plan: "free" | "pro" | "unlimited";
  source: string | null;
  planKey: string | null;
  proUntil: Date | null;
  subscriptionStatus: string | null;
  used: number;
  resetsAt: Date | null;
  limit: number; // interviews allowed in this plan's window (or on this pass)
  pass: PassRow | null; // set when interviews currently come from a Day / Week pass
};

type PassRow = {
  id: bigint; user_id: string; pass_key: string; interviews: number; valid_hours: number; amount_inr: number;
  provider_order_id: string; provider_payment_id: string | null; status: string; paid_at: Date | null;
  valid_until: Date | null; used: number;
};

/** The paid, unexpired pass with interviews left that runs out first. */
async function activePass(userId: string): Promise<PassRow | null> {
  const rows = await sql<PassRow[]>`
    select p.*, (select count(*)::int from interview.sessions s where s.pass_id = p.id) as used
    from interview.passes p
    where p.user_id = ${userId} and p.status = 'paid' and p.valid_until > now()
    order by p.valid_until asc`;
  return rows.find((r) => r.used < r.interviews) ?? null;
}

export const isPaid = (p: PlanInfo) => p.plan !== "free";

export function planInfoView(p: PlanInfo) {
  const paid = p.planKey ? PLANS[p.planKey] : undefined;
  const pass = p.pass ? PASSES[p.pass.pass_key] : undefined;
  const left = Math.max(p.limit - p.used, 0);
  const free = p.plan === "free";
  return {
    plan: p.plan,
    plan_name: pass?.name ?? TIER_NAME[p.plan],
    plan_key: p.planKey,
    billing: paid?.billing ?? null,
    source: p.source,
    pro_until: p.proUntil?.toISOString() ?? null,
    subscription_status: p.subscriptionStatus,
    interviews_per_month: p.limit,
    interviews_used: p.used,
    interviews_left: left,
    resets_at: p.resetsAt?.toISOString() ?? null,
    free_questions: settings.freeQuestions,
    free_interviews_per_month: settings.freeInterviewsPerMonth,
    free_interviews_lifetime: true,
    free_interviews_left: free ? left : 0,
    free_resets_at: free ? p.resetsAt?.toISOString() ?? null : null,
    full_interview_questions: settings.defaultNumQuestions,
    pass: p.pass && pass
      ? { key: pass.key, name: pass.name, interviews: p.pass.interviews, valid_until: p.pass.valid_until?.toISOString() ?? null }
      : null,
    upgrade: p.plan !== "unlimited" ? upgradeOffer(p.pass ? "free" : p.plan) : null,
  };
}

export async function userPlan(user: User): Promise<PlanInfo> {
  const siteTier = user.plan
    ? settings.unlimitedPlanValues.includes(user.plan) ? "unlimited" : settings.proPlanValues.includes(user.plan) ? "pro" : null
    : null;
  const sub = await activeSubscription(user.id);
  const subTier = sub ? PLANS[subPlanKey(sub)].tier : null;
  let tiered: PlanInfo | null = null;
  if (siteTier || subTier) {
    const [used, resetsAt] = await usage(user.id, false);
    tiered = sub && subTier && TIER_RANK[subTier] >= TIER_RANK[siteTier ?? "free"]
      ? { plan: subTier, source: "subscription", planKey: subPlanKey(sub), proUntil: sub.current_period_end,
        subscriptionStatus: sub.status, used, resetsAt, limit: quota(subTier), pass: null }
      : { plan: siteTier!, source: "site", planKey: null, proUntil: null, subscriptionStatus: null, used, resetsAt,
        limit: quota(siteTier!), pass: null };
    if (tiered.used < tiered.limit) return tiered;
  }
  // No plan, or its monthly interviews are used up: a Day / Week pass with interviews left comes next.
  const pass = await activePass(user.id);
  if (pass) {
    return { plan: "pro", source: "pass", planKey: pass.pass_key, proUntil: pass.valid_until, subscriptionStatus: null,
      used: pass.used, resetsAt: pass.valid_until, limit: pass.interviews, pass };
  }
  if (tiered) return tiered;
  const [used, resetsAt] = await usage(user.id, true);
  const [latest] = await sql<{ status: string }[]>`
    select status from interview.subscriptions where user_id = ${user.id} order by updated_at desc limit 1`;
  return { plan: "free", source: null, planKey: null, proUntil: null, subscriptionStatus: latest?.status ?? null, used, resetsAt,
    limit: settings.freeInterviewsPerMonth, pass: null };
}

// ------------------------------------------------------------------ Cashfree

async function cashfreeCall(method: string, path: string, body?: unknown, idem?: string): Promise<Record<string, unknown>> {
  if (!cashfree.ready) throw new HttpError(503, "Payments are not set up yet");
  try {
    return await cf(method, path, body, idem);
  } catch (e) {
    if (e instanceof CashfreeError) {
      throw new HttpError(502, e.status === 0 ? "Payment service is unreachable, please try again" : "Payment service refused the request, please try again");
    }
    throw e;
  }
}

/** Cashfree subscription status -> the statuses this module stores. */
const STATUS_MAP: Record<string, string> = {
  INITIALIZED: "created", BANK_APPROVAL_PENDING: "authenticated", ACTIVE: "active", ON_HOLD: "pending",
  CANCELLED: "cancelled", CUSTOMER_CANCELLED: "cancelled", PAUSED: "cancelled", CUSTOMER_PAUSED: "cancelled",
  COMPLETED: "completed",
};
const mapStatus = (s: unknown) => STATUS_MAP[String(s ?? "").toUpperCase()] ?? "halted";
const DAY = 24 * 3600 * 1000;
const periodMs = (key: string | null) => (key && PLANS[key]?.billing === "yearly" ? 366 : 31) * DAY;

/** Saves a Cashfree subscription entity. `paid` = the buyer just completed checkout and Cashfree shows it ACTIVE. */
export async function upsertSubscription(
  entity: Record<string, unknown>, opts: { userId?: string; paid?: boolean } = {},
): Promise<SubRow | null> {
  const sid = String(entity.subscription_id ?? "");
  if (!sid) return null;
  const tags = (entity.subscription_tags ?? {}) as Record<string, string>;
  const [existing] = await sql<SubRow[]>`select * from interview.subscriptions where provider_subscription_id = ${sid}`;
  const owner = opts.userId ?? tags.user_id ?? existing?.user_id;
  if (!owner || !/^[0-9a-f-]{36}$/i.test(owner)) {
    console.warn(`cashfree subscription ${sid} has no user, ignored`);
    return null;
  }
  // deno-lint-ignore no-explicit-any
  const planId = String((entity.plan_details as any)?.plan_id ?? "");
  const key = tags.plan ?? planFromCashfreeId(planId) ?? existing?.plan_key ?? null;
  const planKey = key && PLANS[key] ? key : null;
  const status = mapStatus(entity.subscription_status);
  // The paid period runs until the next scheduled charge (+1 day so a charge on that day has time to land).
  const next = entity.next_schedule_date ? new Date(String(entity.next_schedule_date)) : null;
  let end = status === "active" && next && !isNaN(next.getTime()) ? new Date(next.getTime() + DAY) : null;
  if (opts.paid && status === "active") end ??= new Date(Date.now() + periodMs(planKey));
  const raw = Object.fromEntries(["subscription_id", "cf_subscription_id", "subscription_status", "next_schedule_date",
    "subscription_first_charge_time", "subscription_expiry_time"].map((k) => [k, entity[k] ?? null])) as never;
  if (!existing) {
    const [row] = await sql<SubRow[]>`
      insert into interview.subscriptions (user_id, provider, provider_subscription_id, status, plan_key, current_period_end, raw)
      values (${owner}, 'cashfree', ${sid}, ${status}, ${planKey}, ${end}, ${sql.json({ ...(raw as object), plan_id: planId } as never)})
      on conflict (provider_subscription_id) do nothing returning *`;
    if (row) return row;
  }
  const keepStatus = sql`(${status} in ${sql(PRE_PAYMENT_STATUSES)} and status in ${sql(PAID_STATUSES)})`;
  const [row] = await sql<SubRow[]>`
    update interview.subscriptions set
      status = case when ${keepStatus} then status else ${status} end,
      current_period_end = greatest(coalesce(${end}, current_period_end), current_period_end),
      plan_key = coalesce(${planKey}, plan_key),
      raw = ${sql.json({ ...(raw as object), plan_id: planId } as never)},
      updated_at = now()
    where provider_subscription_id = ${sid} returning *`;
  return row ?? null;
}

/** Creates the Cashfree plan for a price once. Its id carries the price, so a price change makes a new plan. */
const planReady = new Set<string>();
async function ensureCashfreePlan(p: PaidPlan): Promise<string> {
  const id = cashfreePlanId(p);
  if (planReady.has(id)) return id;
  try {
    await cf("GET", `/plans/${encodeURIComponent(id)}`);
  } catch (e) {
    if (!(e instanceof CashfreeError) || e.status !== 404) {
      throw new HttpError(503, "That plan is not available yet");
    }
    try {
      await cf("POST", "/plans", {
        plan_id: id,
        plan_name: `AI Mock Interview ${TIER_NAME[p.tier]} ${p.billing === "yearly" ? "Yearly" : "Monthly"}`,
        plan_type: "PERIODIC",
        plan_currency: "INR",
        plan_recurring_amount: billedInr(p),
        plan_max_amount: billedInr(p),
        plan_max_cycles: totalCount(p),
        plan_intervals: 1,
        plan_interval_type: p.billing === "yearly" ? "YEAR" : "MONTH",
        plan_note: "youronementor.com AI Mock Interview",
      }, id);
    } catch {
      throw new HttpError(503, "That plan is not available yet");
    }
  }
  planReady.add(id);
  return id;
}

function customer(user: User, body: Record<string, unknown>) {
  const phone = cfPhone(String(body.phone ?? ""));
  if (!phone) throw new HttpError(422, { message: "Please enter your mobile number to pay", code: "phone_required" });
  return {
    customer_name: (user.name || user.email || "Learner").slice(0, 100),
    customer_email: user.email ?? "",
    customer_phone: phone,
  };
}

/** Where Cashfree sends the buyer back: the site (or a Vercel preview of it) they paid from. */
const returnUrl = (q: string, body: Record<string, unknown>) => {
  const o = String(body.return_origin ?? "");
  const base = /^https:\/\/([a-z0-9-]+\.)*youronementor\.com$|^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(o) ? o : settings.siteUrl.replace(/\/$/, "");
  return `${base}/mock-interview?${q}`;
};
const webhookUrl = () => `${settings.supabaseUrl.replace(/\/$/, "")}/functions/v1/interview/billing/webhook`;

// ------------------------------------------------------------------ routes

export async function subscribe(user: User, planKey: string, body: Record<string, unknown> = {}) {
  const plan = PLANS[planKey];
  if (!plan) throw new HttpError(422, "plan must be one of pro_monthly, pro_yearly, unlimited_monthly, unlimited_yearly");
  const current = await userPlan(user);
  const currentTier = current.source === "pass" ? "free" : current.plan; // a pass does not block buying a plan
  if (TIER_RANK[currentTier] >= TIER_RANK[plan.tier]) throw new HttpError(409, `You already have ${TIER_NAME[currentTier]}`);
  if (!settings.paymentsEnabled) throw new HttpError(503, "Payments are not set up yet");
  const cust = customer(user, body);
  const planId = await ensureCashfreePlan(plan);
  const sid = `ttm_sub_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const period = periodMs(plan.key);
  // The authorisation charge is the first period's price (kept, not refunded); renewals start one period later.
  const entity = await cashfreeCall("POST", "/subscriptions", {
    subscription_id: sid,
    customer_details: cust,
    plan_details: { plan_id: planId },
    authorization_details: { authorization_amount: billedInr(plan), authorization_amount_refund: false, payment_methods: ["upi", "card"] },
    subscription_meta: { return_url: returnUrl(`sub=${sid}`, body), notification_channel: ["EMAIL", "SMS"] },
    subscription_first_charge_time: new Date(Date.now() + period).toISOString(),
    subscription_expiry_time: new Date(Date.now() + period * (totalCount(plan) + 1)).toISOString(),
    subscription_tags: { user_id: user.id, plan: plan.key, product: "youronementor.com/mock-interview" },
  }, sid);
  await upsertSubscription({ ...entity, subscription_id: sid, subscription_tags: { user_id: user.id, plan: plan.key } }, { userId: user.id });
  const v = planView(plan);
  return {
    subscription_id: sid,
    checkout: {
      kind: "subscription",
      mode: cashfree.mode,
      subscription_session_id: entity.subscription_session_id,
      subscription_id: sid,
      description: `AI Mock Interview ${v.name} · ₹${billedInr(plan).toLocaleString("en-IN")}/${v.billed_every}`,
    },
  };
}

async function stopRenewal(sid: string, userId: string) {
  const e = await cashfreeCall("POST", `/subscriptions/${encodeURIComponent(sid)}/manage`, { subscription_id: sid, action: "CANCEL" });
  await upsertSubscription({ ...e, subscription_id: sid }, { userId });
}

export async function verify(user: User, body: Record<string, unknown>) {
  const sid = String(body.subscription_id ?? "").slice(0, 64);
  if (!sid) throw new HttpError(400, "Payment could not be verified");
  const [row] = await sql<SubRow[]>`select * from interview.subscriptions where provider_subscription_id = ${sid}`;
  if (!row || row.user_id !== user.id) throw new HttpError(404, "Subscription not found");
  const entity = await cashfreeCall("GET", `/subscriptions/${encodeURIComponent(sid)}`);
  // deno-lint-ignore no-explicit-any
  const authOk = String((entity.authorisation_details as any)?.authorization_status ?? "ACTIVE").toUpperCase() === "ACTIVE";
  const fresh = await upsertSubscription(entity, { userId: user.id, paid: authOk });
  if (fresh?.status === "active" && fresh.plan_key && PLANS[fresh.plan_key]?.tier === "unlimited") {
    // After an upgrade to Unlimited, the old Pro subscription stops renewing (its paid period still runs out).
    for (const old of await activeSubscriptions(user.id)) {
      if (old.provider_subscription_id === fresh.provider_subscription_id || old.provider !== "cashfree" || old.status !== "active") continue;
      try { await stopRenewal(old.provider_subscription_id, user.id); } catch {
        console.warn(`could not stop old subscription ${old.provider_subscription_id} after upgrade`);
      }
    }
  }
  const info = planInfoView(await userPlan(user));
  return fresh?.status === "active" ? info : { ...info, pending: true };
}

export async function cancel(user: User) {
  const sub = await activeSubscription(user.id);
  if (!sub || sub.provider !== "cashfree") throw new HttpError(404, "No active subscription to cancel");
  await stopRenewal(sub.provider_subscription_id, user.id);
  return planInfoView(await userPlan(user));
}

// ------------------------------------------------------------------ Day / Week pass

/** Unlocks a pass once its order is paid. Idempotent: a second call (verify + webhook) changes nothing. */
async function markPassPaid(orderId: string, paymentId: string, userId?: string): Promise<boolean> {
  const rows = await sql`
    update interview.passes set status = 'paid', provider_payment_id = ${paymentId}, paid_at = now(),
      valid_until = now() + make_interval(hours => valid_hours)
    where provider_order_id = ${orderId} and status = 'created' ${userId ? sql`and user_id = ${userId}` : sql``}
    returning id`;
  return rows.length > 0;
}

/** Asks Cashfree whether a pass order is paid (for the full amount) and unlocks it if so. */
async function settlePass(orderId: string, userId?: string): Promise<boolean> {
  const [row] = await sql<{ amount_inr: number }[]>`select amount_inr from interview.passes where provider_order_id = ${orderId}`;
  if (!row) return false;
  const order = await cashfreeCall("GET", `/orders/${encodeURIComponent(orderId)}`);
  if (order.order_status !== "PAID" || Number(order.order_amount) < Number(row.amount_inr)) return false;
  let pid = "";
  try {
    const pays = await cf("GET", `/orders/${encodeURIComponent(orderId)}/payments`) as unknown as Record<string, unknown>[];
    pid = String((Array.isArray(pays) ? pays : []).find((p) => p.payment_status === "SUCCESS")?.cf_payment_id ?? "");
  } catch { /* the order is PAID either way */ }
  await markPassPaid(orderId, pid || String(order.cf_order_id ?? orderId), userId);
  return true;
}

export async function buyPass(user: User, passKey: string, body: Record<string, unknown> = {}) {
  const def = PASSES[passKey];
  if (!def) throw new HttpError(422, `pass must be one of ${Object.keys(PASSES).join(", ")}`);
  if (!cashfree.ready) throw new HttpError(503, "Payments are not set up yet");
  const current = await userPlan(user);
  if (current.plan === "unlimited") throw new HttpError(409, "You already have Unlimited");
  const cust = customer(user, body);
  const orderId = `pass_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  await sql`
    insert into interview.passes (user_id, pass_key, interviews, valid_hours, amount_inr, provider, provider_order_id)
    values (${user.id}, ${def.key}, ${def.interviews}, ${def.hours}, ${def.inr}, 'cashfree', ${orderId})`;
  const order = await cashfreeCall("POST", "/orders", {
    order_id: orderId,
    order_amount: def.inr,
    order_currency: "INR",
    customer_details: { customer_id: `u${user.id.replace(/-/g, "")}`.slice(0, 50), ...cust },
    order_meta: { return_url: returnUrl(`pass_order=${orderId}`, body), notify_url: webhookUrl() },
    order_note: cfNote(`AI Mock Interview ${def.name} ${def.interviews} interviews`),
    order_tags: { user_id: user.id, pass: def.key, product: "youronementor.com/mock-interview" },
  }, orderId);
  return {
    order_id: orderId,
    checkout: {
      kind: "order",
      mode: cashfree.mode,
      payment_session_id: order.payment_session_id,
      order_id: orderId,
      description: `AI Mock Interview ${def.name} · ${def.interviews} full interviews in ${validLabel(def.hours)}`,
    },
  };
}

export async function verifyPass(user: User, body: Record<string, unknown>) {
  const oid = String(body.order_id ?? "").slice(0, 64);
  if (!oid) throw new HttpError(400, "Payment could not be verified");
  const [row] = await sql<{ user_id: string }[]>`select user_id from interview.passes where provider_order_id = ${oid}`;
  if (!row || row.user_id !== user.id) throw new HttpError(404, "Pass not found");
  const ok = await settlePass(oid, user.id);
  const info = planInfoView(await userPlan(user));
  return ok ? info : { ...info, pending: true };
}

export async function webhook(req: Request) {
  const event = await readWebhook(req);
  if (!event) throw new HttpError(400, "Bad signature");
  const type = String(event.type ?? "");
  // deno-lint-ignore no-explicit-any
  const data = (event.data ?? {}) as any;
  if (type.startsWith("SUBSCRIPTION_")) {
    const sid = String(data?.subscription_details?.subscription_id ?? data?.subscription_id ?? "");
    if (sid) {
      // Never trust the payload's state: read the subscription back from Cashfree.
      const entity = await cashfreeCall("GET", `/subscriptions/${encodeURIComponent(sid)}`);
      await upsertSubscription(entity, { paid: String(entity.subscription_status) === "ACTIVE" });
    }
  } else if (type.startsWith("PAYMENT_SUCCESS")) {
    // A pass paid while the browser closed before /billing/pass/verify.
    const oid = String(data?.order?.order_id ?? "");
    if (oid.startsWith("pass_")) await settlePass(oid);
  }
  return { ok: true };
}
