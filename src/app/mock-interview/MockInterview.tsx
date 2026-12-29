"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { brand, contact, mockInterview as t } from "@/content/site";
import { loadCashfree } from "@/lib/cashfree";
import { sb } from "@/lib/supabase";

/* ---------- API types (interview backend /api/v1) ---------- */
type PaidPlan = {
  key: string; name: string; tier: string; billing: "monthly" | "yearly"; price_per_month_inr: number;
  billed_inr: number; billed_every: string; save_percent: number; interviews_per_month: number; available: boolean;
};
type PassOffer = { key: string; name: string; price_inr: number; interviews: number; valid_for: string; available?: boolean; featured?: boolean; questions?: number };
type Offer = {
  headline: string; benefits: string[]; plans: PaidPlan[]; payments_enabled: boolean;
  passes?: PassOffer[]; passes_enabled?: boolean;
};
type Buyable = PaidPlan | PassOffer;
const isPass = (p: Buyable): p is PassOffer => "price_inr" in p;
type Plan = {
  plan: "free" | "pro" | "unlimited"; plan_name: string; plan_key: string | null; billing: string | null;
  pro_until: string | null; interviews_per_month: number; interviews_left: number; resets_at: string | null;
  free_questions: number; full_interview_questions: number; upgrade: Offer | null;
  pass?: { key: string; name: string; interviews: number; valid_until: string | null } | null;
};
type Pillar = { label: string; score: number; max: number };
type Card = {
  title: string; candidate_name: string | null; module_name: string; overall_score: number; band: string; message: string;
  questions_answered: number; questions_planned: number; escalations: number; highest_tier_reached: string;
  pillars: Record<string, Pillar>;
  cta: { headline: string; message: string; whatsapp_url: string; whatsapp_number: string; booking_url: string } | null;
  recommendations: { reason: string; course: { title: string; url: string; covers?: string } }[];
  artifacts_you_know: string[]; artifacts_to_revise: string[];
  questions: { number: number; level_up: boolean; question: string; probe: string | null; total_score: number | null;
    part_1_score: number; part_2_score: number; part_3_score: number; coaching_tip: string | null; artifacts_missed?: string[] }[];
  access?: string; upgrade?: Offer | null; full_interview?: boolean; report_whatsapp_url?: string;
};
type Msg = { kind: "ai" | "q" | "me"; who: string; text: string; typing?: boolean };
type Stage = "loading" | "intro" | "setup" | "interview" | "waiting" | "report";
class ApiError extends Error {
  constructor(public status: number, message: string, public detail?: Record<string, unknown>) { super(message); }
}

const SID_KEY = "ttm_interview_session";
const inr = (n: number) => "₹" + n.toLocaleString("en-IN");
const store = (v: string | null) => { try { if (v) localStorage.setItem(SID_KEY, v); else localStorage.removeItem(SID_KEY); } catch { /* private mode */ } };
const stored = () => { try { return localStorage.getItem(SID_KEY); } catch { return null; } };
const fallbackPlans: PaidPlan[] = t.plans.flatMap((p) => (["yearly", "monthly"] as const).map((b) => ({
  key: `${p.tier}_${b}`, name: `${p.name} · ${b === "yearly" ? "Yearly" : "Monthly"}`, tier: p.tier, billing: b,
  price_per_month_inr: p[b], billed_inr: b === "yearly" ? p.yearly * 12 : p.monthly, billed_every: b === "yearly" ? "year" : "month",
  save_percent: b === "yearly" ? Math.round(100 * (1 - p.yearly / p.monthly)) : 0, interviews_per_month: p.interviews, available: false,
})));

async function token(): Promise<string | null> {
  const { data } = await sb().auth.getSession();
  return data.session?.access_token ?? null;
}

/** Vercel preview builds talk to the `interview-staging` function, so live users are never affected by a preview. */
const apiBase = () =>
  typeof window !== "undefined" && window.location.hostname.endsWith(".vercel.app") ? t.api.replace(/\/interview$/, "/interview-staging") : t.api;

