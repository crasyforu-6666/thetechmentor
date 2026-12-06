import type { Metadata } from "next";
import { brand, contact, notFoundPage as t } from "@/content/site";
import AdSense from "@/components/shared/AdSense";

export const metadata: Metadata = { title: t.title, robots: { index: false, follow: true } };

export default function NotFound() {
  return (
    <main className="nf">
      <AdSense />
      <a href="/" className="nf-brand" aria-label={brand.homeLabel}>
        <img src={brand.logo} alt="" width={40} height={40} />
        <span>{brand.pre}<b>{brand.bold}</b>{brand.post}</span>
      </a>
      <p className="nf-code" aria-hidden="true">{t.code}</p>
      <h1>{t.heading}</h1>
      <p className="nf-text">{t.text}</p>
      <ul className="nf-links">
        {t.links.map((l) => (
          <li key={l.href}><a className="btn btn-ghost" href={l.href}>{l.label}</a></li>
        ))}
      </ul>
      <p className="nf-help">
        {t.helpText}: <a href={contact.whatsappUrl}>{contact.whatsappLabel.replace("WhatsApp ", "")}</a>
      </p>
    </main>
  );
}
