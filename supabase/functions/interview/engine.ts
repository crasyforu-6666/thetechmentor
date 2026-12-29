// The live interview: session creation, turn handling, escalation, background grading and finishing.
// Port of backend/app/services/interview_engine.py. Redis is replaced by Postgres:
//   live state -> interview.sessions.live (jsonb) · turn lock -> lock_token/lock_until · late escalation flag -> escalate_flag.
// Every turn runs as a background task (EdgeRuntime.waitUntil) that writes SSE events to the response stream.
// A dropped connection never leaves a half-finished turn: the task completes and saves its state, and the
// candidate resumes with GET /sessions/{id} (+ POST /start if the next question was not yet asked).

import { fullName, settings, shortName, TIERS } from "./config.ts";
import { type LiveState, type QuestionRow, type SessionRow, sql, type TurnRow } from "./db.ts";
import { decideProbe, gradeAnswer, trim } from "./evaluator.ts";
import { HttpError, type User } from "./http.ts";
import { Usage, streamText } from "./llm.ts";
import { type BankItem, nextTier, pickEscalation, planInterview } from "./planner.ts";
import { BRIDGE_TASK, CLOSING_TASK, contextBlock, fill, GREETING_TASK, systemPrompt } from "./prompts.ts";
import * as billing from "./billing.ts";
import { buildScorecard } from "./recommender.ts";

export const AWAITING_START = "awaiting_start";
export const AWAITING_ANSWER = "awaiting_answer";
export const AWAITING_PROBE_ANSWER = "awaiting_probe_answer";
export const AWAITING_NEXT = "awaiting_next"; // answer saved, next question not yet asked (resume with /start)
export const INTERVIEW_OVER = "interview_over"; // all questions answered; scorecard not yet built
export const COMPLETED = "completed";

export type Emit = (event: string, data: Record<string, unknown>) => void;

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;
const pending = new Set<Promise<unknown>>();