async function api(path: string, init: RequestInit = {}): Promise<Response> {
  const tok = await token();
  const r = await fetch(apiBase() + path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(tok ? { Authorization: `Bearer ${tok}` } : {}), ...(init.headers || {}) },
  });
  if (!r.ok) {
    let msg = r.status === 401 ? "Please log in again." : `Something went wrong (${r.status}). Please try again.`;
    let detail: Record<string, unknown> | undefined;
    try {
      const j = await r.json();
      if (typeof j.detail === "string") msg = j.detail;
      else if (j.detail && typeof j.detail === "object") { detail = j.detail; msg = String(j.detail.message || msg); }
    } catch { /* not JSON */ }
    throw new ApiError(r.status, msg, detail);
  }
  return r;
}

/* ---------- Cashfree Checkout ---------- */
type Checkout =
  | { kind: "order"; mode: "sandbox" | "production"; payment_session_id: string; order_id: string }
  | { kind: "subscription"; mode: "sandbox" | "production"; subscription_session_id: string; subscription_id: string };
/** Cashfree needs a mobile number for every payment; asked once and remembered on this device. */
function askPhone(): string | null {
  let saved = "";
  try { saved = localStorage.getItem("ttm_phone") || ""; } catch { /* ignore */ }
  const v = (saved || window.prompt("Your mobile number (for the payment receipt):") || "").trim();
  if (!/^[0-9+ \-]{10,20}$/.test(v)) return null;
  try { localStorage.setItem("ttm_phone", v); } catch { /* ignore */ }
  return v;
}
const waPass = (p: PassOffer, email?: string) =>
  `${contact.whatsappUrl}?text=${encodeURIComponent(`Hi Anshuman, I${email ? ` (${email})` : ""} want the AI Mock Interview ${p.name} (${inr(p.price_inr)}, ${p.interviews} interviews in ${p.valid_for}).`)}`;
const waPlan = (p: PaidPlan, email?: string) =>
  `${contact.whatsappUrl}?text=${encodeURIComponent(`Hi Anshuman, I${email ? ` (${email})` : ""} want the AI Mock Interview ${p.name} plan (${inr(p.price_per_month_inr)}/month${p.billing === "yearly" ? `, ${inr(p.billed_inr)} billed yearly` : ""}).`)}`;

/* ---------- voice (Chrome / Android) ---------- */
type Recog = { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: (() => void) | null };
function makeRecog(): Recog | null {
  const W = window as unknown as { SpeechRecognition?: new () => Recog; webkitSpeechRecognition?: new () => Recog };
  const C = W.SpeechRecognition || W.webkitSpeechRecognition;
  if (!C) return null;
  const r = new C(); r.lang = "en-IN"; r.continuous = true; r.interimResults = true; return r;
}

