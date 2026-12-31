import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { batches, batchPages, brand, catalog, contact, coursePages as t, demoHref, demoReady, mentor, meta, webinar, whatsappLink } from "@/content/site";
import Checkout from "./Checkout";
import Share from "./Share";
import "../../batch/[slug]/batch.css";
import "./course.css";

type Params = { slug: string };

const all = () => catalog.sections.flatMap((s) => s.courses);

function load(slug: string) {
  const course = all().find((c) => c.slug === slug);
  if (!course) return null;
  const key = course.id.replace(/-(live|recorded)$/, "");
  const batch = batches.modules.find((m) => m.id === key);
  let topics = batchPages.topics[key] || course.skills.split(/,\s*/).map((x) => x.charAt(0).toUpperCase() + x.slice(1));
  // Recorded courses are standard classes only: no project/capstone items.
  if (course.format === "recorded") {
    topics = topics.filter((x) => !/^real project/i.test(x)).map((x) => x.replace(/\s*\+\s*capstone.*$/i, "").replace(/\s*\+\s*real project.*$/i, ""));
  }
  const hours = course.meta.find((m) => /hours/i.test(m)) || "";
  return { course, batch, topics, hours };
}

export function generateStaticParams() {
  return all().map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const d = load(slug);
  if (!d) return {};
  const { course } = d;
  const live = course.format === "live";
  const title = `${course.short} ${live ? "Live Online Course" : "Recorded Course"} — ${course.comingSoon ? "Coming soon" : course.price} | theTechMentor`;
  const description = live
    ? `${course.name} live online course: standard classes, project classes, integrated AI classes and 3 months S/4HANA server. ${course.price}. Buy online.`
    : course.comingSoon
      ? `${course.name} recorded course: ${d.hours} of SAP standard classes, self-paced. Coming soon.`
      : `${course.name} recorded course: ${d.hours} of SAP standard classes, self-paced. ${course.price}. Buy online.`;
  const url = `${meta.siteUrl}${course.pageHref}`;
  const image = `${meta.siteUrl}${course.image}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", url, title, description, siteName: brand.name, images: [{ url: image }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function CoursePage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const d = load(slug);
  if (!d) notFound();
  const { course, batch, topics, hours } = d;
  const live = course.format === "live";
  const url = `${meta.siteUrl}${course.pageHref}`;
  const ld = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: `${course.name} — ${course.formatLabel}`,
    description: course.skills,
    url,
    provider: { "@type": "Organization", name: brand.name, sameAs: meta.siteUrl },
    offers: { "@type": "Offer", price: String(course.amount), priceCurrency: "INR", availability: course.comingSoon ? "https://schema.org/PreOrder" : "https://schema.org/InStock", category: "Paid", url },
    hasCourseInstance: { "@type": "CourseInstance", courseMode: live ? "Online" : "Online", courseWorkload: live ? "PT60H" : undefined },
  };

  return (
    <div className="bp cp">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <header className="bp-top wrap">
        <a href="/" className="bp-brand" aria-label={brand.homeLabel}>
          <img src={brand.logo} alt="" width={34} height={34} />
          <span>{brand.pre}<b>{brand.bold}</b>{brand.post}</span>
        </a>
        <a href="/#courses" className="bp-back">{t.backLabel}</a>
      </header>

      <main>
        <section className="bp-hero wrap" id="top">
          <div className="bp-copy">
            <p className="eyebrow">{t.eyebrow[course.format]}</p>
            <h1>{course.name}</h1>
            <p className="bp-lead">{course.skills}</p>
            <dl className="bp-facts">
              <div><dt>{t.durationLabel}</dt><dd>{live ? t.live.duration : hours}</dd></div>
              <div><dt>{t.timingLabel}</dt><dd>{live ? (batch?.time || t.live.timingFallback) : t.recorded.timing}</dd></div>
              <div><dt>{t.modeLabel}</dt><dd>{live ? t.live.mode : t.recorded.mode}</dd></div>
              <div><dt>{t.feeLabel}</dt><dd>{course.comingSoon ? t.comingSoon.title : <>{course.price} {live && <small>{course.priceNote}</small>}</>}</dd></div>
            </dl>
            {demoReady() && <a className="btn btn-ghost cp-demo" href={demoHref(course)}>{webinar.demoLabel}</a>}
            {course.comingSoon ? (
              <div className="cp-soon" id="buy">
                <strong>{t.comingSoon.title}</strong>
                <p>{t.comingSoon.note}</p>
                <div className="bp-ctas">
                  <a className="btn btn-primary" href={whatsappLink(t.comingSoon.notifyText(course.name))} target="_blank" rel="noopener noreferrer">{t.comingSoon.notifyCta}</a>
                  <a className="btn btn-ghost" href={course.pageHref.replace(/-recorded$/, "-live")}>{t.comingSoon.liveCta}</a>
                </div>
              </div>
            ) : (
              <Checkout slug={course.slug} course={course.name} short={course.short} format={course.format} amount={course.amount} price={course.price} />
            )}
            <div className="bp-ctas">
              <Share url={url} name={course.name} />
              <a className="btn btn-ghost" href={whatsappLink(t.askText(course.name))} target="_blank" rel="noopener noreferrer">{t.askCta}</a>
            </div>
          </div>
          <aside className="bp-card">
            <img src={course.image} alt={course.name} width={1200} height={630} />
            <div className="bp-card-body">
              <h2>{live ? t.live.offeringsTitle : t.recorded.offeringsTitle}</h2>
              {live ? (
                <ul className="cp-offers">
                  {t.live.offerings.map((o) => <li key={o.title}><span aria-hidden="true">{o.icon}</span><div><b>{o.title}</b><p>{o.text}</p></div></li>)}
                </ul>
              ) : (
                <ul className="cp-offers">
                  <li><span aria-hidden="true">📘</span><div><b>{t.recorded.offeringTitle}</b><p>{t.recorded.offeringText(hours)}</p></div></li>
                </ul>
              )}
              {live && (
                <>
                  <h3 className="cp-also">{t.live.alsoTitle}</h3>
                  <ul className="ticks">{t.live.also.map((i) => <li key={i}>{i}</li>)}</ul>
                </>
              )}
            </div>
          </aside>
        </section>

        <section className="section wrap bp-learn">
          <h2>{t.learnTitle}</h2>
          <ol className="bp-topics">{topics.map((x) => <li key={x}>{x}</li>)}</ol>
        </section>

        {live && (
          <section className="section wrap bp-mentor">
            <img src={mentor.photo} alt={mentor.photoAlt} width={mentor.photoWidth} height={mentor.photoHeight} loading="lazy" />
            <div>
              <p className="eyebrow">{batchPages.mentorTitle}</p>
              <h2>{mentor.name}</h2>
              <p className="bp-role">{mentor.role}</p>
              <ul className="bp-stats">{mentor.stats.map((s) => <li key={s.label}><strong>{s.value}</strong><span>{s.label}</span></li>)}</ul>
            </div>
          </section>
        )}
      </main>

      <footer className="bp-foot wrap">
        <p>© 2026 theTechMentor · <a href={contact.whatsappUrl}>{contact.whatsappLabel}</a> · <a href="/privacy.html">Privacy</a> · <a href="/terms.html">Terms</a> · <a href="/refund.html">Refunds</a> · SAP and S/4HANA are trademarks of SAP SE; theTechMentor is not affiliated with SAP SE.</p>
      </footer>

      <div className="bp-sticky">
        <a className="btn btn-primary" href="#buy">{course.comingSoon ? t.comingSoon.title : t.buyButton(course.price)}</a>
      </div>
    </div>
  );
}