/** Keeps the worker alive until `p` settles, even after the response has been sent. */
export function background(p: Promise<unknown>): void {
  const tracked = p.catch((e) => console.error("background task failed", e)).finally(() => pending.delete(tracked));
  pending.add(tracked);
  if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(tracked);
}
/** Tests: wait for every background task. */
export async function drainBackground(): Promise<void> {
  while (pending.size) await Promise.all([...pending]);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const tierIdx = (t: string) => (TIERS as readonly string[]).indexOf(t);

// ------------------------------------------------------------------ question bank

async function loadBank(module: string): Promise<Map<string, QuestionRow>> {
  const rows = await sql<QuestionRow[]>`
    select id, question_code, module, experience_tier, category, difficulty_score, question_text, expected_answer, follow_up_probe
    from interview.questions where module = ${module} and is_active`;
  return new Map(rows.map((q) => [q.question_code, q]));
}

const bankItems = (bank: Map<string, QuestionRow>): BankItem[] =>
  [...bank.values()].map((q) => ({ code: q.question_code, tier: q.experience_tier, category: q.category, difficulty: q.difficulty_score }));

export async function listModules() {
  const rows = await sql<{ module: string; experience_tier: string; n: number }[]>`
    select module, experience_tier, count(*)::int as n from interview.questions where is_active group by 1, 2`;
  const out = new Map<string, { module: string; module_full_name: string; questions: number; tiers: Record<string, number> }>();
  for (const r of rows) {
    if (!out.has(r.module)) {
      out.set(r.module, { module: r.module, module_full_name: fullName(r.module), questions: 0, tiers: Object.fromEntries(TIERS.map((t) => [t, 0])) });
    }
    const m = out.get(r.module)!;
    m.tiers[r.experience_tier] = r.n;
    m.questions += r.n;
  }
  return [...out.values()].sort((a, b) => a.module.localeCompare(b.module));
}

// ------------------------------------------------------------------ helpers

async function addUsage(sessionId: string, u: Usage): Promise<void> {
  if (!u.inputTokens && !u.outputTokens) return;
  await sql`
    update interview.sessions set input_tokens = input_tokens + ${u.inputTokens}, output_tokens = output_tokens + ${u.outputTokens},
      cost_usd = cost_usd + ${Math.round(u.costUsd * 1e6) / 1e6}
    where id = ${sessionId}`;
}

const dayStart = () => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

async function turns(sessionId: string): Promise<TurnRow[]> {
  return await sql<TurnRow[]>`select * from interview.turns where session_id = ${sessionId} order by position`;
}

async function turnAt(sessionId: string, position: number): Promise<(TurnRow & { q: QuestionRow }) | null> {
  const [t] = await sql<(TurnRow & { q: QuestionRow })[]>`
    select t.*, to_jsonb(q) as q from interview.turns t join interview.questions q on q.id = t.question_id
    where t.session_id = ${sessionId} and t.position = ${position}`;
  return t ?? null;
}

async function loadSession(id: string): Promise<SessionRow | null> {
  const [s] = await sql<SessionRow[]>`select * from interview.sessions where id = ${id}`;
  return s ?? null;
}

const firstName = (s: SessionRow) => (s.user_name ? s.user_name.split(/\s+/)[0] : null);

async function saveState(sessionId: string, st: LiveState): Promise<void> {
  st.history = st.history.slice(-12); // the interviewer only needs recent context
  await sql`update interview.sessions set live = ${sql.json(st)} where id = ${sessionId}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ------------------------------------------------------------------ create / read

export async function createSession(user: User, body: Record<string, unknown>) {
  const module = String(body.module ?? "");
  const tier = String(body.experience_tier ?? "");
  if (!/^SAP_[A-Z]+$/.test(module)) throw new HttpError(422, "module must look like SAP_MM");
  if (tierIdx(tier) < 0) throw new HttpError(422, `experience_tier must be one of ${TIERS.join(", ")}`);
  const candidateName = body.candidate_name == null ? null : String(body.candidate_name).slice(0, 80);

  const bank = await loadBank(module);
  if (!bank.size) throw new HttpError(404, `${module} interviews are not available yet`);
  const plan = await billing.userPlan(user);
  const full = plan.pass?.pass_key === billing.FULL_INTERVIEW; // the long Full Mock Interview
  let n: number;
  let planTier = tier;
  if (full) {
    n = settings.proInterviewQuestions;
  } else if (billing.isPaid(plan)) {
    n = body.num_questions == null ? settings.defaultNumQuestions : Number(body.num_questions);
    if (!Number.isInteger(n) || n < settings.minQuestions || n > settings.maxQuestions) {
      throw new HttpError(422, `num_questions must be between ${settings.minQuestions} and ${settings.maxQuestions}`);
    }
    const perMonth = plan.limit;
    if (plan.used >= perMonth) {
      const name = plan.plan === "unlimited" ? "Unlimited" : "Pro";
      throw new HttpError(402, {
        code: "monthly_limit_reached",
        message: `You have used all ${perMonth} interviews in your ${name} plan for this month.` +
          (plan.plan === "pro" ? " Upgrade to Unlimited, or take a Day / Week pass for more." : ""),
        resets_at: plan.resetsAt?.toISOString() ?? null,
        upgrade: plan.plan === "pro" ? billing.upgradeOffer("pro") : null,
      });
    }
  } else {
    // Free: one short interview per account, ever, with a few random basic questions and the full review.
    n = settings.freeQuestions;
    planTier = settings.freeTier;
    if (plan.used >= settings.freeInterviewsPerMonth) {
      throw new HttpError(402, {
        code: "upgrade_required",
        message: `You have already taken your free interview. Take the complete ₹${settings.proInterviewInr} mock interview for a full, senior-level interview and a detailed report.`,
        free_resets_at: null,
        upgrade: billing.upgradeOffer(),
      });
    }
  }

  const today = dayStart();
  const [{ started }] = await sql<{ started: number }[]>`
    select count(*)::int as started from interview.sessions where user_id = ${user.id} and created_at >= ${today}`;
  if (started >= settings.maxSessionsPerUserPerDay) {
    throw new HttpError(429, `Daily limit reached (${settings.maxSessionsPerUserPerDay} interviews). Come back tomorrow.`);
  }
  if (settings.dailyBudgetUsd > 0) {
    const [{ spent }] = await sql<{ spent: number }[]>`
      select coalesce(sum(cost_usd), 0)::float8 as spent from interview.sessions where created_at >= ${today}`;
    if (spent >= settings.dailyBudgetUsd) throw new HttpError(503, "Today's interview capacity is used up. Please try again tomorrow.");
  }
  if (!billing.isPaid(plan) && settings.freeDailyBudgetUsd > 0) {
    const [{ spent }] = await sql<{ spent: number }[]>`
      select coalesce(sum(cost_usd), 0)::float8 as spent from interview.sessions where created_at >= ${today} and access = 'free'`;
    if (spent >= settings.freeDailyBudgetUsd) {
      throw new HttpError(402, {
        code: "free_capacity_full",
        message: "Today's free interviews are all taken. Try again tomorrow, or take the Full Mock Interview to start now.",
        upgrade: billing.upgradeOffer(),
      });
    }
  }

  const seen = (await sql<{ question_code: string }[]>`
    select t.question_code from interview.turns t join interview.sessions s on s.id = t.session_id
    where s.user_id = ${user.id} and s.module = ${module}`).map((r) => r.question_code);
  const id = crypto.randomUUID();
  const items = bankItems(bank);
  const queue = full ? ladder(items, tier, n, id, seen) : planInterview(items, planTier, n, id, seen);
  const live: LiveState = { queue: [...queue], position: 0, phase: AWAITING_START, probe_used: false, current_tier: planTier, used: [], history: [] };
  const userName = (candidateName ?? user.name ?? "").trim() || null;
  await sql`
    insert into interview.sessions (id, user_id, user_email, user_name, module, experience_tier, highest_tier, num_questions, access, status, plan, live, pass_id)
    values (${id}, ${user.id}, ${user.email}, ${userName}, ${module}, ${planTier}, ${planTier}, ${queue.length}, ${plan.plan}, 'created',
            ${sql.json(queue)}, ${sql.json(live)}, ${plan.pass?.id ?? null})`;
  return { session_id: id, module, experience_tier: planTier, num_questions: queue.length, status: "created", access: plan.plan, full_interview: full };
}

/** Full Mock Interview: questions from the candidate's level up to 10+ years, more at their own level, easiest first. */
function ladder(items: BankItem[], tier: string, n: number, seed: string, seen: string[]): string[] {
  const steps = TIERS.slice(Math.max(TIERS.indexOf(tier as typeof TIERS[number]), 0));
  const out: string[] = [];
  const taken = new Set<string>();
  steps.forEach((t, i) => {
    const left = n - out.length;
    const share = i === steps.length - 1 ? left : Math.max(1, Math.round(left * (i === 0 ? 0.4 : 1 / (steps.length - i))));
    const pool = items.filter((b) => !taken.has(b.code));
    for (const code of planInterview(pool, t, share, `${seed}:${t}`, seen)) {
      if (out.length < n && !taken.has(code)) { out.push(code); taken.add(code); }
    }
  });
  return out;
}

export async function getOwned(sessionId: string, user: User): Promise<SessionRow> {
  const sess = UUID.test(sessionId) ? await loadSession(sessionId) : null;
  if (!sess || sess.user_id !== user.id) throw new HttpError(404, "Interview not found");
  return sess;
}

export async function listSessions(user: User, limit: number) {
  const rows = await sql<SessionRow[]>`
    select * from interview.sessions where user_id = ${user.id} order by created_at desc limit ${limit}`;
  return rows.map((s) => ({
    session_id: s.id, module: s.module, experience_tier: s.experience_tier, num_questions: s.num_questions, status: s.status,
    overall_score: s.status === "completed" ? s.overall_score : null, created_at: new Date(s.created_at).toISOString(),
  }));
}

/** Live state; rebuilt from the turns if it is missing. */
export async function ensureState(sess: SessionRow): Promise<LiveState> {
  const live = sess.live as LiveState;
  if (live && Array.isArray(live.queue) && live.phase) return live;
  const ts = await turns(sess.id);
  const queue = [...sess.plan];
  for (const t of ts) if (t.position < queue.length) queue[t.position] = t.question_code;
  const st: LiveState = {
    queue, position: 0, phase: AWAITING_START, probe_used: false,
    current_tier: sess.highest_tier ?? sess.experience_tier, used: ts.map((t) => t.question_code), history: [],
  };
  if (sess.status === "completed") {
    st.phase = COMPLETED;
    st.position = Math.max(ts.length - 1, 0);
  } else if (ts.length) {
    const last = ts[ts.length - 1];
    st.position = last.position;
    if (last.answer_text == null) st.phase = AWAITING_ANSWER;
    else if (last.probe_text && last.probe_answer_text == null) [st.phase, st.probe_used] = [AWAITING_PROBE_ANSWER, true];
    else if (last.position + 1 < queue.length) st.phase = AWAITING_NEXT;
    else st.phase = INTERVIEW_OVER;
  }
  await saveState(sess.id, st);
  return st;
}

export async function stateView(sess: SessionRow) {
  const st = await ensureState(sess);
  let current: string | null = null, probe: string | null = null;
  const started = st.phase !== AWAITING_START;
  if (started && ![COMPLETED, INTERVIEW_OVER, AWAITING_NEXT].includes(st.phase)) {
    const t = await turnAt(sess.id, st.position);
    if (t) {
      current = t.q.question_text;
      probe = st.phase === AWAITING_PROBE_ANSWER ? t.probe_text : null;
    }
  }
  return {
    session_id: sess.id, module: sess.module, status: sess.status, phase: st.phase,
    position: started ? st.position + 1 : 0, total: st.queue.length, current_question: current, current_probe: probe,
  };
}

// ------------------------------------------------------------------ background grading

/** Grades one turn. `force` re-grades even if another worker claimed it (used by /finish for stragglers). */
async function gradeTurn(sessionId: string, position: number, force = false): Promise<void> {
  const claimed = await sql`
    update interview.turns set grading_started_at = now()
    where session_id = ${sessionId} and position = ${position} and answer_text is not null
      and (${force} or (grade is null and (grading_started_at is null or grading_started_at < now() - interval '90 seconds')))
    returning position`;
  if (!claimed.length) return;
  const turn = await turnAt(sessionId, position);
  const sess = await loadSession(sessionId);
  if (!turn || !sess || turn.answer_text == null) return;
  const usage = new Usage();
  let g: Record<string, unknown> | null = null;
  try {
    g = await gradeAnswer({
      module: shortName(sess.module), tier: turn.experience_tier, category: turn.category, difficulty: turn.q.difficulty_score,
      question: turn.q.question_text, expected: turn.q.expected_answer, answer: turn.answer_text, probe: turn.probe_text,
      probeAnswer: turn.probe_answer_text, usage,
      model: sess.access === "free" ? settings.modelGraderFree : settings.modelGrader,
    });
  } catch (e) {
    console.error(`grading failed for ${sessionId} #${position}`, e); // recorded as ungraded; /finish retries once
  }
  if (g) {
    await sql`
      update interview.turns set grade = ${sql.json(g as never)}, part_1_score = ${g.part_1_score as number},
        part_2_score = ${g.part_2_score as number}, part_3_score = ${g.part_3_score as number},
        total_score = ${g.total_score as number}, graded_at = now()
      where session_id = ${sessionId} and position = ${position}`;
  } else {
    await sql`update interview.turns set graded_at = now() where session_id = ${sessionId} and position = ${position} and grade is null`;
  }
  await addUsage(sessionId, usage);
  if (g) await flagLateEscalation(sessionId);
}

