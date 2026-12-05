"use client";

import { useEffect, useState } from "react";
import { accounts as t, brand } from "@/content/site";
import batches from "@/content/batches.json";
import products from "../../../legacy/data/digital-products.json";
import { isAdminRole, myProfile, sb, type Profile } from "@/lib/supabase";

const fmtDate = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const free = (products.products as { id: string; title: string; summary: string; price: number; link?: string }[]).filter((p) => p.price === 0 && p.link);

export function TopBar({ profile }: { profile: Profile }) {
  return (
    <header className="adm-top">
      <a className="adm-brand" href="/" aria-label={brand.homeLabel}>
        <img src={brand.logo} alt="" width={28} height={28} />
        <span>{brand.pre}<b>{brand.bold}</b>{brand.post}</span>
      </a>
      <div className="adm-actions">
        <span className="adm-role">{t.roles[profile.role]} · {profile.email}</span>
        <button className="adm-refresh" onClick={async () => { await sb().auth.signOut(); window.location.replace("/login"); }}>{t.logout}</button>
      </div>
    </header>
  );
}

export default function Learner() {
  const [profile, setProfile] = useState<Profile | null>(null);

  useEffect(() => {
    myProfile().then((p) => { if (!p) window.location.replace("/login"); else setProfile(p); });
  }, []);

  if (!profile) return <div className="adm adm-login-wrap"><p className="adm-empty">…</p></div>;

  return (
    <div className="adm adm-v2">
      <main className="adm-main">
        <TopBar profile={profile} />
        <h1 className="adm-h">{t.hello(profile.full_name?.split(" ")[0] || "")}</h1>
        <p className="adm-sub">{t.dashText}</p>
        {isAdminRole(profile.role) && <p><a className="adm-btn" href="/admin">{t.openAdmin}</a></p>}

        <section className="adm-panel">
          <h3>{t.batchesTitle}</h3>
          <div className="adm-tiles">
            {batches.modules.map((m) => (
              <div className="adm-tile" key={m.id}>
                <strong>{m.name}</strong>
                <span>{t.startsOn} {fmtDate(m.startDate)}</span>
                <span>{m.time} · {m.mode}</span>
                <a href={m.whatsappLink} target="_blank" rel="noopener noreferrer">{t.joinGroup} ↗</a>
              </div>
            ))}
          </div>
        </section>

        <section className="adm-panel">
          <h3>{t.freeTitle}</h3>
          <div className="adm-tiles">
            {free.map((p) => (
              <div className="adm-tile" key={p.id}>
                <strong>{p.title}</strong>
                <span>{p.summary}</span>
                <a href={p.link} target="_blank" rel="noopener noreferrer"
                  onClick={() => (window as unknown as { ttmTrack?: (n: string, p: object) => void }).ttmTrack?.("free_document_open", { content_name: p.id })}>{t.openPdf} ↗</a>
              </div>
            ))}
          </div>
        </section>

        <section className="adm-panel">
          <h3>{t.moreTitle}</h3>
          <ul className="adm-steps">
            {t.more.map((l) => <li key={l.href}><a href={l.href} target={l.href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer">{l.label}</a></li>)}
          </ul>
        </section>
      </main>
    </div>
  );
}
