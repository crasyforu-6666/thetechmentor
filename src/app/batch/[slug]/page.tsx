import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { batches, batchPages as t, brand, catalog, contact, inr, mentor, meta, priceFor, whatsappLink } from "@/content/site";
import BatchTrack from "./BatchTrack";
import "./batch.css";

type Params = { slug: string };

function load(slug: string) {
  const id = t.slugs[slug];
  const batch = batches.modules.find((m) => m.id === id);
  const course = catalog.sections.find((s) => s.id === "live")?.courses.find((c) => c.id === `${id}-live`);
  if (!id || !batch || !course) return null;
  const price = priceFor(batch.name, "Live Mentored Session");
  const d = new Date(`${batch.startDate}T00:00:00`);
  const dateLabel = d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  return { id, batch, course, price, dateLabel, topics: t.topics[id] || [] };
}

export function generateStaticParams() {
  return Object.keys(t.slugs).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const b = load(slug);
  if (!b) return {};
  const title = `${b.batch.name} Live Batch — starts ${b.dateLabel} | theTechMentor`;
  const description = `${b.course.name} live online batch starting ${b.dateLabel}, ${b.batch.time}. Free demo class first. ${b.course.skills}.`;
  const url = `${meta.siteUrl}/batch/${slug}`;
  const image = `${meta.siteUrl}/batch-og/${slug}.png`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", url, title, description, siteName: brand.name, images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function BatchPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const b = load(slug);
  if (!b) notFound();
  const { batch, course, price, dateLabel, topics } = b;
  const askHref = whatsappLink(t.askText(batch.name));
  return (
    <div className="bp">
      <BatchTrack moduleId={batch.id} moduleName={batch.name} />
      <header className="bp-top wrap">
        <a href="/" className="bp-brand" aria-label={brand.homeLabel}>
          <img src={brand.logo} alt="" width={34} height={34} />
          <span>{brand.pre}<b>{brand.bold}</b>{brand.post}</span>
        </a>
        <a href="/#courses" className="bp-back">{t.backLabel}</a>
      </header>

      <main>
        <section className="bp-hero wrap">
          <div className="bp-copy">
            <p className="eyebrow">{t.eyebrow}</p>
            <h1>{course.name}</h1>
            <p className="bp-lead">{course.skills}</p>
            <dl className="bp-facts">
              <div><dt>{t.startsLabel}</dt><dd>{dateLabel}</dd></div>
              <div><dt>{t.timingLabel}</dt><dd>{batch.time}</dd></div>
              <div><dt>{t.modeLabel}</dt><dd>{batch.mode}</dd></div>
              <div><dt>{t.feeLabel}</dt><dd>{price ? inr(price) : "—"} <small>{t.emiNote}</small></dd></div>
            </dl>
            <p className="bp-seats">🔥 {t.seatsNote}</p>
            <div className="bp-ctas">
              <a className="btn btn-primary bp-cta" href={batch.whatsappLink} target="_blank" rel="noopener noreferrer" data-bp-cta="demo">{t.demoCta}</a>
              <a className="btn btn-ghost" href={askHref} target="_blank" rel="noopener noreferrer" data-bp-cta="ask">{t.askCta}</a>
            </div>
            <p className="bp-note">{t.demoNote}</p>
          </div>
          <aside className="bp-card">
            <img src={course.image} alt={course.name} width={1200} height={630} />
            <div className="bp-card-body">
              <h2>{t.includesTitle}</h2>
              <ul className="ticks">{t.includes.map((i) => <li key={i}>{i}</li>)}</ul>
            </div>
          </aside>
        </section>

        <section className="section wrap bp-learn">
          <h2>{t.learnTitle}</h2>
          <ol className="bp-topics">{topics.map((x) => <li key={x}>{x}</li>)}</ol>
        </section>

        <section className="section wrap bp-mentor">
          <img src={mentor.photo} alt={mentor.photoAlt} width={mentor.photoWidth} height={mentor.photoHeight} loading="lazy" />
          <div>
            <p className="eyebrow">{t.mentorTitle}</p>
            <h2>{mentor.name}</h2>
            <p className="bp-role">{mentor.role}</p>
            <ul className="bp-stats">{mentor.stats.map((s) => <li key={s.label}><strong>{s.value}</strong><span>{s.label}</span></li>)}</ul>
          </div>
        </section>

        <section className="section wrap bp-faq">
          <h2>{t.faqTitle}</h2>
          {t.faqs.map((f) => (
            <details className="faq" key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>
          ))}
          <div className="bp-ctas bp-ctas-end">
            <a className="btn btn-primary bp-cta" href={batch.whatsappLink} target="_blank" rel="noopener noreferrer" data-bp-cta="demo">{t.demoCta}</a>
          </div>
        </section>
      </main>

      <footer className="bp-foot wrap">
        <p>© 2026 theTechMentor · <a href={contact.whatsappUrl}>{contact.whatsappLabel}</a> · <a href="/privacy.html">Privacy</a> · SAP and S/4HANA are trademarks of SAP SE; theTechMentor is not affiliated with SAP SE.</p>
      </footer>

      <div className="bp-sticky">
        <a className="btn btn-primary" href={batch.whatsappLink} target="_blank" rel="noopener noreferrer" data-bp-cta="demo">{t.demoCta}</a>
      </div>
    </div>
  );
}