/** A grade that lands after the decision window can still complete a qualifying pair: leave a flag that the next
 * decision reads. The value is the tier the pair was earned in, so a stale flag is ignored. */
async function flagLateEscalation(sessionId: string): Promise<void> {
  const sess = await loadSession(sessionId);
  const st = sess?.live as LiveState | undefined;
  if (!sess || !st?.phase || ![AWAITING_ANSWER, AWAITING_PROBE_ANSWER].includes(st.phase) || !nextTier(st.current_tier)) return;
  const answered = (await turns(sessionId)).filter((t) => t.answer_text != null);
  const pair = answered.slice(-settings.escalationStreak);
  if (
    pair.length === settings.escalationStreak &&
    pair.every((t) => t.experience_tier === st.current_tier && (t.total_score ?? 0) >= settings.escalationThreshold)
  ) {
    await sql`update interview.sessions set escalate_flag = ${st.current_tier} where id = ${sessionId}`;
  }
}

function scheduleGrading(sessionId: string, position: number): void {
  background(gradeTurn(sessionId, position));
}

/** Totals for the given positions; null where grading is still pending (or failed) after `timeoutS`. */
async function waitForGrades(sessionId: string, positions: number[], timeoutS: number): Promise<Map<number, number | null>> {
  const deadline = Date.now() + timeoutS * 1000;
  while (true) {
    const rows = positions.length
      ? await sql<{ position: number; total_score: number | null; graded_at: Date | null }[]>`
        select position, total_score, graded_at from interview.turns where session_id = ${sessionId} and position in ${sql(positions)}`
      : [];
    const done = new Map(rows.filter((r) => r.graded_at).map((r) => [r.position, r.total_score]));
    if (done.size === positions.length || Date.now() >= deadline) return new Map(positions.map((p) => [p, done.get(p) ?? null]));
    await sleep(500);
  }
}

