"use client";

import { useState } from "react";
import { coursePages as t } from "@/content/site";

export default function Share({ url, name }: { url: string; name: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    try {
      if (nav.share) { await nav.share({ title: name, text: t.shareText(name), url }); return; }
    } catch { return; }
    try { await navigator.clipboard.writeText(url); } catch {
      const i = document.createElement("input"); i.value = url; document.body.appendChild(i); i.select(); document.execCommand("copy"); i.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return <button type="button" className="btn btn-ghost" onClick={share}>🔗 {copied ? t.copied : t.shareLabel}</button>;
}
