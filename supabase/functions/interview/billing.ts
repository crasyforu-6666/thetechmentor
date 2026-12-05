// Plans and payments (port of backend/app/services/billing.py and routes/billing.py).
//
// Free: FREE_QUESTIONS-question interviews, FREE_INTERVIEWS_PER_MONTH per rolling 30 days.
// Pro: full interviews, 10 per rolling 30 days. ₹699/month monthly, or ₹499/month billed yearly.
// Unlimited: 30 per rolling 30 days (fair use). ₹1,199/month monthly, or ₹999/month billed yearly.
// Razorpay Subscriptions: /billing/subscribe -> Checkout -> /billing/verify; the webhook keeps renewals in sync.

import { settings } from "./config.ts";
import { sql } from "./db.ts";
import { HttpError, type User } from "./http.ts";

const WINDOW_MS = 30 * 24 * 3600 * 1000;
// Statuses that keep the plan until current_period_end ("pending" = Razorpay retrying a failed renewal).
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

const months = (p: PaidPlan) => (p.billing === "yearly" ? 12 : 1);
const razorpayPlanId = (p: PaidPlan) => settings.razorpayPlans[p.key] ?? "";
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
    available: Boolean(razorpayPlanId(p)),
  };
}

const planForRazorpayId = (id: unknown) =>
  id ? Object.values(PLANS).find((p) => razorpayPlanId(p) === id)?.key ?? null : null;

/** The plans a user on `current` can move to. */
export function upgradeOffer(current = "free") {
  const plans = Object.values(PLANS).filter((p) => TIER_RANK[p.tier] > TIER_RANK[current]).map(planView);
  const headline = current === "pro"
    ? `Need more practice? Unlimited gives you ${settings.unlimitedInterviewsPerMonth} interviews a month`
    : `Unlock the full ${settings.defaultNumQuestions}-question interview`;
  return {
    headline,
    benefits: [
      `Full ${settings.defaultNumQuestions}-question interviews at your level, with level-up questions`,
      `Pro: ${settings.proInterviewsPerMonth} interviews a month · Unlimited: ${settings.unlimitedInterviewsPerMonth} a month`,
      "All 8 SAP modules, complete scorecard and course recommendations after every interview",
    ],
    plans,
    payments_enabled: settings.paymentsEnabled,
    subscribe_endpoint: "/billing/subscribe",
  };
}

type SubRow = {
  id: bigint; user_id: string; provider: string; provider_subscription_id: string; status: string;
  plan_key: string | null; current_period_end: Date | null; raw: Record<string, unknown> | null;
};

const subPlanKey = (s: SubRow) => s.plan_key ?? planForRazorpayId(s.raw?.plan_id) ?? "pro_monthly";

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
  const since = new Date(Date.now() - WINDOW_MS);
  const [r] = await sql<{ n: number; oldest: Date | null }[]>`
    select count(*)::int as n, min(created_at) as oldest from interview.sessions
    where user_id = ${userId} and created_at >= ${since} and ${free ? sql`access = 'free'` : sql`access <> 'free'`}`;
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
};

export const isPaid = (p: PlanInfo) => p.plan !== "free";

export function planInfoView(p: PlanInfo) {
  const paid = p.planKey ? PLANS[p.planKey] : undefined;
  const left = Math.max(quota(p.plan) - p.used, 0);
  const free = p.plan === "free";
  return {
    plan: p.plan,
    plan_name: TIER_NAME[p.plan],
    plan_key: p.planKey,
    billing: paid?.billing ?? null,
    source: p.source,
    pro_until: p.proUntil?.toISOString() ?? null,
    subscription_status: p.subscriptionStatus,
    interviews_per_month: quota(p.plan),
    interviews_used: p.used,
    interviews_left: left,
    resets_at: p.resetsAt?.toISOString() ?? null,
    free_questions: settings.freeQuestions,
    free_interviews_per_month: settings.freeInterviewsPerMonth,
    free_interviews_left: free ? left : 0,
    free_resets_at: free ? p.resetsAt?.toISOString() ?? null : null,
    full_interview_questions: settings.defaultNumQuestions,
    upgrade: p.plan !== "unlimited" ? upgradeOffer(p.plan) : null,
  };
}