// ------------------------------------------------------------------ escalation

/** Question for slot st.position + 1, applying Dynamic Level Escalation. Mutates st. */
async function decideNext(sess: SessionRow, st: LiveState, bank: Map<string, QuestionRow>): Promise<[QuestionRow, boolean]> {
  const nxt = st.position + 1;
  const recent = (await turns(sess.id)).slice(-settings.escalationStreak);
  const up = sess.access === "free" ? null : nextTier(st.current_tier); // the free intro stays on basic questions
  const [flag] = await sql<{ escalate_flag: string | null }[]>`
    with old as (select escalate_flag from interview.sessions where id = ${sess.id} for update)
    update interview.sessions s set escalate_flag = null from old where s.id = ${sess.id} returning old.escalate_flag`;
  let escalate = Boolean(up) && flag?.escalate_flag === st.current_tier;
  if (!escalate && up && recent.length === settings.escalationStreak && recent.every((t) => t.experience_tier === st.current_tier)) {
    const positions = recent.map((t) => t.position);
    const known = await waitForGrades(sess.id, positions, 0);
    if (![...known.values()].some((v) => v != null && v < settings.escalationThreshold)) {
      const totals = await waitForGrades(sess.id, positions, settings.escalationWaitSeconds);
      escalate = [...totals.values()].every((v) => v != null && v >= settings.escalationThreshold);
    }
  }
  if (escalate && up) {
    st.current_tier = up;
    await sql`
      update interview.sessions set escalations = escalations + 1,
        highest_tier = case when ${tierIdx(up)} > array_position(${sql.array([...TIERS])}::text[], coalesce(highest_tier, experience_tier)) - 1
                            then ${up} else highest_tier end
      where id = ${sess.id}`;
    console.log(`session ${sess.id} escalated to ${up} before question ${nxt + 1}`);
  }
  const planned = bank.get(st.queue[nxt])!;
  if (tierIdx(planned.experience_tier) < tierIdx(st.current_tier)) {
    // Level persists after an escalation: keep pulling from the higher tier.
    const exclude = new Set([...st.used, ...st.queue]);
    const pick = pickEscalation(bankItems(bank), planned.category, st.current_tier, exclude, `${sess.id}:${nxt}`);
    if (pick) {
      st.queue[nxt] = pick.code;
      return [bank.get(pick.code)!, true];
    }
  }
  return [planned, false];
}

