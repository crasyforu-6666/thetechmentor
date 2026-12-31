"use client";
// Plays the webinar recording in step with the session clock: everyone who joins at the same moment sees the same minute.
// Before the start: countdown. During: the recording from the current minute, no seeking. After: replay for a limited time.

import { useEffect, useRef, useState } from "react";
import { contact, courseBySlug, webinar as w, whatsappLink } from "@/content/site";

type W = Window & { ttmSend?: (p: Record<string, string>) => Promise<boolean> | void; ttmTrack?: (e: string, p: Record<string, string>) => void };
type Phase = "wait" | "live" | "replay" | "over" | "bad";

const DUR = w.durationMin * 60;
const two = (n: number) => String(n).padStart(2, "0");
const clock = (s: number) => {
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return (d ? `${d}d ` : "") + `${two(h)}:${two(m)}:${two(x)}`;
};

export default function Room() {
  const [start, setStart] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [courseSlug, setCourseSlug] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [joined, setJoined] = useState(false);
  const [q, setQ] = useState("");
  const [sent, setSent] = useState(false);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const p = new URLSearchParams(location.search);
    const s = Number(p.get("s"));
    setStart(Number.isFinite(s) && s > 1.7e12 && s < 2.2e12 ? s : NaN);
    setName((p.get("n") || "").slice(0, 40));
    setCourseSlug(p.get("c") || "");
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const offset = start ? Math.floor((now - start) / 1000) : 0; // seconds into the session
  const phase: Phase = start === null ? "wait" : Number.isNaN(start) ? "bad"
    : offset < 0 ? "wait" : offset < DUR ? "live" : offset < DUR + w.replayHours * 3600 ? "replay" : "over";
  const showOffer = phase === "replay" || (phase === "live" && offset >= w.offer.atMinute * 60);
  const hasVideo = Boolean(w.video.src);
  const course = courseBySlug(courseSlug);
  const offerTitle = course ? w.demoOfferTitle(`${course.name} (${course.formatLabel})`) : w.offer.title;
  const offerText = course ? `${course.feat}. ${course.comingSoon ? "" : course.price}`.trim() : w.offer.text;
  const offerHref = course ? course.pageHref + "#buy" : w.offer.href;

  // Bunny Stream sends HLS: Safari plays it natively, other browsers through hls.js (loaded only when needed).
  useEffect(() => {
    const v = video.current;
    if (!v || !joined || w.video.type !== "hls") return;
    if (v.canPlayType("application/vnd.apple.mpegurl")) { v.src = w.video.src; return; }
    let hls: { destroy: () => void } | null = null;
    import("hls.js").then(({ default: Hls }) => {
      if (!Hls.isSupported()) { v.src = w.video.src; return; }
      const h = new Hls({ startPosition: phase === "live" ? offset : 0 });
      h.loadSource(w.video.src);
      h.attachMedia(v);
      hls = h;
    });
    return () => hls?.destroy();
  }, [joined]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the live recording on the session clock (after a pause, a stall or a tab switch).
  useEffect(() => {
    const v = video.current;
    if (!v || !joined || phase !== "live") return;
    if (Math.abs(v.currentTime - offset) > 4) v.currentTime = offset;
    if (v.paused) v.play().catch(() => {});
  }, [joined, phase, offset]);

  useEffect(() => {
    if (joined) try { (window as W).ttmTrack?.("webinar_join", { content_name: w.title, phase }); } catch {}
  }, [joined]); // eslint-disable-line react-hooks/exhaustive-deps

  if (phase === "bad") return <div className="wb-panel"><p>{w.room.badLink}</p><a className="btn btn-primary" href="/webinar">{w.room.nextCta}</a></div>;
  if (start === null) return <div className="wb-panel" />;

  const ask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!q.trim()) return;
    let phone = "";
    try { phone = JSON.parse(localStorage.getItem("ttm_webinar") || "{}").phone || ""; } catch { /* ignore */ }
    try { (window as W).ttmSend?.({ type: "webinar_question", name, phone, message: q.trim().slice(0, 1000), program: `Webinar question — ${w.title}`, status: "Webinar question" }); } catch {}
    setSent(true); setQ("");
  };

  const ytSrc = (from: number, live: boolean) =>
    `https://www.youtube-nocookie.com/embed/${encodeURIComponent(w.video.src)}?autoplay=1&start=${Math.max(0, from)}&rel=0&modestbranding=1&playsinline=1${live ? "&controls=0&disablekb=1" : ""}`;

  return (
    <div className="wb-room">
      <div className="wb-stage">
        {phase === "wait" && (
          <div className="wb-panel">
            <p className="wb-muted">{name ? `Hi ${name}! ` : ""}{w.room.early}</p>
            <p className="wb-muted">{w.room.startsIn}</p>
            <p className="wb-count">{clock(-offset)}</p>
          </div>
        )}

        {phase === "over" && (
          <div className="wb-panel"><p>{w.room.ended}</p><a className="btn btn-primary" href="/webinar">{w.room.nextCta}</a></div>
        )}

        {(phase === "live" || phase === "replay") && (
          <>
            <div className="wb-status">
              {phase === "live" ? <span className="wb-dot">{w.room.playing}</span> : <span className="wb-tag">{w.room.replay}</span>}
              {phase === "live" && <span className="wb-muted">{clock(offset)} / {clock(DUR)}</span>}
            </div>
            <div className="wb-player">
              {!hasVideo ? (
                <div className="wb-panel"><p>{w.room.noVideo}</p></div>
              ) : !joined ? (
                <button type="button" className="wb-join" onClick={() => setJoined(true)}>
                  <span>▶</span><b>{w.room.join}</b><small>{w.room.joinNote}</small>
                </button>
              ) : w.video.type === "youtube" ? (
                <iframe title={w.title} src={ytSrc(phase === "live" ? offset : 0, phase === "live")} allow="autoplay; fullscreen; picture-in-picture" allowFullScreen />
              ) : (
                <video ref={video} src={w.video.type === "mp4" ? w.video.src : undefined} playsInline autoPlay controls={phase === "replay"}
                  onLoadedMetadata={(e) => { if (phase === "live") e.currentTarget.currentTime = offset; }}
                  onEnded={() => setNow(Date.now())} />
              )}
            </div>
            {phase === "replay" && <p className="wb-muted">{w.room.replayNote}</p>}
          </>
        )}

        {showOffer && (
          <div className="wb-offer">
            <div>
              <b>{offerTitle}</b>
              <p>{offerText}</p>
            </div>
            <div className="bp-ctas">
              <a className="btn btn-primary" href={offerHref} target="_blank" rel="noopener noreferrer"
                onClick={() => { try { (window as W).ttmTrack?.("webinar_offer_click", { content_name: offerTitle }); } catch {} }}>{w.offer.cta}</a>
              <a className="btn btn-ghost" href={whatsappLink(w.offer.secondText)} target="_blank" rel="noopener noreferrer">{w.offer.secondCta}</a>
            </div>
          </div>
        )}
      </div>

      {(phase === "live" || phase === "replay" || phase === "wait") && (
        <aside className="wb-ask">
          <p className="bp-form-title">{w.room.askTitle}</p>
          {sent ? <p className="wb-muted">{w.room.askThanks}</p> : null}
          <form onSubmit={ask}>
            <textarea maxLength={1000} rows={4} placeholder={w.room.askPlaceholder} value={q} onChange={(e) => { setQ(e.target.value); setSent(false); }} />
            <button className="btn btn-ghost" type="submit">{w.room.askButton}</button>
          </form>
          <p className="wb-muted wb-small"><a href={contact.whatsappUrl} target="_blank" rel="noopener noreferrer">{contact.whatsappLabel}</a></p>
        </aside>
      )}
    </div>
  );
}
