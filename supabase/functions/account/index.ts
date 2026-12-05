// Accounts API for youronementor.com: sign-up with email verification code, resend, verify, forgot/reset password.
// Emails go out through Brevo (secret BREVO_API_KEY). Without that key, sign-ups are confirmed instantly.
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED = ["https://youronementor.com", "https://www.youronementor.com", "http://localhost:3000", "http://localhost:4123"];
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const BREVO = Deno.env.get("BREVO_API_KEY") || "";

function cors(req: Request) {
  const o = req.headers.get("origin") || "";
  return {
    "Access-Control-Allow-Origin": ALLOWED.includes(o) || o.endsWith(".vercel.app") ? o : ALLOWED[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
  };
}
const emailOk = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) && e.length <= 200;
async function sha(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
}
function sixDigits() {
  const a = new Uint32Array(1); crypto.getRandomValues(a);
  return String(a[0] % 1000000).padStart(6, "0");
}
async function findUser(email: string) {
  const { data } = await admin.rpc("account_user_by_email", { p_email: email });
  return (data && data[0]) as { id: string; confirmed: boolean } | undefined;
}

let senderCache: { email: string; name: string } | null = null;
async function sender() {
  if (senderCache) return senderCache;
  const hdr = { "api-key": BREVO, accept: "application/json" };
  const r = await fetch("https://api.brevo.com/v3/senders", { headers: hdr });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) throw new Error("Email service key is not valid (Brevo 401).");
  const s = (j.senders || []).find((x: { active: boolean }) => x.active) || (j.senders || [])[0];
  let email = s?.email as string | undefined;
  if (!email) {
    const a = await fetch("https://api.brevo.com/v3/account", { headers: hdr });
    const aj = await a.json().catch(() => ({}));
    email = aj.email;
    if (!email) { console.error("brevo sender lookup", r.status, a.status, aj.message || j.message); email = Deno.env.get("BREVO_SENDER") || "crasyforu@gmail.com"; }
  }
  senderCache = { email, name: "theTechMentor" };
  return senderCache;
}

async function sendCode(email: string, purpose: "verify" | "reset") {
  const { data: recent } = await admin.from("email_codes").select("created_at").eq("email", email)
    .gte("created_at", new Date(Date.now() - 3600e3).toISOString()).order("created_at", { ascending: false });
  if (recent && recent.length >= 6) throw new Error("Too many codes requested. Please try again in an hour.");
  if (recent && recent[0] && Date.now() - new Date(recent[0].created_at).getTime() < 45e3) throw new Error("Please wait a minute before asking for another code.");
  const code = sixDigits();
  await admin.from("email_codes").update({ used: true }).eq("email", email).eq("purpose", purpose).eq("used", false);
  await admin.from("email_codes").insert({ email, purpose, code_hash: await sha(`${email}:${code}`), expires_at: new Date(Date.now() + 15 * 60e3).toISOString() });
  const title = purpose === "verify" ? "Confirm your email" : "Reset your password";
  const line = purpose === "verify" ? "Use this code to confirm your theTechMentor account:" : "Use this code to set a new password for your theTechMentor account:";
  const html = `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;color:#111">
    <h2 style="margin:0 0 12px">${title}</h2><p>${line}</p>
    <p style="font-size:32px;font-weight:700;letter-spacing:8px;margin:16px 0">${code}</p>
    <p style="color:#555">The code expires in 15 minutes. If you didn't ask for it, ignore this email.</p>
    <p style="color:#555">— theTechMentor · <a href="https://youronementor.com">youronementor.com</a></p></div>`;
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST", headers: { "api-key": BREVO, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ sender: await sender(), to: [{ email }], subject: `${code} is your theTechMentor code`, htmlContent: html }),
  });
  if (!r.ok) { const t = await r.text(); console.error("brevo send", r.status, t); throw new Error(`We couldn't send the email right now (${r.status}: ${t.slice(0, 160)}). Please try again or WhatsApp us.`); }
}

async function checkCode(email: string, purpose: string, code: string) {
  const { data } = await admin.from("email_codes").select("*").eq("email", email).eq("purpose", purpose).eq("used", false)
    .order("created_at", { ascending: false }).limit(1);
  const row = data && data[0];
  if (!row || new Date(row.expires_at).getTime() < Date.now()) throw new Error("This code has expired. Ask for a new one.");
  if (row.attempts >= 5) throw new Error("Too many wrong tries. Ask for a new code.");
  if (row.code_hash !== await sha(`${email}:${String(code).trim()}`)) {
    await admin.from("email_codes").update({ attempts: row.attempts + 1 }).eq("id", row.id);
    throw new Error("Wrong code. Please check the email and try again.");
  }
  await admin.from("email_codes").update({ used: true }).eq("id", row.id);
}

Deno.serve(async (req) => {
  const h = cors(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  const out = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: h });
  try {
    const b = await req.json();
    const action = String(b.action || "");
    const email = String(b.email || "").trim().toLowerCase();
    if (action === "status") return out({ ok: true, emailVerification: !!BREVO });
    if (!emailOk(email)) return out({ ok: false, error: "Please enter a valid email address." });
    const pw = String(b.password || "");

    if (action === "signup") {
      if (pw.length < 8 || pw.length > 72) return out({ ok: false, error: "Password must be 8 to 72 characters." });
      const existing = await findUser(email);
      if (existing?.confirmed) return out({ ok: false, error: "An account with this email already exists. Please log in." });
      const meta = { full_name: String(b.full_name || "").slice(0, 120), phone: String(b.phone || "").slice(0, 30) };
      if (existing) await admin.auth.admin.updateUserById(existing.id, { password: pw, user_metadata: meta, email_confirm: !BREVO });
      else {
        const { error } = await admin.auth.admin.createUser({ email, password: pw, email_confirm: !BREVO, user_metadata: meta });
        if (error) return out({ ok: false, error: error.message });
      }
      if (!BREVO) return out({ ok: true, verified: true });
      await sendCode(email, "verify");
      return out({ ok: true, verified: false });
    }

    if (action === "resend") {
      const u = await findUser(email);
      if (!u || u.confirmed || !BREVO) return out({ ok: true });
      await sendCode(email, "verify");
      return out({ ok: true });
    }

    if (action === "verify") {
      const u = await findUser(email);
      if (!u) return out({ ok: false, error: "No account found for this email." });
      if (!u.confirmed) { await checkCode(email, "verify", String(b.code || "")); await admin.auth.admin.updateUserById(u.id, { email_confirm: true }); }
      return out({ ok: true });
    }

    if (action === "forgot") {
      const u = await findUser(email);
      if (u && BREVO) await sendCode(email, "reset");
      return out({ ok: true, emailEnabled: !!BREVO });
    }

    if (action === "reset") {
      if (pw.length < 8 || pw.length > 72) return out({ ok: false, error: "Password must be 8 to 72 characters." });
      const u = await findUser(email);
      if (!u) return out({ ok: false, error: "Wrong code. Please check the email and try again." });
      await checkCode(email, "reset", String(b.code || ""));
      await admin.auth.admin.updateUserById(u.id, { password: pw, email_confirm: true });
      return out({ ok: true });
    }
    return out({ ok: false, error: "Unknown action" }, 400);
  } catch (e) {
    return out({ ok: false, error: (e as Error).message || "Something went wrong." });
  }
});