// ------------------------------------------------------------------ streaming turns

/** Streams one short interviewer utterance; falls back to fixed text if the model is unavailable. */
async function say(emit: Emit, o: {
  sess: SessionRow; st: LiveState; task: string; mock: string; fallback: string; usage: Usage; maxTokens?: number;
}): Promise<string> {
  const { sess, st } = o;
  if (sess.access === "free" && settings.freeCannedTurns) {
    // Free plan: fixed small talk, so AI spend goes only to the follow-up decision and the grading.
    emit("token", { text: o.mock });
    st.history.push({ role: "interviewer", text: o.mock });
    return o.mock;
  }
  const system = systemPrompt(sess.module, fullName(sess.module), sess.experience_tier, sess.user_name);
  const parts: string[] = [];
  try {
    for await (
      const piece of streamText({
        model: settings.modelTurn, system, usage: o.usage, mock: () => o.mock, maxTokens: o.maxTokens ?? 220,
        messages: [{ role: "user", content: `${contextBlock(st.history)}\n\n${o.task}` }],
      })
    ) {
      parts.push(piece);
      emit("token", { text: piece });
    }
  } catch (e) {
    console.error("interviewer stream failed", e); // the interview must go on; the question itself comes from the bank
    if (!parts.length) {
      parts.push(o.fallback);
      emit("token", { text: o.fallback });
    }
  }
  const text = parts.join("").trim();
  if (text) st.history.push({ role: "interviewer", text });
  return text;
}

