import type { Metadata } from "next";
import { brand, contact, mentor, meta, webinar as w } from "@/content/site";
import Register from "./Register";
import "../batch/[slug]/batch.css";
import "./webinar.css";

const url = `${meta.siteUrl}/webinar`;
export const metadata: Metadata = {
  title: `${w.title} — free online webinar | theTechMentor`,
  description: w.lead,
  alternates: { canonical: url },
  openGraph: { type: "website", url, title: w.title, description: w.lead, siteName: brand.name, images: [{ url: `${meta.siteUrl}${mentor.photo}` }] },
};

export default function WebinarPage() {
  return (
    <div className="bp wb">
      <header className="bp-top wrap">
        <a href="/" className="bp-brand" aria-label={brand.homeLabel}>
          <img src={brand.logo} alt="" width={34} height={34} />
          <span>{brand.pre}<b>{brand.bold}</b>{brand.post}</span>
        </a>
        <a href="/#courses" className="bp-back">← All courses</a>
      </header>
      <main>
        <section className="bp-hero wrap">
          <div className="bp-copy">
            <p className="eyebrow">{w.eyebrow}</p>
            <h1>{w.title}</h1>
            <p className="bp-lead">{w.lead}</p>
            <ul className="wb-points">{w.points.map((p) => <li key={p}>{p}</li>)}</ul>
            <div className="wb-host">
              <img src={mentor.photo} alt={mentor.photoAlt} width={64} height={64} />
              <div><b>{mentor.name}</b><span>{mentor.role}</span></div>
            </div>
          </div>
          <Register />
        </section>
      </main>
      <footer className="bp-foot wrap">
        <p>© 2026 theTechMentor · <a href={contact.whatsappUrl}>{contact.whatsappLabel}</a> · <a href="/privacy.html">Privacy</a> · <a href="/terms.html">Terms</a> · SAP and S/4HANA are trademarks of SAP SE; theTechMentor is not affiliated with SAP SE.</p>
      </footer>
    </div>
  );
}
