"use client";

import { useEffect, useState } from "react";
import { contact, coursePages as t, inr } from "@/content/site";

const RAZORPAY_KEY_ID = "rzp_live_TIR6aQnG0gjmV8";
const RAZORPAY_FALLBACK = "https://razorpay.me/@anshumanbehuria";

type RzpResponse = { razorpay_payment_id?: string };
type W = Window & {
  Razorpay?: new (o: Record<string, unknown>) => { open: () => void; on: (e: string, cb: () => void) => void };
  ttmSend?: (p: Record<string, unknown>) => Promise<unknown> | void;
  ttmTrack?: (e: string, p: Record<string, unknown>) => void;
};

/** Buy now: collects contact details, opens Razorpay Checkout, then routes the buyer to WhatsApp for their class/recording link. */
export default function Checkout({ course, short, format, amount, price }: {
  course: string; short: string; format: "live" | "recorded"; amount: number; price: string;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  // ?rzptest=1 charges ₹1 so the owner can test the full payment → WhatsApp flow (refund it from the Razorpay dashboard).
  const [testMode, setTestMode] = useState(false);
  useEffect(() => { setTestMode(new URLSearchParams(window.location.search).get("rzptest") === "1"); }, []);
  const [picked, setPicked] = useState<string[]>([]);
  const extras = format === "recorded" ? t.addons.filter((a) => picked.includes(a.id)) : [];
  const total = amount + extras.reduce((n, a) => n + a.price, 0);
  const toggle = (id: string, group: string) => setPicked((cur) =>
    cur.includes(id) ? cur.filter((x) => x !== id)
      : [...cur.filter((x) => t.addons.find((a) => a.id === x)?.group !== group), id]);
  const charge = testMode ? 1 : total;
  const program = `${testMode ? "[TEST ₹1] " : ""}${course} — ${format === "live" ? "Live Mentored Session" : "Recorded Session"}` +
    extras.map((x) => ` + ${x.short}`).join("");

  const paid = (pid: string) => {
    const w = window as W;
    try { w.ttmTrack?.("purchase", { value: charge, content_name: program, transaction_id: pid }); } catch {}
    const sent = (() => {
      try { return w.ttmSend?.({ type: "sale", name, email, phone, program, amount: charge, payment_id: pid, status: "Paid" }); } catch { return undefined; }
    })() || Promise.resolve();
    const wa = `${contact.whatsappUrl}?text=${encodeURIComponent(t.waAfterPay(short, format, pid, name.trim(), charge, extras))}`;
    const qs = new URLSearchParams({ pid, program, amount: String(charge), format, wa });
    const go = () => { window.location.href = `/thank-you.html?${qs.toString()}`; };
    Promise.race([sent, new Promise((r) => setTimeout(r, 1500))]).then(go, go);
  };

  const buy = (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    const w = window as W;
    try { w.ttmTrack?.("begin_checkout", { value: charge, content_name: program }); } catch {}
    if (!w.Razorpay) { window.open(RAZORPAY_FALLBACK, "_blank", "noopener"); return; }
    setBusy(true);
    const rzp = new w.Razorpay({
      key: RAZORPAY_KEY_ID,
      amount: charge * 100,
      currency: "INR",
      name: "theTechMentor",
      description: program,
      image: "https://youronementor.com/images/og-cover.png",
      prefill: { name: name.trim(), email: email.trim(), contact: phone.trim() },
      notes: { program, format, addons: extras.map((x) => x.short).join(", ") || "none", whatsapp: phone.trim() },
      theme: { color: "#4f46e5" },
      handler: (r: RzpResponse) => paid(r.razorpay_payment_id || ""),
      modal: { ondismiss: () => setBusy(false) },
    });
    rzp.on("payment.failed", () => { setErr(t.payFailed); setBusy(false); });
    rzp.open();
  };

  return (
    <form className="bp-form cp-buy" id="buy" onSubmit={buy}>
      <p className="bp-form-title">{t.buyTitle}</p>
      <div className="bp-form-row">
        <label>{t.nameLabel}<input required maxLength={120} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>{t.phoneLabel}<input required type="tel" inputMode="tel" pattern="[0-9+ \-]{10,20}" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
      </div>
      <label>{t.emailLabel}<input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      {format === "recorded" && (
        <fieldset className="cp-addons">
          <legend>{t.addonsTitle}</legend>
          {t.addons.map((a) => (
            <label key={a.id} className={picked.includes(a.id) ? "on" : ""}>
              <input type="checkbox" checked={picked.includes(a.id)} onChange={() => toggle(a.id, a.group)} />
              <span>{a.label}</span>
              <b>+ {inr(a.price)}</b>
            </label>
          ))}
          {extras.length > 0 && (
            <div className="cp-total">
              <span>{t.basePriceLabel} {price}{extras.map((x) => ` + ${x.short} ${inr(x.price)}`).join("")}</span>
              <strong>{t.bundleLabel}: {inr(total)}</strong>
            </div>
          )}
        </fieldset>
      )}
      <button className="btn btn-primary bp-cta" type="submit" disabled={busy}>{busy ? t.opening : t.buyButton(testMode ? "₹1 (test)" : extras.length ? inr(total) : price)}</button>
      {err && <p className="cp-err" role="alert">{err}</p>}
      <p className="bp-form-note">🔒 {t.buyNote} {t.afterPay[format]}</p>
    </form>
  );
}
