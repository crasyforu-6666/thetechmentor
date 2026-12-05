"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { adminV2 as t, brand, trackingConfig } from "@/content/site";

/* ---------- backend ---------- */
const API = trackingConfig.LEAD_WEBHOOK_URL;
const TOKEN_KEY = "ttm_admin_session";

type Resp = { ok: boolean; error?: string; [k: string]: unknown };
async function call(action: string, body: Record<string, unknown> = {}): Promise<Resp> {
  const r = await fetch(API, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action, ...body }) });
  return r.json();
}

type GA = {
  totals: { users: number; newUsers: number; sessions: number; views: number; engagement: number; avgSession: number };
  prev: { users: number; sessions: number; views: number };
  daily: { date: string; users: number; sessions: number; views: number }[];
  sources: { name: string; sessions: number; users: number }[];
  pages: { path: string; views: number; users: number }[];
  events: Record<string, { count: number; users: number; prev: number }>;
  devices: { name: string; users: number }[];
  cities: { name: string; users: number }[];
};
type Leads = { total: number; inRange: number; sales: number; revenue: number; recent: { at: string; name: string; email: string; phone: string; status: string; program: string; source: string }[] };
type Data = { days: number; generatedAt: string; ga?: GA; gaError?: string; leads?: Leads; leadsError?: string };

const nf = (n: number) => Math.round(n || 0).toLocaleString("en-IN");
const inr = (n: number) => "₹" + Math.round(n || 0).toLocaleString("en-IN");
const pct = (cur: number, prev: number) => (prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null);
const dayLabel = (d: string) => new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

function saveToken(tok: string, hours: number) {
  try { localStorage.setItem(TOKEN_KEY, JSON.stringify({ tok, exp: Date.now() + hours * 3600e3 })); } catch {}
}
function readToken(): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(TOKEN_KEY) || "null");
    return v && v.exp > Date.now() ? v.tok : null;
  } catch { return null; }
}
function clearToken() { try { localStorage.removeItem(TOKEN_KEY); } catch {} }

/* ---------- small charts ---------- */
function Change({ v }: { v: number | null }) {
  if (v === null) return null;
  return <span className={`adm-change ${v >= 0 ? "up" : "down"}`}>{v >= 0 ? "↑" : "↓"}{Math.abs(v)}%</span>;
}