async function ask(emit: Emit, sess: SessionRow, st: LiveState, q: QuestionRow, position: number, escalated: boolean): Promise<void> {
  await sql`
    insert into interview.turns (session_id, position, question_id, question_code, experience_tier, category, escalated)
    values (${sess.id}, ${position}, ${q.id}, ${q.question_code}, ${q.experience_tier}, ${q.category}, ${escalated})`;
  st.position = position;
  st.phase = AWAITING_ANSWER;
  st.probe_used = false;
  st.queue[position] = q.question_code;
  st.used.push(q.question_code);
  st.history.push({ role: "interviewer", text: q.question_text });
  await sql`update interview.sessions set status = 'active' where id = ${sess.id} and status = 'created'`;
  await saveState(sess.id, st);
  emit("question", { position: position + 1, total: st.queue.length, text: q.question_text });
  emit("state", { phase: st.phase, position: position + 1, total: st.queue.length });
}

/** Greeting + Q1, or bridge + next question (escalation decided while the bridge streams). */
async function advance(emit: Emit, sess: SessionRow, st: LiveState, usage: Usage): Promise<void> {
  const bank = await loadBank(sess.module);
  if (st.phase === AWAITING_START) {
    const first = firstName(sess) ?? "there";
    const mod = shortName(sess.module);
    await say(emit, {
      sess, st, usage,
      task: fill(GREETING_TASK, { n: st.queue.length, module: mod }),
      mock: `Hello ${first}, I am Anshuman from YourOneMentor. This is a ${st.queue.length}-question ${mod} mock interview, so answer as you would with a real client panel. Let's begin.`,
      fallback: `Hello ${first}, I am Anshuman from YourOneMentor. Let's begin your ${mod} mock interview.`,
    });
    await ask(emit, sess, st, bank.get(st.queue[0])!, 0, false);
    return;
  }
  const decision = decideNext(sess, st, bank);
  decision.catch(() => {}); // awaited below; avoid an unhandled rejection while the bridge streams
  try {
    await say(emit, { sess, st, usage, task: BRIDGE_TASK, mock: "Okay, noted. Let's move to the next one.", fallback: "Okay, let's move on.", maxTokens: 120 });
  } finally {
    const [q, escalated] = await decision;
    await ask(emit, sess, st, q, st.position + 1, escalated);
  }
}

async function close(emit: Emit, sess: SessionRow, st: LiveState, usage: Usage): Promise<void> {
  st.phase = INTERVIEW_OVER;
  await saveState(sess.id, st);
  const first = firstName(sess) ?? "there";
  await say(emit, {
    sess, st, usage, task: CLOSING_TASK,
    mock: `Thank you ${first}, that completes the interview. Your YourOneMentor Readiness Scorecard is being prepared.`,
    fallback: `Thank you ${first}, that completes the interview. Your scorecard is being prepared.`,
  });
  await saveState(sess.id, st);
  emit("state", { phase: INTERVIEW_OVER, position: st.position + 1, total: st.queue.length });
}

/** Start the interview, or resume after a dropped connection (next question not yet asked). */
export async function runStart(sessionId: string, emit: Emit): Promise<void> {
  const usage = new Usage();
  const sess = (await loadSession(sessionId))!;
  const st = await ensureState(sess);
  if (st.phase === AWAITING_START || st.phase === AWAITING_NEXT) await advance(emit, sess, st, usage);
  await addUsage(sessionId, usage);
}

