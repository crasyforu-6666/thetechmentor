import type { Metadata } from "next";
import { brand, contact, inr, leadForm, meta, serverOffer as t, whatsappLink } from "@/content/site";
import LeadForm from "../batch/[slug]/LeadForm";
import BatchTrack from "../batch/[slug]/BatchTrack";
import "../batch/[slug]/batch.css";
import AdSense from "@/components/shared/AdSense";

const url = `${meta.siteUrl}/server`;
export const metadata: Metadata = {
  title: t.title,
  description: t.description,
  alternates: { canonical: url },
  openGraph: { type: "website", url, title: t.title, description: t.description, siteName: brand.name, images: [{ url: `${meta.siteUrl}${t.image}`, width: 1254, height: 1254 }] },
};

export default function ServerPage() {
  const ctas = t.plans.map((p) => ({ ...p, href: whatsappLink(t.waText(p.label, inr(p.price))) }));
  return (
    <div className="bp">
      <AdSense />
      <BatchTrack moduleId="server" moduleName="SAP S/4HANA server" />
      <header className="bp-top wrap">
        <a href="/" className="bp-brand" aria-label={brand.homeLabel}>
          <img src={brand.logo} alt="" width={34} height={34} />
          <span>{brand.pre}<b>{brand.bold}</b>{brand.post}</span>
        </a>
        <a href="/#courses" className="bp-back">← All courses</a>
      </header>
      <main>
        <section className="bp-hero wrap" id="top">
          <div className="bp-copy">
            <p className="eyebrow">{t.eyebrow}</p>
            <h1>{t.heading}</h1>
            <p className="bp-lead">{t.lead}</p>
            <dl className="bp-facts">
              {ctas.map((p) => (
                <div key={p.id}><dt>{p.label}</dt><dd>{inr(p.price)} <small><s>{t.regularLabel} {inr(p.regular)}</s></small></dd></div>
              ))}
            </dl>
            <LeadForm program="S/4HANA server (ad page)" nextHref={ctas[0].href} button="Subscribe on WhatsApp →"
              options={ctas.map((p) => ({ label: `${p.label} — ${inr(p.price)}`, href: p.href }))}
              title={leadForm.serverTitle} note={leadForm.serverNote} thanks={leadForm.serverThanks} />
            <div className="bp-ctas">
              <a className="btn btn-ghost" href={whatsappLink(t.askText)} target="_blank" rel="noopener noreferrer" data-bp-cta="ask">{t.askCta}</a>
            </div>
          </div>
          <aside className="bp-card">
            <img src={t.image} alt={t.heading} width={1254} height={1254} />
            <div className="bp-card-body">
              <h2>{t.whyTitle}</h2>
              <ul className="ticks">{t.why.map((i) => <li key={i}>{i}</li>)}</ul>
            </div>
          </aside>
        </section>
      </main>
      <footer className="bp-foot wrap">
        <p>© 2026 theTechMentor · <a href={contact.whatsappUrl}>{contact.whatsappLabel}</a> · <a href="/privacy.html">Privacy</a> · SAP and S/4HANA are trademarks of SAP SE; theTechMentor is not affiliated with SAP SE.</p>
      </footer>
      <div className="bp-sticky">
        <a className="btn btn-primary" href="#top">{t.subscribeCta(`${ctas[0].label} ${inr(ctas[0].price)}`)}</a>
      </div>
    </div>
  );
}
