"use client";

import { useEffect, useState } from "react";
import { accounts as t, brand } from "@/content/site";
import { isAdminRole, myProfile, sb } from "@/lib/supabase";

type Mode = "login" | "signup" | "verify" | "forgot" | "reset";

/** Same-site path from ?next=, e.g. /login?next=/mock-interview. Anything else is ignored. */
function nextPath(): string | null {
  const n = new URLSearchParams(window.location.search).get("next");
  return n && /^\/[a-z0-9\-/]*$/i.test(n) && !n.startsWith("//") ? n : null;
}

async function goHome() {
  const next = nextPath();
  if (next) return window.location.replace(next);
  const p = await myProfile();
  window.location.replace(isAdminRole(p?.role) ? "/admin" : "/dashboard");
}

/** Server-side accounts API (Supabase edge function "account"): sign-up, email code, reset. */
async function api(body: Record<string, string>) {
  const { data, error } = await sb().functions.invoke("account", { body });
  if (error) throw new Error("Couldn't reach the server. Check your connection and try again.");
  if (!data?.ok) throw new Error(data?.error || "Something went wrong. Please try again.");
  return data as { ok: true; verified?: boolean; emailEnabled?: boolean };
}

export default function Login() {
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [pw, setPw] = useState("");
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (/mode=signup/.test(window.location.search)) setMode("signup");
    sb().auth.getSession().then(({ data }) => { if (data.session) goHome(); });
  }, []);

  const switchTo = (m: Mode) => { setMode(m); setErr(""); setOk(""); setCode(""); };
  const signIn = async () => {
    const { error } = await sb().auth.signInWithPassword({ email: email.trim(), password: pw });
    if (error) throw error;
    await goHome();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(""); setOk("");
    const em = email.trim().toLowerCase();
    try {
      if (mode === "login") {
        try { await signIn(); }
        catch (x) {
          if (/confirm/i.test((x as Error).message)) {
            await api({ action: "resend", email: em });
            setMode("verify"); setOk(t.codeSent(em));
          } else throw x;
        }
      } else if (mode === "signup") {
        const r = await api({ action: "signup", email: em, password: pw, full_name: name.trim(), phone: phone.trim() });
        if (r.verified) await signIn();
        else { setMode("verify"); setOk(t.codeSent(em)); }
      } else if (mode === "verify") {
        await api({ action: "verify", email: em, code });
        if (pw) await signIn();
        else { setMode("login"); setOk(t.verifiedLogin); }
      } else if (mode === "forgot") {
        const r = await api({ action: "forgot", email: em });
        if (r.emailEnabled === false) setOk(t.resetHelp);
        else { setMode("reset"); setOk(t.resetSent); }
      } else {
        await api({ action: "reset", email: em, code, password: pw });
        setOk(t.saved);
        await signIn();
      }
    } catch (x) {
      setErr((x as Error).message || "Something went wrong. Please try again.");
    } finally { setBusy(false); }
  };

  const resend = async () => {
    setBusy(true); setErr(""); setOk("");
    try {
      await api(mode === "reset" ? { action: "forgot", email: email.trim().toLowerCase() } : { action: "resend", email: email.trim().toLowerCase() });
      setOk(t.codeSent(email.trim()));
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };

  const title = { login: t.loginTitle, signup: t.signupTitle, verify: t.verifyTitle, forgot: t.forgotTitle, reset: t.recoverTitle }[mode];
  const text = { login: t.loginText, signup: t.signupText, verify: t.verifyText(email.trim()), forgot: t.forgotText, reset: t.verifyText(email.trim()) }[mode];
  const button = { login: t.loginButton, signup: t.signupButton, verify: t.verifyButton, forgot: t.forgotButton, reset: t.saveButton }[mode];
  const needsCode = mode === "verify" || mode === "reset";

  return (
    <div className="adm adm-login-wrap">
      <div className="adm-login">
        <a href="/" aria-label={brand.homeLabel}><img src={brand.logo} alt="" width={44} height={44} /></a>
        <h1>{title}</h1>
        {text && <p>{text}</p>}
        <form onSubmit={submit} className="adm-form">
          {mode === "signup" && (
            <>
              <label htmlFor="acc-name">{t.name}</label>
              <input id="acc-name" autoComplete="name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
            </>
          )}
          {!needsCode && (
            <>
              <label htmlFor="acc-email">{t.email}</label>
              <input id="acc-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </>
          )}
          {mode === "signup" && (
            <>
              <label htmlFor="acc-phone">{t.phone}</label>
              <input id="acc-phone" type="tel" autoComplete="tel" inputMode="tel" required pattern="[0-9+ \-]{10,20}" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </>
          )}
          {needsCode && (
            <>
              <label htmlFor="acc-code">{t.codeLabel}</label>
              <input id="acc-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
            </>
          )}
          {(mode === "login" || mode === "signup" || mode === "reset") && (
            <>
              <label htmlFor="acc-pw">{mode === "reset" ? t.newPassword : t.password}</label>
              <input id="acc-pw" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={mode === "login" ? 1 : 8} value={pw} onChange={(e) => setPw(e.target.value)} />
            </>
          )}
          <button type="submit" disabled={busy}>{busy ? "…" : button}</button>
        </form>
        {err && <p className="adm-err" role="alert">{err}</p>}
        {ok && <p className="adm-ok" role="status">{ok}</p>}
        {needsCode && <button type="button" className="adm-link" onClick={resend} disabled={busy}>{t.resend}</button>}
        {mode === "login" && <button type="button" className="adm-link" onClick={() => switchTo("forgot")}>{t.toForgot}</button>}
        {mode === "login" && <button type="button" className="adm-link" onClick={() => switchTo("signup")}>{t.toSignup}</button>}
        {mode !== "login" && <button type="button" className="adm-link" onClick={() => switchTo("login")}>{t.toLogin}</button>}
        {(mode === "forgot" || mode === "reset") && <a className="adm-link" href={t.resetHelpLink} target="_blank" rel="noopener noreferrer">{t.resetHelp}</a>}
        <a className="adm-link" href="/">{t.backHome}</a>
      </div>
    </div>
  );
}
