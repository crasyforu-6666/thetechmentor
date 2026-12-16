"use client";

import { useState } from "react";
import { leadForm as t } from "@/content/site";

type W = Window & { ttmSend?: (p: Record<string, string>) => Promise<boolean> | void; ttmTrack?: (e: string, p: Record<string, string>) => void };

/** Name + WhatsApp form on ad landing pages: saves the lead (admin panel → Enquiries), then opens the next step. */
type Opt = { label: string; href: string };
export default function LeadForm({ program, nextHref, button, options, title = t.title, note = t.note, thanks }: {
  program: string; nextHref: string; button: string; options?: Opt[]; title?: string; note?: string; thanks?: string;
}) {
  const [choice, setChoice] = useState(0);
  const href = options ? options[choice].href : nextHref;
  const prog = options ? `${program}: ${options[choice].label}` : program;
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [hp, setHp] = useState("");
  const [done, setDone] = useState(false);
  const [started] = useState(() => Date.now());

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const w = window as W;
    if (!hp && Date.now() - started > 1500) {
      try { w.ttmSend?.({ type: "lead", name: name.trim(), phone: phone.trim(), email: "", program: prog, status: "Ad page form" }); } catch {}
      try { w.ttmTrack?.("lead", { content_name: prog, lead_status: "ad_page_form" }); } catch {}
      try { w.ttmTrack?.(options ? "contact" : "whatsapp_batch_click", { content_name: prog, source: "ad_page_form" }); } catch {}
    }
    setDone(true);
    window.open(href, "_blank", "noopener,noreferrer");
  };

  if (done) return (
    <div className="bp-form bp-form-done">
      <p>{thanks || t.thanks(name.trim().split(" ")[0])}</p>
      <a className="btn btn-primary bp-cta" href={href} target="_blank" rel="noopener noreferrer">{t.openAgain}</a>
    </div>
  );

  return (
    <form className="bp-form" onSubmit={submit}>
      <p className="bp-form-title">{title}</p>
      <div className="bp-form-row">
        <label><span>{t.name}</span><input required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label><span>{t.phone}</span><input required type="tel" inputMode="tel" autoComplete="tel" pattern="[0-9+ \-]{10,20}" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
      </div>
      {options && (
        <label><span>{t.plan}</span>
          <select value={choice} onChange={(e) => setChoice(Number(e.target.value))}>
            {options.map((o, i) => <option key={o.label} value={i}>{o.label}</option>)}
          </select>
        </label>
      )}
      <input className="bp-hp" tabIndex={-1} aria-hidden="true" autoComplete="off" name="company_website" value={hp} onChange={(e) => setHp(e.target.value)} />
      <button className="btn btn-primary bp-cta" type="submit">{button}</button>
      <p className="bp-form-note">{note}</p>
    </form>
  );
}
