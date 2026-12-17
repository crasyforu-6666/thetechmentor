// Cashfree Payments client shared by the `pay` and `interview` Edge Functions.
// Secrets: CASHFREE_APP_ID, CASHFREE_SECRET_KEY, CASHFREE_ENV ("production" | "sandbox", default production).
// Webhooks are signed with the same secret key: base64(HMAC-SHA256(x-webhook-timestamp + raw body)).

const env = (k: string, d = "") => Deno.env.get(k) ?? d;

export const cashfree = {
  appId: env("CASHFREE_APP_ID"),
  secret: env("CASHFREE_SECRET_KEY"),
  mode: env("CASHFREE_ENV", "production") === "sandbox" ? "sandbox" as const : "production" as const,
  apiVersion: env("CASHFREE_API_VERSION", "2025-01-01"),
  get ready() { return Boolean(this.appId && this.secret); },
  get base() { return env("CASHFREE_API_URL", this.mode === "sandbox" ? "https://sandbox.cashfree.com/pg" : "https://api.cashfree.com/pg"); },
};

export class CashfreeError extends Error {
  constructor(public status: number, public body: string) { super(`cashfree ${status}`); }
}

/** Calls the Cashfree PG API. Throws CashfreeError on 4xx/5xx (status 0 = unreachable). */
export async function cf(method: string, path: string, body?: unknown, idempotencyKey?: string): Promise<Record<string, unknown>> {
  const headers: Record<string, string> = {
    "x-client-id": cashfree.appId,
    "x-client-secret": cashfree.secret,
    "x-api-version": cashfree.apiVersion,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (idempotencyKey) headers["x-idempotency-key"] = idempotencyKey;
  let r: Response;
  try {
    r = await fetch(cashfree.base + path, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20_000),
    });
  } catch (e) {
    console.warn(`cashfree ${method} ${path} unreachable: ${e}`);
    throw new CashfreeError(0, String(e));
  }
  const text = await r.text();
  if (r.status >= 400) {
    console.warn(`cashfree ${method} ${path} -> ${r.status} ${text.slice(0, 500)}`);
    throw new CashfreeError(r.status, text);
  }
  return text ? JSON.parse(text) : {};
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function hmacBase64(secret: string, message: Uint8Array<ArrayBuffer>): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, message));
  let s = "";
  for (const b of sig) s += String.fromCharCode(b);
  return btoa(s);
}

/** Verifies a Cashfree webhook and returns its parsed JSON, or null if the signature is wrong or too old. */
export async function readWebhook(req: Request, secret = cashfree.secret): Promise<Record<string, unknown> | null> {
  const raw = new Uint8Array(await req.arrayBuffer());
  const ts = req.headers.get("x-webhook-timestamp") ?? "";
  const sig = req.headers.get("x-webhook-signature") ?? "";
  if (!secret || !ts || !sig) return null;
  const tsNum = Number(ts);
  // Timestamps are in ms; refuse replays older than a day.
  if (Number.isFinite(tsNum) && Math.abs(Date.now() - (tsNum < 1e12 ? tsNum * 1000 : tsNum)) > 24 * 3600 * 1000) return null;
  const head = new TextEncoder().encode(ts);
  const msg = new Uint8Array(head.length + raw.length);
  msg.set(head); msg.set(raw, head.length);
  if (!safeEqual(await hmacBase64(secret, msg), sig)) return null;
  try { return JSON.parse(new TextDecoder().decode(raw)); } catch { return null; }
}

/** Cashfree wants a 10-digit Indian mobile, or "+<country><number>" for others. */
export function cfPhone(raw: string): string {
  const d = raw.replace(/[^\d+]/g, "");
  const digits = d.replace(/\D/g, "");
  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits.length >= 8 && digits.length <= 15 ? "+" + digits : "";
}

/** order_note allows letters, digits, spaces and , . : ! ? - _ * only (3–250 chars). */
export const cfNote = (s: string) => s.replace(/[^\w ,.:!?\-*]/g, " ").replace(/\s+/g, " ").trim().slice(0, 250);
