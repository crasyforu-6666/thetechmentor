"use client";

import { useEffect, useState } from "react";
import { courseBySlug, webinar as w } from "@/content/site";
import { fmtSlot, googleCalendarUrl, icsFile, roomUrl, upcomingSlots } from "./slots";

type W = Window & { ttmSend?: (p: Record<string, string>) => Promise<boolean> | void; ttmTrack?: (e: string, p: Record<string, string>) => void };
const KEY = "ttm_webinar";

export default function Register() {
  const [slots, setSlots] = useState<number[]>([]);
  const [slot, setSlot] = useState(0);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [hp, setHp] = useState("");
  const [done, setDone] = useState<{ start: number; name: string; phone?: string; course?: string } | null>(null);
  const [started] = useState(() => Date.now());
  const [course, setCourse] = useState("");
  const picked = courseBySlug(course);

  useEffect(() => {
    const c = new URLSearchParams(location.search).get("course") || "";
    if (courseBySlug(c)) setCourse(c);
    const s = upcomingSlots();
    setSlots(s);
    setSlot(s[0] ?? 0);
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || "null");
      const sameCourse = (saved?.course || "") === (courseBySlug(c) ? c : "");
      if (sameCourse && saved?.start && saved.start + (w.durationMin * 60 + w.replayHours * 3600) * 1000 > Date.now()) setDone(saved);
    } catch { /* ignore */ }
  }, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const first = name.trim().split(" ")[0];
    const win = window as W;
    if (!hp && Date.now() - started > 1500) {
      const when = fmtSlot(slot);
      try { win.ttmSend?.({ type: "webinar", name: name.trim(), phone: phone.trim(), email: email.trim(), program: `${picked ? `Demo class (${picked.name} ${picked.formatLabel})` : `Webinar: ${w.title}`} — ${when}`, slot: new Date(slot).toISOString(), status: "Webinar registration" }); } catch {}
      try { win.ttmTrack?.("lead", { content_name: `Webinar ${when}`, lead_status: "webinar_registration" }); } catch {}
    }
    const d = { start: slot, name: first, phone: phone.trim(), course };
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* ignore */ }
    setDone(d);
  };

  if (done) {
    const room = roomUrl(location.origin, done.start, done.name, done.course);
    const ics = "data:text/calendar;charset=utf-8," + encodeURIComponent(icsFile(done.start, room));
    return (
      <div className="bp-form wb-done">
        <p className="bp-form-title">{w.done.title(done.name)}</p>
        <p className="wb-when"><span>{w.done.when}</span><b>{fmtSlot(done.start)}</b></p>
        <a className="btn btn-primary bp-cta" href={room}>{w.done.join}</a>
        <div className="bp-ctas">
          <a className="btn btn-ghost" href={googleCalendarUrl(done.start, room)} target="_blank" rel="noopener noreferrer">{w.done.calendar}</a>
          <a className="btn btn-ghost" href={ics} download="sap-webinar.ics">{w.done.ics}</a>
        </div>
        <p className="bp-form-note">{w.done.tip}</p>
        <button type="button" className="wb-link" onClick={() => { try { localStorage.removeItem(KEY); } catch {} setDone(null); }}>Pick another time</button>
      </div>
    );
  }

  return (
    <form className="bp-form wb-form" onSubmit={submit}>
      <p className="bp-form-title">{w.form.title}</p>
      {picked && <p className="wb-for">{w.demoFor(`${picked.name} (${picked.formatLabel})`)}</p>}
      <label><span>{w.form.name}</span><input required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label><span>{w.form.phone}</span><input required type="tel" inputMode="tel" autoComplete="tel" pattern="[0-9+ \-]{10,20}" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
      <label><span>{w.form.email}</span><input type="email" maxLength={100} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label><span>{w.form.slot}</span>
        <select value={slot} onChange={(e) => setSlot(Number(e.target.value))}>
          {slots.map((s) => <option key={s} value={s}>{fmtSlot(s)}{s <= Date.now() ? " · playing now" : ""}</option>)}
        </select>
      </label>
      <input className="bp-hp" tabIndex={-1} aria-hidden="true" autoComplete="off" name="company_website" value={hp} onChange={(e) => setHp(e.target.value)} />
      <button className="btn btn-primary bp-cta" type="submit" disabled={!slot}>{w.form.button}</button>
      <p className="bp-form-note">{w.form.note}</p>
    </form>
  );
}
