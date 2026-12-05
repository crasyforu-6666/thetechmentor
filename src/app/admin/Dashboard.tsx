"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { accounts as t, adminV2 } from "@/content/site";
import { isAdminRole, myProfile, sb, type Profile, type Role } from "@/lib/supabase";
import { TopBar } from "../dashboard/Learner";

type Stats = {
  days: number; generatedAt: string;
  totals: Record<string, number>; prev: Record<string, number>;
  daily: { date: string; users: number; views: number }[];
  sources: { name: string; value: number }[];
  pages: { path: string; views: number; users: number }[];
  events: Record<string, { count: number; users: number }>;
  devices: { name: string; value: number }[];
  locations: { name: string; value: number }[];
  recentLeads: { at: string; type: string; name: string; email: string; phone: string; interest: string; source: string; page: string }[];
};
type UserRow = { id: string; email: string; full_name: string | null; phone: string | null; role: Role; created_at: string; last_sign_in_at: string | null };

const nf = (n: number) => Math.round(n || 0).toLocaleString("en-IN");
const pct = (cur: number, prev: number) => (prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null);
const dayLabel = (d: string) => new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const when = (s: string | null) => (s ? new Date(s).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
const wa = (p: string) => `https://wa.me/${String(p).replace(/\D/g, "").replace(/^(\d{10})$/, "91$1")}`;

function csv(rows: Record<string, unknown>[], name: string) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const body = [keys.join(","), ...rows.map((r) => keys.map((k) => esc(r[k])).join(","))].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([body], { type: "text/csv" }));
  a.download = name; a.click();
}

/* ---------- small charts ---------- */
function Change({ v }: { v: number | null }) {
  if (v === null) return null;
  return <span className={`adm-change ${v >= 0 ? "up" : "down"}`}>{v >= 0 ? "↑" : "↓"}{Math.abs(v)}%</span>;
}

