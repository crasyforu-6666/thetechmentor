// Webinar slot times. Times in site.ts are India time (UTC+05:30, no daylight saving).
import { webinar as w } from "@/content/site";

const IST_MS = 330 * 60_000;

/** Upcoming session start times (ms since epoch), soonest first; a session already playing counts as upcoming. */
export function upcomingSlots(now = Date.now()): number[] {
  const out: number[] = [];
  const istToday = new Date(now + IST_MS);
  for (let d = 0; d <= w.daysAhead; d++) {
    for (const t of w.timesIST) {
      const [h, m] = t.split(":").map(Number);
      const start = Date.UTC(istToday.getUTCFullYear(), istToday.getUTCMonth(), istToday.getUTCDate() + d, h, m) - IST_MS;
      if (start + w.durationMin * 60_000 > now) out.push(start);
    }
  }
  return out.sort((a, b) => a - b).slice(0, Math.max(3, w.timesIST.length * w.daysAhead));
}

export const fmtSlot = (ms: number) =>
  new Date(ms).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) + " IST";

const gcalDate = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export function roomUrl(origin: string, start: number, name: string, course?: string) {
  return `${origin}/webinar/room?s=${start}${name ? `&n=${encodeURIComponent(name)}` : ""}${course ? `&c=${encodeURIComponent(course)}` : ""}`;
}

export function googleCalendarUrl(start: number, room: string) {
  const end = start + w.durationMin * 60_000;
  const q = new URLSearchParams({ action: "TEMPLATE", text: w.title, dates: `${gcalDate(start)}/${gcalDate(end)}`, details: `Join here: ${room}`, location: room });
  return `https://calendar.google.com/calendar/render?${q}`;
}

export function icsFile(start: number, room: string) {
  const end = start + w.durationMin * 60_000;
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//theTechMentor//Webinar//EN", "BEGIN:VEVENT",
    `UID:webinar-${start}@youronementor.com`, `DTSTAMP:${gcalDate(Date.now())}`, `DTSTART:${gcalDate(start)}`, `DTEND:${gcalDate(end)}`,
    `SUMMARY:${w.title}`, `DESCRIPTION:Join here: ${room}`, `URL:${room}`, `LOCATION:${room}`,
    "BEGIN:VALARM", "TRIGGER:-PT15M", "ACTION:DISPLAY", "DESCRIPTION:Webinar starts in 15 minutes", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");
}