export async function runAnswer(sessionId: string, answer: string, emit: Emit): Promise<void> {
  const usage = new Usage();
  const sess = (await loadSession(sessionId))!;
  const st = await ensureState(sess);
  const turn = (await turnAt(sessionId, st.position))!;
  const text = trim(answer);

  if (st.phase === AWAITING_ANSWER) {
    await sql`update interview.turns set answer_text = ${text}, answered_at = now() where session_id = ${sessionId} and position = ${st.position}`;
    st.history.push({ role: "candidate", text: text || "(no answer)" });
    let probe: string | null = null;
    if (!st.probe_used) {
      probe = await decideProbe({
        module: shortName(sess.module), tier: turn.experience_tier, question: turn.q.question_text,
        suggestedProbe: turn.q.follow_up_probe, expected: turn.q.expected_answer, answer: text, usage,
      });
    }
    if (probe) {
      await sql`update interview.turns set probe_text = ${probe} where session_id = ${sessionId} and position = ${st.position}`;
      st.phase = AWAITING_PROBE_ANSWER;
      st.probe_used = true;
      st.history.push({ role: "interviewer", text: probe });
      await saveState(sessionId, st);
      emit("probe", { text: probe });
      emit("state", { phase: st.phase, position: st.position + 1, total: st.queue.length });
      await addUsage(sessionId, usage);
      return;
    }
  } else { // AWAITING_PROBE_ANSWER
    await sql`update interview.turns set probe_answer_text = ${text} where session_id = ${sessionId} and position = ${st.position}`;
    st.history.push({ role: "candidate", text: text || "(no answer)" });
  }

  scheduleGrading(sessionId, st.position);
  if (st.position + 1 >= st.queue.length) {
    await close(emit, sess, st, usage);
  } else {
    st.phase = AWAITING_NEXT;
    await saveState(sessionId, st);
    await advance(emit, sess, st, usage);
  }
  await addUsage(sessionId, usage);
}

// ------------------------------------------------------------------ lock + SSE

export async function acquireLock(sessionId: string, ttlS = 180): Promise<string | null> {
  const token = crypto.randomUUID();
  const rows = await sql`
    update interview.sessions set lock_token = ${token}, lock_until = now() + make_interval(secs => ${ttlS})
    where id = ${sessionId} and (lock_until is null or lock_until < now()) returning id`;
  return rows.length ? token : null;
}

export async function releaseLock(sessionId: string, token: string): Promise<void> {
  await sql`update interview.sessions set lock_token = null, lock_until = null where id = ${sessionId} and lock_token = ${token}`;
}

const enc = new TextEncoder();
const sse = (event: string, data: Record<string, unknown>) => enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

/** Runs `work` under the session lock as a background task and relays its events as SSE. */
export async function streamed(sessionId: string, work: (emit: Emit) => Promise<void>): Promise<ReadableStream<Uint8Array>> {
  const token = await acquireLock(sessionId);
  if (!token) throw new HttpError(409, "Your previous answer is still being processed");
  let ctrl!: ReadableStreamDefaultController<Uint8Array>;
  let open = true;
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      ctrl = c;
    },
    cancel() {
      open = false; // client went away: the turn still completes and saves its state
    },
  });
  const push = (chunk: Uint8Array) => {
    if (!open) return;
    try {
      ctrl.enqueue(chunk);
    } catch {
      open = false;
    }
  };
  const emit: Emit = (event, data) => push(sse(event, data));
  background((async () => {
    try {
      await work(emit);
    } catch (e) {
      console.error(`turn failed for ${sessionId}`, e);
      emit("error", { message: "Something went wrong on our side. Please refresh to continue." });
    } finally {
      try {
        await releaseLock(sessionId, token);
      } finally {
        emit("done", {});
        if (open) {
          try {
            ctrl.close();
          } catch { /* already closed */ }
        }
      }
    }
  })());
  return stream;
}

// ------------------------------------------------------------------ finish

