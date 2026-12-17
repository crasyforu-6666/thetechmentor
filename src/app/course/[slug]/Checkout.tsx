"use client";

import { useEffect, useState } from "react";
import { contact, coursePages as t, inr } from "@/content/site";
import { loadCashfree, payApi } from "@/lib/cashfree";

type Order = { order_id: string; payment_session_id: string; mode: "sandbox" | "production"; amount: number; program: string };
type Verified = { paid: boolean; order_id: string; payment_id: string | null; amount: number; program: string };
type W = Window & { ttmTrack?: (e: string, p: Record<string, unknown>) => void };

/**
 * Buy now: collects contact details and opens Cashfree Checkout. The `pay` Edge Function prices the order from the
 * site's own price list and records the sale once Cashfree confirms it; then the buyer goes to WhatsApp for their link.
 */
export default function Checkout({ slug, course, short, format, amount, price }: {
  slug: string; course: string; short: string; format: "live" | "recorded"; amount: number; price: string;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  // ?paytest=<owner token> charges ₹1 so the owner can test the full payment → WhatsApp flow (refund it in Cashfree).
  const [testToken, setTestToken] = useState("");
  useEffect(() => { setTestToken(new URLSearchParams(window.location.search).get("paytest") || ""); }, []);
  const [picked, setPicked] = useState<string[]>([]);
  const extras = format === "recorded" ? t.addons.filter((a) => picked.includes(a.id)) : [];
  const total = amount + extras.reduce((n, a) => n + a.price, 0);
  const toggle = (id: string, group: string) => setPicked((cur) =>
    cur.includes(id) ? cur.filter((x) => x !== id)
      : [...cur.filter((x) => t.addons.find((a) => a.id === x)?.group !== group), id]);
  const program = `${course} — ${format === "live" ? "Live Mentored Session" : "Recorded Session"}` + extras.map((x) => ` + ${x.short}`).join("");

  const paid = (v: Verified) => {
    const w = window as W;
    const pid = v.payment_id || v.order_id;
    try { w.ttmTrack?.("purchase", { value: v.amount, content_name: v.program, transaction_id: pid }); } catch {}
    const wa = `${contact.whatsappUrl}?text=${encodeURIComponent(t.waAfterPay(short, format, pid, name.trim(), v.amount, extras))}`;
    const qs = new URLSearchParams({ pid, program: v.program, amount: String(v.amount), format, wa });
    window.location.href = `/thank-you.html?${qs.toString()}`;
  };

  const buy = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    const w = window as W;
    try {
      const order = await payApi<Order>("/order", {
        kind: "course", slug, addons: extras.map((x) => x.id), name: name.trim(), email: email.trim(), phone: phone.trim(),
        page: window.location.href, test: testToken || undefined,
      });
      try { w.ttmTrack?.("begin_checkout", { value: order.amount, content_name: order.program }); } catch {}
      const cashfree = await loadCashfree(order.mode);
      const result = await cashfree.checkout({ paymentSessionId: order.payment_session_id, redirectTarget: "_modal" });
      if (result?.redirect) return; // Cashfree takes the buyer to the thank-you page itself
      const v = await payApi<Verified>("/verify", { order_id: order.order_id });
      if (v.paid) return paid(v);
      if (result?.paymentDetails || !result?.error) setErr(t.payFailed); // closing the window is not an error
    } catch (e2) {
      setErr((e2 as Error).message || t.payFailed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="bp-form cp-buy" id="buy" onSubmit={buy}>
      <p className="bp-form-title">{t.buyTitle}</p>
      <div className="bp-form-row">
        <label>{t.nameLabel}<input required maxLength={100} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>{t.phoneLabel}<input required type="tel" inputMode="tel" pattern="[0-9+ \-]{10,20}" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
      </div>
      <label>{t.emailLabel}<input required type="email" maxLength={100} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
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
      <button className="btn btn-primary bp-cta" type="submit" disabled={busy}>{busy ? t.opening : t.buyButton(testToken ? "₹1 (test)" : extras.length ? inr(total) : price)}</button>
      {err && <p className="cp-err" role="alert">{err}</p>}
      <p className="bp-form-note">🔒 {t.buyNote} {t.afterPay[format]}</p>
      <input type="hidden" name="program" value={program} />
    </form>
  );
}