function LineChart({ rows }: { rows: { date: string; users: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  if (!rows.length) return <p className="adm-empty">{t.noData}</p>;
  const w = 720, h = 220, padL = 36, padB = 26, padT = 12;
  const max = Math.max(1, ...rows.map((r) => r.users));
  const nice = Math.ceil(max / 4) * 4 || 4;
  const x = (i: number) => padL + (i / Math.max(1, rows.length - 1)) * (w - padL - 8);
  const y = (v: number) => padT + (1 - v / nice) * (h - padT - padB);
  const path = rows.map((r, i) => `${i ? "L" : "M"}${x(i)},${y(r.users)}`).join(" ");
  const step = Math.max(1, Math.ceil(rows.length / 6));
  return (
    <div className="adm-chart">
      <svg ref={ref} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.sections.daily}
        onPointerMove={(e) => { const r = ref.current!.getBoundingClientRect(); const px = ((e.clientX - r.left) / r.width) * w; setHover(Math.max(0, Math.min(rows.length - 1, Math.round(((px - padL) / (w - padL - 8)) * (rows.length - 1))))); }}
        onPointerLeave={() => setHover(null)}>
        {[0, 1, 2, 3, 4].map((g) => (
          <g key={g}><line x1={padL} x2={w - 8} y1={y((nice / 4) * g)} y2={y((nice / 4) * g)} className="adm-grid" />
            <text x={padL - 6} y={y((nice / 4) * g) + 4} className="adm-axis" textAnchor="end">{nf((nice / 4) * g)}</text></g>
        ))}
        {rows.map((r, i) => (i % step === 0 && i <= rows.length - 3) || i === rows.length - 1 ? <text key={r.date} x={x(i)} y={h - 6} className="adm-axis" textAnchor={i === rows.length - 1 ? "end" : i === 0 ? "start" : "middle"}>{dayLabel(r.date)}</text> : null)}
        <path d={`${path} L${x(rows.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} className="adm-area" />
        <path d={path} className="adm-line" />
        {hover !== null && <g><line x1={x(hover)} x2={x(hover)} y1={padT} y2={y(0)} className="adm-cross" /><circle cx={x(hover)} cy={y(rows[hover].users)} r="5" className="adm-dot" /></g>}
      </svg>
      {hover !== null && <div className="adm-tip" style={{ left: `${(x(hover) / w) * 100}%` }}><strong>{nf(rows[hover].users)}</strong> {t.cards.users.toLowerCase()}<span>{dayLabel(rows[hover].date)}</span></div>}
    </div>
  );
}

function Bars({ rows }: { rows: { name: string; value: number }[] }) {
  if (!rows.length) return <p className="adm-empty">{t.noData}</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="adm-bars">
      {rows.map((r) => (
        <li key={r.name} title={`${r.name}: ${nf(r.value)}`}>
          <span className="adm-bar-name">{r.name}</span>
          <span className="adm-bar-track"><span className="adm-bar-fill" style={{ width: `${(r.value / max) * 100}%` }} /></span>
          <span className="adm-bar-val">{nf(r.value)}</span>
        </li>
      ))}
    </ul>
  );
}

/* ---------- auth screens ---------- */
function AuthCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="adm adm-login-wrap">
      <div className="adm-login">
        <img src={brand.logo} alt="" width={44} height={44} />
        {children}
      </div>
    </div>
  );
}

function CodeFlow({ mode, email, onDone, onBack }: { mode: "set" | "reset"; email: string; onDone: (tok: string, hours: number) => void; onBack?: () => void }) {
  const [sent, setSent] = useState("");
  const [code, setCode] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true); setErr("");
    try { const r = await call("send_code", { purpose: mode }); if (r.ok) setSent(String(r.sentTo || email)); else setErr(r.error || "Error"); }
    catch { setErr(t.networkError); } finally { setBusy(false); }
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw !== pw2) { setErr(t.mismatch); return; }
    setBusy(true); setErr("");
    try { const r = await call("set_password", { code, password: pw }); if (r.ok) onDone(String(r.token), Number(r.expiresInHours) || 12); else setErr(r.error || "Error"); }
    catch { setErr(t.networkError); } finally { setBusy(false); }
  };
  return (
    <AuthCard>
      <h1>{mode === "set" ? t.setupTitle : t.resetTitle}</h1>
      <p>{t.setupText(email)}</p>
      {!sent ? (
        <button type="button" onClick={send} disabled={busy}>{busy ? "…" : t.sendCode}</button>
      ) : (
        <form onSubmit={save} className="adm-form">
          <p className="adm-ok">{t.codeSent(sent)}</p>
          <label htmlFor="adm-code">{t.codeLabel}</label>
          <input id="adm-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
          <label htmlFor="adm-new">{t.newPassword}</label>
          <input id="adm-new" type="password" autoComplete="new-password" minLength={8} required value={pw} onChange={(e) => setPw(e.target.value)} />
          <label htmlFor="adm-new2">{t.confirmPassword}</label>
          <input id="adm-new2" type="password" autoComplete="new-password" minLength={8} required value={pw2} onChange={(e) => setPw2(e.target.value)} />
          <button type="submit" disabled={busy}>{busy ? "…" : t.savePassword}</button>
          <button type="button" className="adm-link" onClick={send} disabled={busy}>{t.sendCode}</button>
        </form>
      )}
      {err && <p className="adm-err" role="alert">{err}</p>}
      {onBack && <button type="button" className="adm-link" onClick={onBack}>{t.back}</button>}
    </AuthCard>
  );
}

/* ---------- page ---------- */
export default function Dashboard() {
  const [stage, setStage] = useState<"boot" | "nobackend" | "setup" | "login" | "reset" | "in">("boot");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [days, setDays] = useState(28);
  const [data, setData] = useState<Data | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!API) { setStage("nobackend"); return; }
    const saved = readToken();
    if (saved) { setToken(saved); setStage("in"); return; }
    call("auth_status").then((r) => { setEmail(String(r.email || "")); setStage(r.hasPassword ? "login" : "setup"); }).catch(() => { setErr(t.networkError); setStage("login"); });
  }, []);

  const load = useCallback(async (tok: string, d: number) => {
    setBusy(true); setErr("");
    try {
      const r = (await call("data", { token: tok, days: d })) as Resp & Data & { auth?: boolean };
      if (!r.ok) { if (r.auth === false) { clearToken(); setToken(null); setStage("login"); } setErr(r.error || "Error"); return; }
      setData(r);
    } catch { setErr(t.networkError); } finally { setBusy(false); }
  }, []);

  useEffect(() => { if (stage === "in" && token) load(token, days); }, [stage, token, days, load]);
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);
  useEffect(() => { if (stage !== "in" || !token) return; const i = setInterval(() => load(token, days), 5 * 60e3); return () => clearInterval(i); }, [stage, token, days, load]);

  const onAuthed = (tok: string, hours: number) => { saveToken(tok, hours); setToken(tok); setStage("in"); };

  const ga = data?.ga;
  const ev = ga?.events || {};
  const blogRows = useMemo(() => (ga?.pages || []).filter((p) => p.path.startsWith("/blog/") && p.path !== "/blog/index.html")
    .map((p) => ({ name: p.path.replace("/blog/", "").replace(".html", "").replace(/-/g, " "), value: p.views })).slice(0, 10), [ga]);

  if (stage === "boot") return <AuthCard><p>…</p></AuthCard>;
  if (stage === "nobackend") return <AuthCard><h1>{t.notConnectedTitle}</h1><p>{t.notConnectedText}</p></AuthCard>;
  if (stage === "setup") return <CodeFlow mode="set" email={email} onDone={onAuthed} />;
  if (stage === "reset") return <CodeFlow mode="reset" email={email} onDone={onAuthed} onBack={() => setStage("login")} />;
  if (stage === "login") {
    const submit = async (e: React.FormEvent) => {
      e.preventDefault(); setBusy(true); setErr("");
      try {
        const r = await call("login", { password: pw });
        if (r.ok) onAuthed(String(r.token), Number(r.expiresInHours) || 12);
        else if (r.needsSetup) setStage("setup");
        else setErr(r.error || "Error");
      } catch { setErr(t.networkError); } finally { setBusy(false); }
    };
    return (
      <AuthCard>
        <h1>{t.loginTitle}</h1>
        <p>{t.loginText}</p>
        <form onSubmit={submit} className="adm-form">
          <label htmlFor="adm-pw">{t.passwordLabel}</label>
          <input id="adm-pw" type="password" autoComplete="current-password" required value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
          <button type="submit" disabled={busy || !pw}>{busy ? "…" : t.loginButton}</button>
        </form>
        {err && <p className="adm-err" role="alert">{err}</p>}
        <button type="button" className="adm-link" onClick={() => { setErr(""); setStage("reset"); }}>{t.forgot}</button>
      </AuthCard>
    );
  }

  const ago = data ? Math.max(0, Math.round((now - new Date(data.generatedAt).getTime()) / 1000)) : 0;
  const cards = ga ? [
    { k: "users", v: nf(ga.totals.users), c: pct(ga.totals.users, ga.prev.users), sub: t.newUsers(nf(ga.totals.newUsers)) },
    { k: "sessions", v: nf(ga.totals.sessions), c: pct(ga.totals.sessions, ga.prev.sessions), sub: t.engagement(ga.totals.engagement, ga.totals.avgSession) },
    { k: "views", v: nf(ga.totals.views), c: pct(ga.totals.views, ga.prev.views), sub: "" },
    { k: "leads", v: nf(ev.lead?.count || 0), c: pct(ev.lead?.count || 0, ev.lead?.prev || 0), sub: data?.leads ? `${nf(data.leads.inRange)} saved in sheet` : "" },
    { k: "whatsapp", v: nf(ev.whatsapp_batch_click?.count || 0), c: pct(ev.whatsapp_batch_click?.count || 0, ev.whatsapp_batch_click?.prev || 0), sub: "" },
    { k: "downloads", v: nf(ev.free_document_open?.count || 0), c: pct(ev.free_document_open?.count || 0, ev.free_document_open?.prev || 0), sub: "" },
  ] : [];

  return (
    <div className="adm adm-v2">
      <main className="adm-main">
        <header className="adm-top">
          <a className="adm-brand" href="/" aria-label={brand.homeLabel}>
            <img src={brand.logo} alt="" width={28} height={28} />
            <span>{brand.pre}<b>{brand.bold}</b>{brand.post}</span>
          </a>
          <div className="adm-actions">
            <label className="adm-range"><span>{t.range}</span>
              <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
                {t.rangeOptions.map((d) => <option key={d} value={d}>{t.rangeLabel(d)}</option>)}
              </select>
            </label>
            <button className="adm-refresh" onClick={() => token && load(token, days)} disabled={busy}>{busy ? "…" : `↻ ${t.refresh}`}</button>
            <button className="adm-refresh" onClick={() => { if (token) call("logout", { token }).catch(() => {}); clearToken(); setToken(null); setData(null); setPw(""); setStage("login"); }}>{t.logout}</button>
          </div>
        </header>

        {err && <div className="adm-box adm-warn">{err}</div>}
        {data?.gaError && <div className="adm-box adm-warn">{t.gaError} {data.gaError}</div>}

        <h2 className="adm-h">{t.rangeLabel(days)} <small className="adm-note">{data ? t.updated(ago) : ""} · {t.vsPrev}</small></h2>
        {!data && busy && <p className="adm-empty">…</p>}
        {ga && (
          <>
            <div className="adm-cards adm-cards-6">
              {cards.map((c) => (
                <div className="adm-card" key={c.k}>
                  <div className="adm-card-top"><span>{t.cards[c.k as keyof typeof t.cards]}</span></div>
                  <div className="adm-card-val">{c.v}<Change v={c.c} /></div>
                  {c.sub && <small className="adm-note">{c.sub}</small>}
                </div>
              ))}
            </div>

            <section className="adm-panel"><h3>{t.sections.daily}</h3><LineChart rows={ga.daily} /></section>

            <div className="adm-grid2">
              <section className="adm-panel"><h3>{t.sections.sources}</h3><Bars rows={ga.sources.map((s) => ({ name: s.name, value: s.sessions }))} /></section>
              <section className="adm-panel"><h3>{t.sections.actions}</h3>
                <Bars rows={Object.keys(t.eventLabels).filter((k) => ev[k]?.count).map((k) => ({ name: t.eventLabels[k], value: ev[k].count }))} />
              </section>
            </div>

            <div className="adm-grid2">
              <section className="adm-panel"><h3>{t.sections.blogs}</h3><Bars rows={blogRows} /></section>
              <section className="adm-panel"><h3>{t.sections.pages}</h3>
                <div className="scroll"><table className="adm-table"><thead><tr><th>Page</th><th>Views</th><th>Visitors</th></tr></thead>
                  <tbody>{ga.pages.slice(0, 15).map((p) => <tr key={p.path}><td title={p.path}>{p.path}</td><td>{nf(p.views)}</td><td>{nf(p.users)}</td></tr>)}</tbody></table></div>
              </section>
            </div>

            <div className="adm-grid2">
              <section className="adm-panel"><h3>{t.sections.devices}</h3><Bars rows={ga.devices.map((d) => ({ name: d.name, value: d.users }))} /></section>
              <section className="adm-panel"><h3>{t.sections.cities}</h3><Bars rows={ga.cities.filter((c) => c.name !== "(not set)").map((c) => ({ name: c.name, value: c.users }))} /></section>
            </div>
          </>
        )}

        <section className="adm-panel">
          <div className="adm-panel-head"><h3>{t.sections.leads}</h3><a href={t.sheetLink} target="_blank" rel="noopener noreferrer">{t.openSheet}</a></div>
          {data?.leadsError && <p className="adm-err">{t.leadsError} {data.leadsError}</p>}
          {data?.leads && data.leads.sales > 0 && <p className="adm-note">{t.salesLine(data.leads.sales, inr(data.leads.revenue))}</p>}
          {data?.leads && (data.leads.recent.length ? (
            <div className="scroll"><table className="adm-table adm-leads"><thead><tr>{t.leadCols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>{data.leads.recent.map((l, i) => (
                <tr key={i}>
                  <td>{new Date(l.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
                  <td>{l.name}</td><td>{l.email}</td>
                  <td>{l.phone ? <a href={`https://wa.me/${String(l.phone).replace(/\D/g, "").replace(/^(\d{10})$/, "91$1")}`} target="_blank" rel="noopener noreferrer">{l.phone}</a> : ""}</td>
                  <td>{String(l.program || "").replace(/^Digital: /, "")}</td><td>{l.source}</td>
                </tr>))}</tbody></table></div>
          ) : <p className="adm-empty">{t.noLeads}</p>)}
        </section>
      </main>
    </div>
  );
}