/* ---------- plan picker ---------- */
function Plans({ offer, email, onBuy, busyKey }: { offer: Offer | null; email?: string; onBuy?: (p: Buyable) => void; busyKey?: string | null }) {
  const all: PassOffer[] = offer?.passes?.length ? offer.passes : t.passes;
  const featured = all.filter((p) => p.featured);
  const passes = all.filter((p) => !p.featured);
  const [cycle, setCycle] = useState<"yearly" | "monthly">("yearly");
  const plans = (offer?.plans?.length ? offer.plans : fallbackPlans).filter((p) => p.billing === cycle);
  const maxSave = Math.max(0, ...(offer?.plans?.length ? offer.plans : fallbackPlans).map((p) => p.save_percent));
  return (
    <div>
      {featured.map((p) => {
        const pay = Boolean(onBuy && offer?.passes_enabled && p.available);
        return (
          <div key={p.key} className="mi-plan best mi-featured">
            <span className="mi-tag">Recommended</span>
            <h3>{p.name}</h3>
            <div className="mi-price">{inr(p.price_inr)}<small> one interview</small></div>
            <div className="mi-bill">One-time payment · no auto-renewal</div>
            <ul>{t.fullInterview.points.map((x) => <li key={x}>{x}</li>)}</ul>
            {pay ? (
              <button type="button" className="mi-btn" disabled={busyKey === p.key} onClick={() => onBuy?.(p)}>
                {busyKey === p.key ? "Opening…" : t.fullInterview.cta(inr(p.price_inr))}
              </button>
            ) : (
              <a className="mi-btn" href={waPass(p, email)} target="_blank" rel="noopener noreferrer">{t.fullInterview.cta(inr(p.price_inr))}</a>
            )}
          </div>
        );
      })}
      {featured.length > 0 && <h3 className="mi-pass-head">Or practise regularly</h3>}
      <div className="mi-cycle" role="group" aria-label="Billing">
        <button type="button" aria-pressed={cycle === "yearly"} className={cycle === "yearly" ? "on" : ""} onClick={() => setCycle("yearly")}>
          Yearly{maxSave ? ` · save up to ${maxSave}%` : ""}
        </button>
        <button type="button" aria-pressed={cycle === "monthly"} className={cycle === "monthly" ? "on" : ""} onClick={() => setCycle("monthly")}>Monthly</button>
      </div>
      <div className="mi-plans">
        {plans.map((p) => {
          const pay = Boolean(onBuy && offer?.payments_enabled && p.available);
          return (
            <div key={p.key} className={"mi-plan" + (p.tier === "pro" ? " best" : "")}>
              {p.tier === "pro" && <span className="mi-tag">Most popular</span>}
              <h3>{p.tier === "pro" ? "Pro" : "Unlimited"}</h3>
              <div className="mi-price">{inr(p.price_per_month_inr)}<small> / month</small></div>
              <div className="mi-bill">{p.billing === "yearly" ? `${inr(p.billed_inr)} billed yearly · save ${p.save_percent}%` : "Billed monthly · cancel anytime"}</div>
              <ul>
                <li>{p.interviews_per_month} full interviews a month</li>
                <li>All 8 SAP modules, level-up questions</li>
                <li>Full scorecard and course plan every time</li>
              </ul>
              {pay ? (
                <button type="button" className="mi-btn" disabled={busyKey === p.key} onClick={() => onBuy?.(p)}>
                  {busyKey === p.key ? "Opening…" : `Choose ${p.tier === "pro" ? "Pro" : "Unlimited"}`}
                </button>
              ) : (
                <a className="mi-btn" href={waPlan(p, email)} target="_blank" rel="noopener noreferrer">Choose {p.tier === "pro" ? "Pro" : "Unlimited"}</a>
              )}
            </div>
          );
        })}
      </div>
      <h3 className="mi-pass-head">Interview soon? Take a one-time pass</h3>
      <div className="mi-plans">
        {passes.map((p) => {
          const pay = Boolean(onBuy && offer?.passes_enabled && p.available);
          return (
            <div key={p.key} className="mi-plan">
              <h3>{p.name}</h3>
              <div className="mi-price">{inr(p.price_inr)}<small> one-time</small></div>
              <div className="mi-bill">No auto-renewal · valid {p.valid_for} from payment</div>
              <ul>
                <li>{p.interviews} full interviews</li>
                <li>All 8 SAP modules, full scorecard</li>
              </ul>
              {pay ? (
                <button type="button" className="mi-btn" disabled={busyKey === p.key} onClick={() => onBuy?.(p)}>
                  {busyKey === p.key ? "Opening…" : `Buy ${p.name}`}
                </button>
              ) : (
                <a className="mi-btn" href={waPass(p, email)} target="_blank" rel="noopener noreferrer">Buy {p.name}</a>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- page ---------- */
export default function MockInterview() {
  const [stage, setStage] = useState<Stage>("loading");
  const [email, setEmail] = useState<string>("");
  const [name, setName] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [module, setModule] = useState("SAP_MM");
  const [tier, setTier] = useState("0-2_years");
  const [err, setErr] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [progress, setProgress] = useState<{ pos: number; total: number }>({ pos: 0, total: 0 });
  const [phase, setPhase] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState("");
  const [card, setCard] = useState<Card | null>(null);
  const [buying, setBuying] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [voiceOk, setVoiceOk] = useState(false);
  const [speakOn, setSpeakOn] = useState(false);
  const sid = useRef<string | null>(null);
  const phaseRef = useRef<string | null>(null);
  const recog = useRef<Recog | null>(null);
  const chatEnd = useRef<HTMLDivElement | null>(null);

  const refreshPlan = useCallback(async () => {
    const p = (await (await api("/me/plan")).json()) as Plan;
    setPlan(p);
    return p;
  }, []);

  /* first load: login state, price list, resume an unfinished interview */
  useEffect(() => {
    fetch(apiBase() + "/plans").then((r) => (r.ok ? r.json() : null)).then((o) => o && setOffer(o)).catch(() => {});
    setVoiceOk(Boolean(makeRecog()));
    try { setSpeakOn(localStorage.getItem("ttm_voice") === "1"); } catch { /* ignore */ }
    (async () => {
      const { data } = await sb().auth.getSession();
      if (!data.session) return setStage("intro");
      setEmail(data.session.user.email || "");
      const meta = data.session.user.user_metadata as { full_name?: string; name?: string } | undefined;
      setName(meta?.full_name || meta?.name || "");
      try { await refreshPlan(); } catch (e) { setErr((e as Error).message); }
      if (await finishReturn()) return setStage("setup");
      const prev = stored();
      if (prev) resume(prev); else setStage("setup");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs]);

  const say = (text: string) => {
    if (!speakOn || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = "en-IN"; u.rate = 1;
    window.speechSynthesis.speak(u);
  };
  const hush = () => { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); };

  /* SSE over a POST fetch */
  async function stream(path: string, body?: object) {
    setBusy(true); setErr("");
    let aiOpen = false;
    try {
      const r = await api(path, { method: "POST", body: body ? JSON.stringify(body) : undefined });
      const reader = r.body!.getReader(); const dec = new TextDecoder(); let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i: number;
        while ((i = buf.indexOf("\n\n")) >= 0) {
          const block = buf.slice(0, i); buf = buf.slice(i + 2);
          let ev = "message", data = "";
          for (const line of block.split("\n")) {
            if (line.startsWith("event: ")) ev = line.slice(7);
            else if (line.startsWith("data: ")) data += line.slice(6);
          }
          const d = data ? JSON.parse(data) : {};
          if (ev === "token") {
            setMsgs((m) => {
              if (aiOpen && m.length && m[m.length - 1].kind === "ai") {
                const last = m[m.length - 1];
                return [...m.slice(0, -1), { ...last, text: last.text + d.text }];
              }
              aiOpen = true;
              return [...m, { kind: "ai", who: "Anshuman", text: d.text, typing: true }];
            });
          } else if (ev === "question") {
            aiOpen = false;
            setMsgs((m) => [...m.map((x) => ({ ...x, typing: false })), { kind: "q", who: `Question ${d.position} of ${d.total}`, text: d.text }]);
            setProgress({ pos: d.position, total: d.total });
            say(d.text);
          } else if (ev === "probe") {
            aiOpen = false;
            setMsgs((m) => [...m.map((x) => ({ ...x, typing: false })), { kind: "q", who: "Follow-up", text: d.text }]);
            say(d.text);
          } else if (ev === "state") {
            phaseRef.current = d.phase; setPhase(d.phase);
            if (d.position) setProgress({ pos: d.position, total: d.total });
          } else if (ev === "error") {
            setErr(d.message);
          }
        }
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setMsgs((m) => m.map((x) => ({ ...x, typing: false })));
      setBusy(false);
      if (phaseRef.current === "interview_over") finish();
    }
  }

  async function start() {
    setErr(""); setBusy(true);
    try {
      const r = await api("/sessions", { method: "POST", body: JSON.stringify({ module, experience_tier: tier, candidate_name: name.trim() || null }) });
      const j = await r.json();
      sid.current = j.session_id; store(j.session_id);
      setMsgs([]); setProgress({ pos: 0, total: j.num_questions }); setCard(null); setStage("interview");
      await stream(`/sessions/${j.session_id}/start`);
    } catch (e) {
      const ae = e as ApiError;
      setErr(ae.message);
      if (ae.detail?.upgrade) setOffer(ae.detail.upgrade as Offer);
      setBusy(false);
    }
  }

  async function send(text: string) {
    text = text.trim();
    if (!text || busy || !sid.current) return;
    stopMic(); hush();
    setMsgs((m) => [...m, { kind: "me", who: "You", text }]);
    setAnswer("");
    await stream(`/sessions/${sid.current}/answer`, { answer: text });
  }

  async function finish() {
    if (!sid.current) return;
    stopMic(); hush(); setStage("waiting");
    try {
      const c = (await (await api(`/sessions/${sid.current}/finish`, { method: "POST" })).json()) as Card;
      store(null); setCard(c); setStage("report"); window.scrollTo(0, 0);
      refreshPlan().catch(() => {});
    } catch (e) {
      setErr((e as Error).message); setStage("interview");
    }
  }

  async function resume(id: string) {
    try {
      const st = await (await api(`/sessions/${id}`)).json();
      sid.current = id;
      if (st.status === "completed") {
        const c = (await (await api(`/sessions/${id}/scorecard`)).json()) as Card;
        store(null); setCard(c); return setStage("report");
      }
      setStage("interview"); setMsgs([]); setProgress({ pos: st.position, total: st.total });
      phaseRef.current = st.phase; setPhase(st.phase);
      if (st.phase === "awaiting_start" || st.phase === "awaiting_next") return stream(`/sessions/${id}/start`);
      if (st.phase === "interview_over") return finish();
      const m: Msg[] = [];
      if (st.current_question) m.push({ kind: "q", who: `Question ${st.position} of ${st.total}`, text: st.current_question });
      if (st.current_probe) m.push({ kind: "q", who: "Follow-up", text: st.current_probe });
      setMsgs(m);
    } catch {
      store(null); setStage("setup");
    }
  }

  /* mic */
  function startMic() {
    const r = makeRecog(); if (!r) return;
    hush();
    const base = answer ? answer.replace(/\s*$/, " ") : "";
    let finalText = "";
    r.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText += res[0].transcript + " "; else interim += res[0].transcript;
      }
      setAnswer((base + finalText + interim).slice(0, 4000));
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    recog.current = r; r.start(); setListening(true);
  }
  function stopMic() { recog.current?.stop(); recog.current = null; setListening(false); }

  async function buy(p: Buyable) {
    setBuying(p.key); setErr("");
    const pass = isPass(p);
    try {
      const phone = askPhone();
      if (!phone) { setErr("Please enter a valid mobile number to pay."); return; }
      const body = { phone, return_origin: window.location.origin, ...(pass ? { pass: p.key } : { plan: p.key }) };
      const started = await (await api(pass ? "/billing/pass" : "/billing/subscribe", { method: "POST", body: JSON.stringify(body) })).json();
      const ck = started.checkout as Checkout;
      const cashfree = await loadCashfree(ck.mode);
      if (ck.kind === "subscription") {
        // Mandate set-up (UPI AutoPay / card) runs on Cashfree's page; it comes back to ?sub=<id>.
        await cashfree.subscriptionsCheckout({ subsSessionId: ck.subscription_session_id, redirectTarget: "_self" });
        return;
      }
      const res = await cashfree.checkout({ paymentSessionId: ck.payment_session_id, redirectTarget: "_modal" });
      if (res?.redirect) return; // comes back to ?pass_order=<id>
      const after = (await (await api("/billing/pass/verify", { method: "POST", body: JSON.stringify({ order_id: ck.order_id }) })).json()) as Plan & { pending?: boolean };
      if (after.pending) {
        if (res?.paymentDetails || !res?.error) setErr("Payment didn't go through. No money was taken — please try again.");
        return;
      }
      setPlan(after); setCard(null); setStage("setup");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBuying(null);
    }
  }

  /** Back from Cashfree's page: confirm the subscription / pass with the server, then tidy the URL. */
  async function finishReturn(): Promise<boolean> {
    const q = new URLSearchParams(window.location.search);
    const sub = q.get("sub"), order = q.get("pass_order");
    if (!sub && !order) return false;
    window.history.replaceState(null, "", window.location.pathname);
    try {
      const after = (await (await api(sub ? "/billing/verify" : "/billing/pass/verify", {
        method: "POST", body: JSON.stringify(sub ? { subscription_id: sub } : { order_id: order }),
      })).json()) as Plan & { pending?: boolean };
      setPlan(after);
      if (after.pending) setErr(sub ? "Your plan isn't active yet. If you approved the payment, it will switch on within a few minutes — refresh to check." : "Payment didn't go through. No money was taken — please try again.");
    } catch (e) { setErr((e as Error).message); }
    return true;
  }

  const answering = phase === "awaiting_answer" || phase === "awaiting_probe_answer";
  const upgrade = plan?.upgrade ?? offer;

  return (
    <div className="mi">
      <header className="mi-top">
        <a className="mi-brand" href="/" aria-label={brand.homeLabel}>
          <img src={brand.logo} alt="" width={26} height={26} />
          <span>{brand.pre}<b>{brand.bold}</b>{brand.post}</span>
        </a>
        <span className="mi-pill">{plan ? `${plan.plan_name} plan` : "AI Mock Interview"}</span>
      </header>

      <main className="mi-main">
        {stage === "loading" && <p className="mi-muted">Loading…</p>}

        {stage === "intro" && (
          <>
            <section className="mi-card">
              <h1>{t.title}</h1>
              <p className="mi-lead">{t.lead}</p>
              <ul className="mi-points">{t.points.map((p) => <li key={p}>{p}</li>)}</ul>
              <p className="mi-muted">{t.freeNote}</p>
              <div className="mi-row">
                <a className="mi-btn" href="/login?next=/mock-interview">Take your free interview</a>
                <a className="mi-btn ghost" href="/login?mode=signup&next=/mock-interview">Create a free account</a>
              </div>
            </section>
            <section className="mi-card">
              <h2>Plans</h2>
              <Plans offer={offer} />
            </section>
          </>
        )}

        {stage === "setup" && plan && (
          <section className="mi-card">
            <h1>{t.title}</h1>
            <p className="mi-lead">{t.lead}</p>
            <label htmlFor="mi-name">Your name (shown on the scorecard)</label>
            <input id="mi-name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            <label htmlFor="mi-module">Module</label>
            <select id="mi-module" value={module} onChange={(e) => setModule(e.target.value)}>
              {t.modules.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <span className="mi-label">Experience</span>
            <div className="mi-seg" role="radiogroup" aria-label="Experience">
              {t.tiers.map(([v, l]) => (
                <label key={v}><input type="radio" name="tier" value={v} checked={tier === v} onChange={() => setTier(v)} /><span>{l}</span></label>
              ))}
            </div>
            <p className="mi-muted mi-planline">
              {plan.plan === "free"
                ? plan.interviews_left > 0
                  ? t.freeLine(plan.free_questions)
                  : t.freeUsed
                : plan.pass?.key === "pro_interview"
                  ? t.fullInterview.line
                : plan.pass
                  ? `${plan.plan_name}: full ${plan.full_interview_questions}-question interviews · ${plan.interviews_left} of ${plan.interviews_per_month} left` +
                    (plan.pass.valid_until ? ` · valid till ${new Date(plan.pass.valid_until).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}.` : ".")
                  : `${plan.plan_name} plan: full ${plan.full_interview_questions}-question interviews · ${plan.interviews_left} of ${plan.interviews_per_month} left this month.`}
            </p>
            {!(plan.plan === "free" && plan.interviews_left <= 0) && (
              <button type="button" className="mi-btn" disabled={busy} onClick={start}>
                {busy ? "Starting…" : plan.plan === "free" ? "Start free interview" : plan.pass?.key === "pro_interview" ? "Start Full Mock Interview" : "Start interview"}
              </button>
            )}
            {err && <p className="mi-err" role="alert">{err}</p>}
            {upgrade && (plan.plan === "free" || err) && (
              <div className="mi-upsell">
                <h2>{upgrade.headline}</h2>
                <Plans offer={upgrade} email={email} onBuy={buy} busyKey={buying} />
              </div>
            )}
          </section>
        )}

        {stage === "interview" && (
          <section>
            <div className="mi-card mi-progress">
              <div className="mi-row between">
                <span className="mi-muted">{progress.pos ? `Question ${progress.pos} of ${progress.total}` : "Starting…"}</span>
                <span className="mi-row">
                  {"speechSynthesis" in globalThis && (
                    <button type="button" className="mi-btn ghost sm" aria-pressed={speakOn}
                      onClick={() => { const v = !speakOn; setSpeakOn(v); if (!v) hush(); try { localStorage.setItem("ttm_voice", v ? "1" : "0"); } catch { /* ignore */ } }}>
                      {speakOn ? "🔊 Voice on" : "🔇 Voice off"}
                    </button>
                  )}
                  <button type="button" className="mi-btn ghost sm" disabled={busy}
                    onClick={() => { if (confirm("End the interview now and get your scorecard?")) finish(); }}>End &amp; get scorecard</button>
                </span>
              </div>
              <div className="mi-bar"><i style={{ width: progress.total ? `${Math.round((progress.pos / progress.total) * 100)}%` : "0" }} /></div>
            </div>
            <div className="mi-chat" aria-live="polite">
              {msgs.map((m, i) => (
                <div key={i} className={`mi-msg ${m.kind}`}>
                  <span className="who">{m.who}</span>
                  <span className={m.typing ? "typing" : undefined}>{m.text}</span>
                </div>
              ))}
              <div ref={chatEnd} />
            </div>
            <div className="mi-compose">
              <textarea maxLength={4000} value={answer} disabled={!answering || busy}
                placeholder={answering ? "Type or speak your answer… (Ctrl+Enter to send)" : "Anshuman is speaking…"}
                onChange={(e) => setAnswer(e.target.value)} onPaste={(e) => e.preventDefault()}
                onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(answer); } }} aria-label="Your answer" />
              <div className="mi-row between">
                <span className="mi-muted">{answer.length} / 4000</span>
                <span className="mi-row">
                  {voiceOk && (
                    <button type="button" className={"mi-btn ghost" + (listening ? " rec" : "")} disabled={!answering || busy}
                      onClick={() => (listening ? stopMic() : startMic())} aria-pressed={listening}>{listening ? "⏹ Stop" : "🎤 Speak"}</button>
                  )}
                  <button type="button" className="mi-btn ghost" disabled={!answering || busy} onClick={() => send("I don't know")}>I don&apos;t know</button>
                  <button type="button" className="mi-btn" disabled={!answering || busy || !answer.trim()} onClick={() => send(answer)}>Submit</button>
                </span>
              </div>
              {err && <p className="mi-err" role="alert">{err}</p>}
            </div>
          </section>
        )}

        {stage === "waiting" && (
          <section className="mi-card">
            <h2>Preparing your Readiness Scorecard…</h2>
            <p className="mi-muted">Anshuman&apos;s panel is reviewing every answer. This can take up to a minute.</p>
            <div className="mi-bar"><i className="pulse" style={{ width: "60%" }} /></div>
          </section>
        )}

        {stage === "report" && card && <Report card={card} email={email} onBuy={buy} buying={buying} onAgain={() => { setCard(null); setStage("setup"); }} err={err} />}
      </main>
      <footer className="mi-foot">{t.disclaimer} · <a href={contact.whatsappUrl} target="_blank" rel="noopener noreferrer">{contact.whatsappLabel}</a></footer>
    </div>
  );
}

function Report({ card: c, email, onBuy, buying, onAgain, err }:
  { card: Card; email: string; onBuy: (p: Buyable) => void; buying: string | null; onAgain: () => void; err: string }) {
  const color = c.overall_score >= 7 ? "var(--mi-good)" : c.overall_score >= 5 ? "var(--mi-warn)" : "var(--mi-bad)";
  const pct = (s: number, m: number) => Math.max(0, Math.min(100, Math.round((s / m) * 100)));
  return (
    <>
      <section className="mi-card">
        <div className="mi-muted">{c.title}{c.candidate_name ? ` · ${c.candidate_name}` : ""}</div>
        <div className="mi-score">
          <div className="mi-ring" style={{ background: `conic-gradient(${color} ${c.overall_score * 10}%, var(--mi-line) 0)` }}>
            <span>{c.overall_score.toFixed(1)}</span>
          </div>
          <div>
            <h1>{c.band}</h1>
            <p className="mi-muted">{c.message}</p>
            <div className="mi-muted">{c.module_name} · {c.questions_answered}/{c.questions_planned} answered
              {c.escalations ? ` · levelled up ${c.escalations}× (reached ${c.highest_tier_reached.replace("_", " ")})` : ""}</div>
          </div>
        </div>
      </section>

      <section className="mi-card">
        <h2>3-Pillar breakdown</h2>
        {Object.values(c.pillars).map((p) => (
          <div key={p.label} className="mi-pillar">
            <div className="mi-row between"><span>{p.label}</span><b>{p.score.toFixed(1)} / {p.max}</b></div>
            <div className="mi-bar"><i style={{ width: `${pct(p.score, p.max)}%` }} /></div>
          </div>
        ))}
      </section>

      {c.full_interview && c.report_whatsapp_url && (
        <section className="mi-card mi-cta">
          <h2>{t.fullInterview.reportTitle}</h2>
          <p className="mi-muted">{t.fullInterview.reportNote}</p>
          <a className="mi-btn wa" href={c.report_whatsapp_url} target="_blank" rel="noopener noreferrer">{t.fullInterview.reportCta}</a>
        </section>
      )}

      {c.upgrade && (
        <section className="mi-card mi-upsell-card">
          {c.access === "free" && <p className="mi-muted">{t.fullInterview.afterFree}</p>}
          <h2>{c.upgrade.headline}</h2>
          <Plans offer={c.upgrade} email={email} onBuy={onBuy} busyKey={buying} />
          {err && <p className="mi-err" role="alert">{err}</p>}
        </section>
      )}

      {c.cta && (
        <section className="mi-card mi-cta">
          <h2>{c.cta.headline}</h2>
          <p className="mi-muted">{c.cta.message}</p>
          <a className="mi-btn wa" href={c.cta.whatsapp_url} target="_blank" rel="noopener noreferrer">WhatsApp {c.cta.whatsapp_number}</a>
        </section>
      )}

      {c.recommendations.length > 0 && (
        <section className="mi-card">
          <h2>Recommended for you</h2>
          {c.recommendations.map((r) => (
            <div key={r.course.url} className="mi-course">
              <div className="mi-muted">{r.reason}</div>
              <a href={r.course.url} target="_blank" rel="noopener noreferrer">{r.course.title}</a>
            </div>
          ))}
        </section>
      )}

      {(c.artifacts_you_know.length > 0 || c.artifacts_to_revise.length > 0) && (
        <section className="mi-card">
          <h2>SAP artifacts</h2>
          {c.artifacts_you_know.length > 0 && <><h3>You used correctly</h3><div className="mi-chips">{c.artifacts_you_know.map((x) => <span key={x}>{x}</span>)}</div></>}
          {c.artifacts_to_revise.length > 0 && <><h3>Revise these</h3><div className="mi-chips">{c.artifacts_to_revise.map((x) => <span key={x}>{x}</span>)}</div></>}
        </section>
      )}

      <section className="mi-card">
        <h2>Question by question</h2>
        {c.questions.map((q) => (
          <details key={q.number}>
            <summary>Q{q.number}{q.level_up ? " ⬆ level up" : ""} · {q.total_score == null ? "not graded" : `${q.total_score.toFixed(1)} / 10`}</summary>
            <p>{q.question}</p>
            {q.probe && <p className="mi-muted">Follow-up: {q.probe}</p>}
            {q.total_score != null && <p className="mi-muted">Technical {q.part_1_score} / 4 · Artifacts {q.part_2_score} / 3.5 · Example {q.part_3_score} / 2.5</p>}
            {q.coaching_tip && <p>Tip: {q.coaching_tip}</p>}
            {!!q.artifacts_missed?.length && <div className="mi-chips">{q.artifacts_missed.map((x) => <span key={x}>{x}</span>)}</div>}
          </details>
        ))}
      </section>
      <p className="mi-center"><button type="button" className="mi-btn" onClick={onAgain}>New interview</button></p>
    </>
  );
}
