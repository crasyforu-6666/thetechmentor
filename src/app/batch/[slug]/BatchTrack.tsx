"use client";

import { useEffect } from "react";

type W = Window & { ttmTrack?: (e: string, p: Record<string, string>) => void; ttmUtm?: () => Record<string, string> };

/** Tracks the ad landing page view and CTA clicks (GA4 via window.ttmTrack). */
export default function BatchTrack({ moduleId, moduleName }: { moduleId: string; moduleName: string }) {
  useEffect(() => {
    const w = window as W;
    const utm = () => (w.ttmUtm ? w.ttmUtm() : {});
    const send = (e: string, extra: Record<string, string> = {}) =>
      w.ttmTrack?.(e, { module_id: moduleId, module_name: moduleName, ...utm(), ...extra });
    // tracking.js loads after hydration; retry briefly
    let tries = 0;
    const iv = setInterval(() => {
      if (w.ttmTrack || ++tries > 20) {
        clearInterval(iv);
        send("batch_page_view");
      }
    }, 150);
    const onClick = (ev: MouseEvent) => {
      const a = (ev.target as Element | null)?.closest<HTMLElement>("[data-bp-cta]");
      if (!a) return;
      const kind = a.getAttribute("data-bp-cta") || "demo";
      send(kind === "demo" ? "whatsapp_batch_click" : "contact", { source: "ad_page", cta: kind });
    };
    document.addEventListener("click", onClick);
    return () => { clearInterval(iv); document.removeEventListener("click", onClick); };
  }, [moduleId, moduleName]);
  return null;
}
