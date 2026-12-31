import type { Metadata } from "next";
import { brand, webinar as w } from "@/content/site";
import Room from "./Room";
import "../../batch/[slug]/batch.css";
import "../webinar.css";

export const metadata: Metadata = { title: `${w.title} | theTechMentor`, robots: { index: false, follow: false } };

export default function RoomPage() {
  return (
    <div className="bp wb">
      <header className="bp-top wrap">
        <a href="/" className="bp-brand" aria-label={brand.homeLabel}>
          <img src={brand.logo} alt="" width={34} height={34} />
          <span>{brand.pre}<b>{brand.bold}</b>{brand.post}</span>
        </a>
        <span className="bp-back">{w.title}</span>
      </header>
      <main className="wrap"><Room /></main>
    </div>
  );
}