/** Waits for grading, re-grades failures once, builds the scorecard. Idempotent. Stays under the 150 s response limit. */
export async function finish(sess: SessionRow): Promise<Record<string, unknown>> {
  if (sess.status === "completed" && sess.scorecard) return sess.scorecard;
  const deadline = Date.now() + 130_000;
  const answered = (await turns(sess.id)).filter((t) => t.answer_text != null).map((t) => t.position);
  const totals = await waitForGrades(sess.id, answered, settings.finishWaitSeconds);
  const retry = [...totals.entries()].filter(([, v]) => v == null).map(([p]) => p);
  // Re-grade stragglers and failures, 4 at a time, but never past the deadline.
  for (let i = 0; i < retry.length && Date.now() < deadline - 20_000; i += 4) {
    const batch = retry.slice(i, i + 4).map((p) => gradeTurn(sess.id, p, true).catch((e) => console.error("regrade failed", e)));
    await Promise.race([Promise.all(batch), sleep(Math.max(deadline - Date.now(), 0))]);
  }

  const done = (await sql<(TurnRow & { question_text: string })[]>`
    select t.*, q.question_text from interview.turns t join interview.questions q on q.id = t.question_id
    where t.session_id = ${sess.id} and t.answer_text is not null order by t.position`);
  const fresh = (await loadSession(sess.id))!;
  const card = buildScorecard({
    module: fresh.module, experienceTier: fresh.experience_tier, escalations: fresh.escalations, highestTier: fresh.highest_tier,
    turns: done.map((t) => ({ question_code: t.question_code, category: t.category, experience_tier: t.experience_tier, escalated: t.escalated, grade: t.grade })),
  });
  card.questions_planned = fresh.plan.length;
  card.questions_answered = done.length;
  card.questions = done.map((t) => {
    const g = (t.grade ?? {}) as Record<string, unknown>;
    return {
      number: t.position + 1, question: t.question_text, level_up: t.escalated, answered: Boolean(t.answer_text?.trim()),
      probe: t.probe_text, total_score: g.total_score ?? null, part_1_score: g.part_1_score ?? null,
      part_2_score: g.part_2_score ?? null, part_3_score: g.part_3_score ?? null,
      artifacts_missed: g.artifacts_missed ?? [], coaching_tip: g.coaching_tip ?? null,
    };
  });
  card.candidate_name = fresh.user_name;
  card.access = fresh.access;
  card.upgrade = fresh.access === "free" ? billing.upgradeOffer() : null;
  const [passRow] = fresh.pass_id ? await sql<{ pass_key: string }[]>`select pass_key from interview.passes where id = ${fresh.pass_id}` : [];
  card.full_interview = passRow?.pass_key === billing.FULL_INTERVIEW;
  if (card.full_interview) {
    const weak = ((card.artifacts_to_revise as string[] | undefined) ?? []).slice(0, 6);
    const text = `Hi Anshuman, I completed the Full Mock Interview (${shortName(fresh.module)}). ` +
      `Score: ${card.overall_score}/10 (${card.band}). Areas to improve: ${weak.join(", ") || "see report"}. ` +
      `Please send my detailed report on WhatsApp. Email: ${fresh.user_email ?? ""}. Interview ID: ${fresh.id}`;
    card.report_whatsapp_url = `https://wa.me/${settings.whatsappNumber.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
    // Tell the admin dashboard, so the report can be sent even if the candidate never taps the button.
    try {
      await sql`insert into public.leads (type, name, email, interest, source, data)
        values ('interview_report', ${fresh.user_name}, ${fresh.user_email}, ${`Full Mock Interview report: ${shortName(fresh.module)} ${card.overall_score}/10`.slice(0, 200)},
          'mock-interview', ${sql.json({ session_id: fresh.id, score: card.overall_score, band: card.band, revise: weak } as never)})`;
    } catch (e) { console.error("report lead insert failed", e); }
  }

  const st = (fresh.live ?? {}) as LiveState;
  if (st.phase) st.phase = COMPLETED;
  await sql`
    update interview.sessions set scorecard = ${sql.json(card as never)},
      overall_score = ${(card.questions_graded as number) ? (card.overall_score as number) : null},
      status = 'completed', completed_at = now(), live = ${sql.json(st)}
    where id = ${sess.id}`;
  return card;
}