export async function userPlan(user: User): Promise<PlanInfo> {
  const siteTier = user.plan
    ? settings.unlimitedPlanValues.includes(user.plan) ? "unlimited" : settings.proPlanValues.includes(user.plan) ? "pro" : null
    : null;
  const sub = await activeSubscription(user.id);
  const subTier = sub ? PLANS[subPlanKey(sub)].tier : null;
  if (siteTier || subTier) {
    const [used, resetsAt] = await usage(user.id, false);
    if (sub && subTier && TIER_RANK[subTier] >= TIER_RANK[siteTier ?? "free"]) {
      return { plan: subTier, source: "subscription", planKey: subPlanKey(sub), proUntil: sub.current_period_end,
        subscriptionStatus: sub.status, used, resetsAt };
    }
    return { plan: siteTier!, source: "site", planKey: null, proUntil: null, subscriptionStatus: null, used, resetsAt };
  }
  const [used, resetsAt] = await usage(user.id, true);
  const [latest] = await sql<{ status: string }[]>`
    select status from interview.subscriptions where user_id = ${user.id} order by updated_at desc limit 1`;
  return { plan: "free", source: null, planKey: null, proUntil: null, subscriptionStatus: latest?.status ?? null, used, resetsAt };
}

// ------------------------------------------------------------------ Razorpay

