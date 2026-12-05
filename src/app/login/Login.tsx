"use client";

import { useEffect, useState } from "react";
import { accounts as t, brand } from "@/content/site";
import { isAdminRole, myProfile, sb } from "@/lib/supabase";

type Mode = "login" | "signup" | "forgot" | "recover";

async function goHome() {
  const p = await myProfile();
  window.location.replace(isAdminRole(p?.role) ? "/admin" : "/dashboard");
}

export default function Login() {
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const recovering = /type=recovery/.test(window.location.hash + window.location.search);
    if (recovering) setMode("recover");
    if (/mode=signup/.test(window.location.search)) setMode("signup");
    const { data: sub } = sb().auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setMode("recover");
    });
    if (!recovering) sb().auth.getSession().then(({ data }) => { if (data.session) goHome(); });
    return () => sub.subscription.unsubscribe();
  }, []);

  const switchTo = (m: Mode) => { setMode(m); setErr(""); setOk(""); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(""); setOk("");
    const auth = sb().auth;
    const back = `${window.location.origin}/login`;
    try {
      if (mode === "login") {
        const { error } = await auth.signInWithPassword({ email: email.trim(), password: pw });
        if (error) throw error;
        await goHome();
      } else if (mode === "signup") {
        const { error } = await sb().rpc("register_user", { p_email: email.trim(), p_password: pw, p_full_name: name.trim(), p_phone: phone.trim() });
        if (error) throw error;
        const { error: e2 } = await auth.signInWithPassword({ email: email.trim(), password: pw });
        if (e2) throw e2;
        await goHome();
      } else if (mode === "forgot") {
        const { error } = await auth.resetPasswordForEmail(email.trim(), { redirectTo: back });
        if (error) throw error;
        setOk(t.resetSent);
      } else {
        const { error } = await auth.updateUser({ password: pw });
        if (error) throw error;
        setOk(t.saved);
        await goHome();
      }
    } catch (x) {
      setErr((x as Error).message || "Something went wrong. Please try again.");
    } finally { setBusy(false); }
  };

  const title = { login: t.loginTitle, signup: t.signupTitle, forgot: t.forgotTitle, recover: t.recoverTitle }[mode];
  const text = { login: t.loginText, signup: t.signupText, forgot: t.forgotText, recover: "" }[mode];
  const button = { login: t.loginButton, signup: t.signupButton, forgot: t.forgotButton, recover: t.saveButton }[mode];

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
          {mode !== "recover" && (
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
          {mode !== "forgot" && (
            <>
              <label htmlFor="acc-pw">{mode === "recover" ? t.newPassword : t.password}</label>
              <input id="acc-pw" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={mode === "login" ? 1 : 8} value={pw} onChange={(e) => setPw(e.target.value)} />
            </>
          )}
          <button type="submit" disabled={busy}>{busy ? "…" : button}</button>
        </form>
        {err && <p className="adm-err" role="alert">{err}</p>}
        {ok && <p className="adm-ok" role="status">{ok}</p>}
        {mode === "login" && <button type="button" className="adm-link" onClick={() => switchTo("forgot")}>{t.toForgot}</button>}
        {mode === "login" && <button type="button" className="adm-link" onClick={() => switchTo("signup")}>{t.toSignup}</button>}
        {(mode === "signup" || mode === "forgot") && <button type="button" className="adm-link" onClick={() => switchTo("login")}>{t.toLogin}</button>}
        {mode === "forgot" && <a className="adm-link" href={t.resetHelpLink} target="_blank" rel="noopener noreferrer">{t.resetHelp}</a>}
        <a className="adm-link" href="/">{t.backHome}</a>
      </div>
    </div>
  );
}
