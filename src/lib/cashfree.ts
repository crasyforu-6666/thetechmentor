import { links } from "@/content/site";

/** The parts of Cashfree's JS SDK (v3) the site uses. */
export type CashfreeResult = { error?: { message?: string }; redirect?: boolean; paymentDetails?: { paymentMessage?: string } };
export type CashfreeSdk = {
  checkout: (o: { paymentSessionId: string; redirectTarget?: "_self" | "_blank" | "_top" | "_modal" }) => Promise<CashfreeResult>;
  subscriptionsCheckout: (o: { subsSessionId: string; redirectTarget?: "_self" | "_blank" | "_top" | "_modal" }) => Promise<CashfreeResult>;
};
type W = Window & { Cashfree?: (o: { mode: "sandbox" | "production" }) => CashfreeSdk };

/** Loads Cashfree's checkout script once and returns an SDK in the mode the server chose. */
export function loadCashfree(mode: "sandbox" | "production"): Promise<CashfreeSdk> {
  const w = window as W;
  if (w.Cashfree) return Promise.resolve(w.Cashfree({ mode }));
  return new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = links.cashfreeSdk;
    s.onload = () => (w.Cashfree ? ok(w.Cashfree({ mode })) : fail(new Error("Could not load the payment window.")));
    s.onerror = () => fail(new Error("Could not load the payment window."));
    document.head.append(s);
  });
}

export async function payApi<T = Record<string, unknown>>(path: string, body: unknown): Promise<T> {
  const r = await fetch(links.payApi + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(String((j as { detail?: unknown }).detail || "Payment could not start. Please try again."));
  return j as T;
}