async function razorpay(method: string, path: string, body?: unknown): Promise<Record<string, unknown>> {
  if (!settings.paymentsEnabled) throw new HttpError(503, "Payments are not set up yet");
  let r: Response;
  try {
    r = await fetch(settings.razorpayApiUrl + path, {
      method,
      headers: {
        Authorization: "Basic " + btoa(`${settings.razorpayKeyId}:${settings.razorpayKeySecret}`),
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
  } catch (e) {
    console.warn(`razorpay ${method} ${path} failed: ${e}`);
    throw new HttpError(502, "Payment service is unreachable, please try again");
  }
  if (r.status >= 400) {
    console.warn(`razorpay ${method} ${path} -> ${r.status} ${(await r.text()).slice(0, 500)}`);
    throw new HttpError(502, "Payment service refused the request, please try again");
  }
  return await r.json();
}

async function hmacHex(secret: string, message: Uint8Array<ArrayBuffer>): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, message));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function validCheckoutSignature(paymentId: string, subscriptionId: string, signature: string) {
  const secret = settings.razorpayKeySecret;
  return Boolean(secret) && safeEqual(await hmacHex(secret, new TextEncoder().encode(`${paymentId}|${subscriptionId}`)), signature);
}

export async function validWebhookSignature(body: Uint8Array<ArrayBuffer>, signature: string) {
  const secret = settings.razorpayWebhookSecret;
  return Boolean(secret) && safeEqual(await hmacHex(secret, body), signature);
}

const ts = (v: unknown) => (v ? new Date(Number(v) * 1000) : null);

/** Saves a Razorpay subscription entity. `paid` = a verified Checkout payment was just made. */
export async function upsertSubscription(
  entity: Record<string, unknown>, opts: { userId?: string; paid?: boolean } = {},
): Promise<SubRow | null> {
  const sid = String(entity.id ?? "");
  if (!sid) return null;
  const notes = (entity.notes ?? {}) as Record<string, string>;
  const [existing] = await sql<SubRow[]>`select * from interview.subscriptions where provider_subscription_id = ${sid}`;
  const owner = opts.userId ?? notes.user_id ?? existing?.user_id;
  if (!owner || !/^[0-9a-f-]{36}$/i.test(owner)) {
    console.warn(`razorpay subscription ${sid} has no user, ignored`);
    return null;
  }
  let status = String(entity.status ?? "created");
  let end = ts(entity.current_end);
  const key = notes.plan ?? planForRazorpayId(entity.plan_id) ?? existing?.plan_key ?? null;
  if (opts.paid && PRE_PAYMENT_STATUSES.includes(status)) {
    // Checkout succeeded but Razorpay has not marked the charge yet: unlock now, the webhook corrects it.
    status = "active";
    end ??= new Date(Date.now() + (key && PLANS[key]?.billing === "yearly" ? 366 : 31) * 24 * 3600 * 1000);
  }
  const raw = Object.fromEntries(["id", "plan_id", "status", "current_start", "current_end", "charge_at", "paid_count",
    "remaining_count", "short_url", "ended_at"].map((k) => [k, entity[k] ?? null])) as never;
  const planKey = key && PLANS[key] ? key : null;
  if (!existing) {
    const [row] = await sql<SubRow[]>`
      insert into interview.subscriptions (user_id, provider, provider_subscription_id, status, plan_key, current_period_end, raw)
      values (${owner}, 'razorpay', ${sid}, ${status}, ${planKey}, ${end}, ${sql.json(raw)})
      on conflict (provider_subscription_id) do nothing returning *`;
    if (row) return row;
  }
  const keepStatus = sql`(${status} in ${sql(PRE_PAYMENT_STATUSES)} and status in ${sql(PAID_STATUSES)})`;
  const [row] = await sql<SubRow[]>`
    update interview.subscriptions set
      status = case when ${keepStatus} then status else ${status} end,
      current_period_end = coalesce(${end}, current_period_end),
      plan_key = coalesce(${planKey}, plan_key),
      raw = ${sql.json(raw)},
      updated_at = now()
    where provider_subscription_id = ${sid} returning *`;
  return row ?? null;
}

// ------------------------------------------------------------------ routes

export async function subscribe(user: User, planKey: string) {
  const plan = PLANS[planKey];
  if (!plan) throw new HttpError(422, "plan must be one of pro_monthly, pro_yearly, unlimited_monthly, unlimited_yearly");
  const current = await userPlan(user);
  if (TIER_RANK[current.plan] >= TIER_RANK[plan.tier]) throw new HttpError(409, `You already have ${TIER_NAME[current.plan]}`);
  if (!settings.paymentsEnabled) throw new HttpError(503, "Payments are not set up yet");
  if (!razorpayPlanId(plan)) throw new HttpError(503, "That plan is not available yet");
  const entity = await razorpay("POST", "/subscriptions", {
    plan_id: razorpayPlanId(plan), total_count: totalCount(plan), quantity: 1, customer_notify: 1,
    notes: { user_id: user.id, plan: plan.key, product: "youronementor.com/mock-interview" },
  });
  await upsertSubscription(entity, { userId: user.id });
  const v = planView(plan);
  return {
    subscription_id: entity.id,
    short_url: entity.short_url ?? null,
    checkout: {
      key: settings.razorpayKeyId,
      subscription_id: entity.id,
      name: "YourOneMentor",
      description: `AI Mock Interview ${v.name} · ₹${billedInr(plan).toLocaleString("en-IN")}/${v.billed_every}`,
      prefill: { name: user.name ?? "", email: user.email ?? "" },
      notes: { user_id: user.id },
    },
  };
}

export async function verify(user: User, body: Record<string, unknown>) {
  const pid = String(body.razorpay_payment_id ?? "").slice(0, 64);
  const sid = String(body.razorpay_subscription_id ?? "").slice(0, 64);
  const sig = String(body.razorpay_signature ?? "").slice(0, 256);
  if (!pid || !sid || !sig || !(await validCheckoutSignature(pid, sid, sig))) throw new HttpError(400, "Payment could not be verified");
  const [row] = await sql<SubRow[]>`select * from interview.subscriptions where provider_subscription_id = ${sid}`;
  if (!row || row.user_id !== user.id) throw new HttpError(404, "Subscription not found");
  const entity = await razorpay("GET", `/subscriptions/${encodeURIComponent(sid)}`);
  const fresh = await upsertSubscription(entity, { userId: user.id, paid: true });
  if (fresh?.plan_key && PLANS[fresh.plan_key]?.tier === "unlimited") {
    // After an upgrade to Unlimited, the old Pro subscription stops renewing (its paid period still runs out).
    for (const old of await activeSubscriptions(user.id)) {
      if (old.provider_subscription_id === fresh.provider_subscription_id || old.provider !== "razorpay" || old.status !== "active") continue;
      try {
        const e = await razorpay("POST", `/subscriptions/${encodeURIComponent(old.provider_subscription_id)}/cancel`, { cancel_at_cycle_end: 1 });
        await upsertSubscription(e, { userId: user.id });
      } catch {
        console.warn(`could not stop old subscription ${old.provider_subscription_id} after upgrade`);
      }
    }
  }
  return planInfoView(await userPlan(user));
}

export async function cancel(user: User) {
  const sub = await activeSubscription(user.id);
  if (!sub || sub.provider !== "razorpay") throw new HttpError(404, "No active subscription to cancel");
  const e = await razorpay("POST", `/subscriptions/${encodeURIComponent(sub.provider_subscription_id)}/cancel`, { cancel_at_cycle_end: 1 });
  await upsertSubscription(e, { userId: user.id });
  return planInfoView(await userPlan(user));
}

export async function webhook(req: Request) {
  const body = new Uint8Array(await req.arrayBuffer());
  if (!(await validWebhookSignature(body, req.headers.get("x-razorpay-signature") ?? ""))) throw new HttpError(400, "Bad signature");
  let event: Record<string, unknown>;
  try {
    event = JSON.parse(new TextDecoder().decode(body));
  } catch {
    throw new HttpError(400, "Bad JSON");
  }
  if (String(event.event ?? "").startsWith("subscription.")) {
    // deno-lint-ignore no-explicit-any
    const entity = (event.payload as any)?.subscription?.entity ?? {};
    await upsertSubscription(entity);
  }
  return { ok: true };
}
