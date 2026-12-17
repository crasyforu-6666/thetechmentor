// AI SAP Mock Interview API (Anshuman) for youronementor.com, as one Supabase Edge Function.
// Same routes and payloads as the FastAPI backend, under https://<project>.supabase.co/functions/v1/interview
//
//   GET  /health · GET /modules · GET /plans (public)
//   GET  /me/plan · POST /sessions · GET /sessions · GET /sessions/{id}
//   POST /sessions/{id}/start (SSE) · POST /sessions/{id}/answer (SSE) · POST /sessions/{id}/finish · GET /sessions/{id}/scorecard
//   POST /billing/subscribe · POST /billing/verify · POST /billing/cancel · POST /billing/webhook (Cashfree, signed)
//   POST /billing/pass · POST /billing/pass/verify (one-time Day / Week pass)
//
// SSE events: token {text} · question {position, total, text} · probe {text} · state {phase, position, total} · error {message} · done {}
// Deploy with verify_jwt = false: the function checks Supabase tokens itself, and /plans and the webhook are public.

import { currentUser } from "./auth.ts";
import * as billing from "./billing.ts";
import { settings } from "./config.ts";
import { sql } from "./db.ts";
import * as engine from "./engine.ts";
import { HttpError } from "./http.ts";

function corsHeaders(req: Request): Record<string, string> {
  const o = req.headers.get("origin") ?? "";
  const ok = settings.corsOrigins.includes(o) || /^https:\/\/([a-z0-9-]+\.)*youronementor\.com$/.test(o) ||
    /^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(o);
  return {
    "Access-Control-Allow-Origin": ok ? o : settings.corsOrigins[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

const json = (req: Request, body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders(req), "Content-Type": "application/json", ...extra } });

const SSE_HEADERS = { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "X-Accel-Buffering": "no", Connection: "keep-alive" };

async function body(req: Request): Promise<Record<string, unknown>> {
  try {
    const b = await req.json();
    if (b && typeof b === "object" && !Array.isArray(b)) return b as Record<string, unknown>;
  } catch { /* fall through */ }
  throw new HttpError(422, "Request body must be a JSON object");
}

/** Path after the function name: /functions/v1/interview/sessions -> /sessions (also accepts an /api/v1 prefix). */
function route(url: URL): string {
  // Strip the function name, whatever it is deployed as (interview, interview-staging, ...).
  let p = url.pathname.replace(/\/+$/, "").replace(/^(\/functions\/v1)?\/interview[a-z0-9-]*/, "");
  p = p.replace(/^\/api\/v1/, "");
  return p || "/";
}

export async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  const url = new URL(req.url);
  const path = route(url);
  const m = req.method;
  let match: RegExpMatchArray | null;
  try {
    if (m === "GET" && path === "/health") {
      await sql`select 1`;
      return json(req, { status: "ok", database: "ok" });
    }
    if (m === "GET" && path === "/plans") return json(req, billing.upgradeOffer("free"));
    if (m === "GET" && path === "/modules") return json(req, await engine.listModules());
    if (m === "POST" && path === "/billing/webhook") return json(req, await billing.webhook(req));

    const user = await currentUser(req);

    if (m === "GET" && path === "/me/plan") return json(req, billing.planInfoView(await billing.userPlan(user)));
    if (m === "POST" && path === "/billing/subscribe") return json(req, await (async () => { const b = await body(req); return billing.subscribe(user, String(b.plan ?? ""), b); })());
    if (m === "POST" && path === "/billing/verify") return json(req, await billing.verify(user, await body(req)));
    if (m === "POST" && path === "/billing/cancel") return json(req, await billing.cancel(user));
    if (m === "POST" && path === "/billing/pass") return json(req, await (async () => { const b = await body(req); return billing.buyPass(user, String(b.pass ?? ""), b); })());
    if (m === "POST" && path === "/billing/pass/verify") return json(req, await billing.verifyPass(user, await body(req)));

    if (m === "POST" && path === "/sessions") return json(req, await engine.createSession(user, await body(req)), 201);
    if (m === "GET" && path === "/sessions") {
      const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 20) || 20, 1), 100);
      return json(req, await engine.listSessions(user, limit));
    }
    if ((match = path.match(/^\/sessions\/([^/]+)(?:\/(start|answer|finish|scorecard))?$/))) {
      const [, id, action] = match;
      const sess = await engine.getOwned(id, user);
      if (!action && m === "GET") return json(req, await engine.stateView(sess));
      if (action === "start" && m === "POST") {
        const st = await engine.ensureState(sess);
        if (st.phase !== engine.AWAITING_START && st.phase !== engine.AWAITING_NEXT) {
          throw new HttpError(409, `Interview is ${st.phase.replaceAll("_", " ")}`);
        }
        const stream = await engine.streamed(sess.id, (emit) => engine.runStart(sess.id, emit));
        return new Response(stream, { headers: { ...corsHeaders(req), ...SSE_HEADERS } });
      }
      if (action === "answer" && m === "POST") {
        const b = await body(req);
        if (typeof b.answer !== "string") throw new HttpError(422, "answer must be a string");
        if (b.answer.length > 20_000) throw new HttpError(422, "answer is too long");
        const st = await engine.ensureState(sess);
        if (st.phase !== engine.AWAITING_ANSWER && st.phase !== engine.AWAITING_PROBE_ANSWER) {
          const hint = st.phase === engine.AWAITING_NEXT ? " Call /start to continue." : "";
          throw new HttpError(409, `Not expecting an answer now (${st.phase}).${hint}`);
        }
        const answer = b.answer;
        const stream = await engine.streamed(sess.id, (emit) => engine.runAnswer(sess.id, answer, emit));
        return new Response(stream, { headers: { ...corsHeaders(req), ...SSE_HEADERS } });
      }
      if (action === "finish" && m === "POST") {
        if (sess.status === "completed" && sess.scorecard) return json(req, sess.scorecard);
        const token = await engine.acquireLock(sess.id, 300);
        if (!token) throw new HttpError(409, "An answer is still being processed, try again in a moment");
        try {
          return json(req, await engine.finish(sess));
        } finally {
          await engine.releaseLock(sess.id, token);
        }
      }
      if (action === "scorecard" && m === "GET") {
        if (sess.status !== "completed" || !sess.scorecard) throw new HttpError(409, "The scorecard is available once the interview is finished");
        return json(req, sess.scorecard);
      }
    }
    throw new HttpError(404, "Not found");
  } catch (e) {
    if (e instanceof HttpError) return json(req, { detail: e.detail }, e.status, e.headers);
    console.error(`${m} ${path} failed`, e);
    return json(req, { detail: "Something went wrong on our side. Please try again." }, 500);
  }
}