function LineChart({ rows }: { rows: { date: string; users: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  if (!rows.length) return <p className="adm-empty">{"No data for this period yet."}</p>;
  const w = 720, h = 220, padL = 36, padB = 26, padT = 12;
  const max = Math.max(1, ...rows.map((r) => r.users));
  const nice = Math.ceil(max / 4) * 4 || 4;
  const x = (i: number) => padL + (i / Math.max(1, rows.length - 1)) * (w - padL - 8);
  const y = (v: number) => padT + (1 - v / nice) * (h - padT - padB);
  const path = rows.map((r, i) => `${i ? "L" : "M"}${x(i)},${y(r.users)}`).join(" ");
  const step = Math.max(1, Math.ceil(rows.length / 6));
  return (
    <div className="adm-chart">
      <svg ref={ref} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={"Visitors per day"}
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
      {hover !== null && <div className="adm-tip" style={{ left: `${(x(hover) / w) * 100}%` }}><strong>{nf(rows[hover].users)}</strong> {"visitors"}<span>{dayLabel(rows[hover].date)}</span></div>}
    </div>
  );
}

function Bars({ rows }: { rows: { name: string; value: number }[] }) {
  if (!rows.length) return <p className="adm-empty">{"No data for this period yet."}</p>;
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


function Performance({ s }: { s: Stats }) {
  const keys = ["visitors", "visits", "views", "leads", "whatsapp", "downloads", "signups"];
  const blogRows = s.pages.filter((p) => p.path.startsWith("/blog/") && p.path !== "/blog/index.html" && p.path !== "/blog/")
    .map((p) => ({ name: p.path.replace("/blog/", "").replace(".html", "").replace(/-/g, " "), value: p.views })).slice(0, 10);
  return (
    <>
      <p className="adm-note">{t.firstParty}</p>
      <div className="adm-cards adm-cards-7" style={{ marginTop: "1rem" }}>
        {keys.map((k) => (
          <div className="adm-card" key={k}>
            <div className="adm-card-top"><span>{t.cards[k]}</span></div>
            <div className="adm-card-val">{nf(s.totals[k])}<Change v={pct(s.totals[k], s.prev[k])} /></div>
          </div>
        ))}
      </div>
      <section className="adm-panel"><h3>{adminV2.sections.daily}</h3><LineChart rows={s.daily} /></section>
      <div className="adm-grid2">
        <section className="adm-panel"><h3>{adminV2.sections.sources}</h3><Bars rows={s.sources} /></section>
        <section className="adm-panel"><h3>{adminV2.sections.actions}</h3>
          <Bars rows={Object.entries(s.events).map(([k, v]) => ({ name: adminV2.eventLabels[k] || k, value: v.count })).sort((a, b) => b.value - a.value)} />
        </section>
      </div>
      <div className="adm-grid2">
        <section className="adm-panel"><h3>{adminV2.sections.blogs}</h3><Bars rows={blogRows} /></section>
        <section className="adm-panel"><h3>{adminV2.sections.pages}</h3>
          <div className="scroll"><table className="adm-table"><thead><tr><th>Page</th><th>Views</th><th>Visitors</th></tr></thead>
            <tbody>{s.pages.slice(0, 15).map((p) => <tr key={p.path}><td title={p.path}>{p.path}</td><td>{nf(p.views)}</td><td>{nf(p.users)}</td></tr>)}</tbody></table></div>
        </section>
      </div>
      <div className="adm-grid2">
        <section className="adm-panel"><h3>{adminV2.sections.devices}</h3><Bars rows={s.devices} /></section>
        <section className="adm-panel"><h3>{t.locations}</h3><Bars rows={s.locations} /></section>
      </div>
    </>
  );
}

function Leads({ rows }: { rows: Stats["recentLeads"] }) {
  const [q, setQ] = useState("");
  const list = rows.filter((l) => !q || `${l.name} ${l.email} ${l.phone} ${l.interest}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <section className="adm-panel">
      <div className="adm-panel-head"><h3>{adminV2.sections.leads.replace(" (from your Google Sheet)", "")}</h3>
        <button className="adm-mini" onClick={() => csv(rows, "enquiries.csv")}>{t.exportCsv}</button></div>
      <input className="adm-search" placeholder={t.search} value={q} onChange={(e) => setQ(e.target.value)} />
      {list.length ? (
        <div className="scroll"><table className="adm-table adm-leads"><thead><tr>{t.leadCols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>{list.map((l, i) => (
            <tr key={i}><td>{when(l.at)}</td><td>{l.type}</td><td>{l.name}</td><td>{l.email}</td>
              <td>{l.phone ? <a href={wa(l.phone)} target="_blank" rel="noopener noreferrer">{l.phone}</a> : ""}</td>
              <td>{String(l.interest || "").replace(/^Digital: /, "")}</td><td title={l.page}>{l.source}</td></tr>))}</tbody></table></div>
      ) : <p className="adm-empty">{adminV2.noLeads}</p>}
    </section>
  );
}

function Users({ me }: { me: Profile }) {
  const [rows, setRows] = useState<UserRow[]>([]);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    const { data, error } = await sb().rpc("admin_list_users");
    if (error) setMsg(error.message); else setRows(data as UserRow[]);
  }, []);
  useEffect(() => { load(); }, [load]);
  const setRole = async (u: UserRow, role: Role) => {
    const { error } = await sb().rpc("set_user_role", { target: u.id, new_role: role });
    setMsg(error ? error.message : ""); load();
  };
  const setPw = async (u: UserRow) => {
    const pw = window.prompt(t.resetPrompt(u.email));
    if (!pw) return;
    const { error } = await sb().rpc("admin_set_password", { target: u.id, new_password: pw });
    setMsg(error ? error.message : t.pwDone);
  };
  const list = rows.filter((u) => !q || `${u.full_name} ${u.email} ${u.phone}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <section className="adm-panel">
      <div className="adm-panel-head"><h3>{t.tabs.users} ({rows.length})</h3>
        <button className="adm-mini" onClick={() => csv(rows as unknown as Record<string, unknown>[], "users.csv")}>{t.exportCsv}</button></div>
      <p className="adm-sub">{t.usersText}</p>
      {msg && <p className="adm-ok">{msg}</p>}
      <input className="adm-search" placeholder={t.search} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="scroll"><table className="adm-table adm-users"><thead><tr>{t.userCols.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
        <tbody>{list.map((u) => (
          <tr key={u.id}>
            <td>{u.full_name || "—"}</td><td>{u.email}</td>
            <td>{u.phone ? <a href={wa(u.phone)} target="_blank" rel="noopener noreferrer">{u.phone}</a> : "—"}</td>
            <td><span className={`adm-pill ${u.role}`}>{t.roles[u.role]}</span></td>
            <td>{when(u.created_at)}</td><td>{when(u.last_sign_in_at)}</td>
            <td>{u.id !== me.id && u.role !== "super_admin" && (
              <>
                {u.role === "user"
                  ? <button className="adm-mini" onClick={() => setRole(u, "admin")}>{t.makeAdmin}</button>
                  : <button className="adm-mini" onClick={() => setRole(u, "user")}>{t.makeUser}</button>}
                <button className="adm-mini" onClick={() => setPw(u)}>{t.resetPw}</button>
              </>
            )}</td>
          </tr>))}</tbody></table></div>
    </section>
  );
}

export default function Dashboard() {
  const [me, setMe] = useState<Profile | null>(null);
  const [denied, setDenied] = useState(false);
  const [tab, setTab] = useState<"performance" | "leads" | "users">("performance");
  const [days, setDays] = useState(28);
  const [s, setS] = useState<Stats | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    myProfile().then((p) => {
      if (!p) { window.location.replace("/login"); return; }
      setMe(p); if (!isAdminRole(p.role)) setDenied(true);
    });
  }, []);

  const load = useCallback(async (d: number) => {
    setBusy(true);
    const { data, error } = await sb().rpc("admin_stats", { days: d });
    if (error) setErr(error.message); else { setErr(""); setS(data as Stats); }
    setBusy(false);
  }, []);
  useEffect(() => { if (me && !denied) load(days); }, [me, denied, days, load]);
  useEffect(() => { if (!me || denied) return; const i = setInterval(() => load(days), 5 * 60e3); return () => clearInterval(i); }, [me, denied, days, load]);

  const tabs = useMemo(() => (["performance", "leads", ...(me?.role === "super_admin" ? ["users"] : [])] as const), [me]);

  if (!me) return <div className="adm adm-login-wrap"><p className="adm-empty">…</p></div>;
  if (denied) return (
    <div className="adm adm-login-wrap"><div className="adm-login">
      <h1>{t.adminTitle}</h1><p>{t.noAccess}</p><a className="adm-btn" href="/dashboard">{t.toDashboard}</a>
    </div></div>
  );

  return (
    <div className="adm adm-v2">
      <main className="adm-main">
        <TopBar profile={me} />
        <div className="adm-panel-head">
          <nav className="adm-tabs">
            {tabs.map((k) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k as typeof tab)}>{t.tabs[k as keyof typeof t.tabs]}</button>)}
            <a className="adm-mini" href="/dashboard" style={{ alignSelf: "center" }}>Learning dashboard</a>
          </nav>
          {tab !== "users" && (
            <div className="adm-actions">
              <label className="adm-range"><span>{adminV2.range}</span>
                <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
                  {adminV2.rangeOptions.map((d) => <option key={d} value={d}>{adminV2.rangeLabel(d)}</option>)}
                </select>
              </label>
              <button className="adm-refresh" onClick={() => load(days)} disabled={busy}>{busy ? "…" : `↻ ${adminV2.refresh}`}</button>
            </div>
          )}
        </div>
        {err && <div className="adm-box adm-warn">{err}</div>}
        {tab === "performance" && s && <Performance s={s} />}
        {tab === "leads" && s && <Leads rows={s.recentLeads} />}
        {tab === "users" && me.role === "super_admin" && <Users me={me} />}
        {!s && busy && <p className="adm-empty">…</p>}
      </main>
    </div>
  );
}
