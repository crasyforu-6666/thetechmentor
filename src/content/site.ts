/**
 * Single source of truth for all homepage copy, prices and links.
 * Components must read from here — never hardcode text, prices or URLs.
 */
import jsonLdData from "./jsonld.json";
import batchData from "./batches.json";

export const jsonLd = jsonLdData;

/* ---------- Contact & config ---------- */
export const contact = {
  whatsappNumber: "917848942021",
  whatsappUrl: "https://wa.me/917848942021",
  whatsappLabel: "WhatsApp +91 78489 42021",
  email: "info@youronementor.com",
  emailUrl: "mailto:info@youronementor.com",
  hours: "Mon–Sat, 10 AM – 7 PM IST",
  /** Short link (vercel.json redirect) to the Google review form; also used by the review QR code. */
  reviewUrl: "https://youronementor.com/review",
  reviewLabel: "⭐ Review us on Google",
};

/** Values injected as window.TTM_CONFIG for /tracking.js. Leave "" to keep a feature off. */
export const trackingConfig = {
  LEAD_WEBHOOK_URL: "",
  META_PIXEL_ID: "",
  GA4_ID: "G-PGHCC7DJXE",
  WHATSAPP_NUMBER: contact.whatsappNumber,
  SUPABASE_URL: "https://wvlivgyvuvtjejlxxllv.supabase.co",
  SUPABASE_KEY: "sb_publishable_jJk1Jro0dGCTcf2AcEMkAA_Xx21PAOO",
};

export const links = {
  youtubePlaylist: "https://www.youtube.com/playlist?list=PL71i23QiQd9VSrHTuXQyiOlLsi8NnGbSp",
  linkedin: "https://www.linkedin.com/in/anshuman-behuria-946860130",
  blog: "blog/index.html",
  digitalProducts: "digital-products",
  privacy: "privacy.html",
  terms: "terms.html",
  refund: "refund.html",
  fonts:
    "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap",
  cashfreeSdk: "https://sdk.cashfree.com/js/v3/cashfree.js",
  /** Cashfree checkout API: the Supabase Edge Function `pay` (supabase/functions/pay). */
  payApi: process.env.NEXT_PUBLIC_PAY_API || "https://wvlivgyvuvtjejlxxllv.supabase.co/functions/v1/pay",
};

/** wa.me link with the same encoding as the legacy site (parentheses escaped too). */
export function whatsappLink(text: string): string {
  const enc = encodeURIComponent(text).replace(/\(/g, "%28").replace(/\)/g, "%29");
  return `${contact.whatsappUrl}?text=${enc}`;
}

/* ---------- Meta ---------- */
export const meta = {
  siteUrl: "https://youronementor.com",
  title: "theTechMentor — SAP MM, EWM & S/4HANA Courses Online | Live & Self-Paced",
  description:
    "theTechMentor is an online SAP academy. Learn SAP MM, EWM and S/4HANA with live weekday & weekend batches, 24/7 recorded courses, real practice servers and placement support.",
  canonical: "https://youronementor.com/",
  icon: "/images/logo-mark.svg",
  themeColor: "#1d4ed8",
  og: {
    type: "website" as const,
    url: "https://youronementor.com/",
    title: "theTechMentor — SAP MM, EWM & S/4HANA Courses",
    description: "Live and self-paced SAP courses with practice servers, real projects and placement support.",
    image: "https://youronementor.com/images/og-cover.png",
    imageWidth: 1200,
    imageHeight: 630,
    locale: "en_IN",
    siteName: "theTechMentor",
  },
  twitter: {
    card: "summary_large_image" as const,
    title: "theTechMentor — SAP MM, EWM & S/4HANA Courses",
    description: "Live and self-paced SAP courses with practice servers and placement support.",
    image: "https://youronementor.com/images/og-cover.png",
  },
};

/* ---------- Brand ---------- */
export const brand = {
  logo: "/images/logo-mark.svg",
  homeLabel: "theTechMentor home",
  pre: "the",
  bold: "Tech",
  post: "Mentor",
  name: "theTechMentor",
};

export const skipLink = { label: "Skip to content", href: "#main" };

/** Offers in the scrolling bar at the top of the homepage. Edit this list to change what runs. */
export const announce = {
  label: "Current offers",
  offers: [
    { text: "🔥 SAP S/4HANA server for 3 months at just ₹1,500 (was ₹2,099) — use code S4B · MM, SD, FICO, QM, PM · only 30 seats",
      link: { label: "Grab the offer →", href: "/digital-products.html#sap-practice-server" } },
    { text: "New weekday & weekend live batches enrolling now — limited seats",
      link: { label: "See courses →", href: "#courses" } },
    { text: "Recorded courses from ₹4,999 — add a practice server or live classes at checkout",
      link: { label: "Explore →", href: "#courses" } },
    { text: "Free career counselling with an SAP mentor",
      link: { label: "Talk to a career advisor →", href: "#advisor" } },
  ],
};

export const nav = {
  ariaLabel: "Main",
  searchPlaceholder: "Search SAP courses…",
  searchLabel: "Search courses",
  toggleLabel: "Open menu",
  links: [
    { label: "Courses", href: "#courses" },
    { label: "Digital Products", href: links.digitalProducts },
    { label: "Career paths", href: "#paths" },
    { label: "Blog", href: links.blog },
    { label: "AI Mock Interview", href: "/mock-interview", newTab: true },
    { label: "Log in", href: "/login" },
  ] as { label: string; href: string; newTab?: boolean }[],
  cta: { label: "Free counselling", href: "#enroll-form" },
};

/* ---------- Hero ---------- */
export const hero = {
  eyebrow: "SAP S/4HANA Academy · Online",
  titleLine1: "Learn SAP from practitioners.",
  titleHighlight: "Get job-ready",
  titleRest: " in 90 days.",
  lead:
    "Recorded and live mentored courses in SAP MM, SD, FICO, ABAP, BASIS, EWM, TM and end-to-end Logistics on S/4HANA — with practice servers, project scenarios, interview preparation and placement support.",
  cta: { label: "Explore courses", href: "#courses" },
  popularLabel: "Popular:",
  popular: [
    { label: "SAP MM", href: "#mm-recorded" },
    { label: "SAP FICO", href: "#fico-recorded" },
    { label: "SAP ABAP", href: "#abap-recorded" },
    { label: "SAP EWM", href: "#ewm-recorded" },
    { label: "Live batches", href: "#live", jump: "live" },
  ] as { label: string; href: string; jump?: string }[],
  proof: [
    { strong: "1,000+", text: " SAP learners in our community" },
    { strong: "12+ yrs", text: " SAP project experience" },
    { strong: "Live", text: " S/4HANA practice server" },
  ],
};

/* ---------- Hero batch finder (per-module WhatsApp groups) ---------- */
export type BatchModule = {
  id: string;
  name: string;
  aliases: string[];
  startDate: string;
  time: string;
  mode: string;
  whatsappLink: string;
};
export type BatchData = { defaultWhatsappLink: string; sheetCsvUrl: string; modules: BatchModule[] };

/** Edit src/content/batches.json (or set sheetCsvUrl to a published Google Sheet CSV with the same columns). */
export const batches: BatchData = batchData;

export const batchFinder = {
  title: "Upcoming live batches",
  searchLabel: "Search module",
  searchPlaceholder: "Search module (MM, SD, FICO…)",
  upcomingCount: 7,
  debounceMs: 150,
  deepLinkParam: "module",
  joinLabel: (name: string) => `Join ${name} WhatsApp — Free Demo & Timings`,
  startsToday: "Starts today",
  startsIn: (days: number) => `Starts in ${days} day${days === 1 ? "" : "s"}`,
  comingSoon: "Next batch date coming soon",
  noMatch: "Module not listed — join our general group",
  noMatchButton: "Join general WhatsApp group",
  noUpcoming: "New batch dates coming soon — join our general group",
  generalId: "general",
  generalName: "General",
  trackEvent: "whatsapp_batch_click",
  dateLocale: "en-IN",
};

/** Kinetic ticker band under the hero. */
export const ticker = {
  items: ["SAP MM", "SAP EWM", "SAP FICO", "SAP SD", "SAP ABAP", "SAP BASIS", "SAP TM", "S/4HANA", "Live Batches", "Placement Support"],
  separator: "✦",
};

export const strip = {
  title: "Our learners have moved into SAP roles at",
  companies: ["Accenture", "Capgemini", "Infosys", "Wipro"],
};

/* ---------- Courses ---------- */
export type CourseFormat = "recorded" | "live";
export const formatLabels: Record<CourseFormat, string> = {
  recorded: "Recorded Session",
  live: "Live Mentored Session",
};

/** Prices in INR per format and course. */
export const prices: Record<string, Record<string, number>> = {
  "Recorded Session": { "SAP MM": 4999, "SAP SD": 4999, "SAP FICO": 4999, "SAP ABAP": 4999, "SAP BASIS": 4999, "SAP EWM": 6999, "SAP TM": 6999, "SAP Logistics": 6999 },
  "Live Mentored Session": { "SAP MM": 29999, "SAP SD": 34999, "SAP ABAP": 29999, "SAP FICO": 34999, "SAP BASIS": 34999, "SAP EWM": 34999, "SAP TM": 34999, "SAP Logistics": 34999 },
};
export const inr = (n: number) => "₹" + n.toLocaleString("en-IN");
export const priceFor = (course: string, format: string) => prices[format]?.[course] ?? null;
/** Recorded courses on sale now; every other recorded course shows "Coming soon" and cannot be bought. Live courses are all on sale. */
export const recordedAvailable = ["mm", "ewm"];
export const comingSoonLabel = "Coming soon";

type Module = {
  key: string;
  short: string;
  name: string;
  cats: string;
  tags: string;
  skills: string;
  hours: string;
  recordedBadge?: string;
};

const modules: Module[] = [
  { key: "mm", short: "SAP MM", name: "SAP MM (Materials Management)", cats: "functional supply", tags: "materials management procurement purchasing p2p migo miro obyc split valuation inventory sap mm", skills: "Procure-to-Pay (P2P), MIGO, MIRO, OBYC, split valuation, FI/SD integration", hours: "35+ hours HD video" },
  { key: "sd", short: "SAP SD", name: "SAP SD (Sales & Distribution)", cats: "functional supply", tags: "sales distribution o2c order to cash pricing condition technique billing vkoa credit sap sd", skills: "Order-to-Cash (O2C), pricing procedure, condition technique, billing, VKOA, credit management", hours: "35+ hours HD video" },
  { key: "fico", short: "SAP FICO", name: "SAP FICO (Finance & Controlling)", cats: "functional", tags: "finance controlling fi co acdoca universal journal general ledger gl ap ar asset accounting cost center profit center sap fico", skills: "Universal Journal (ACDOCA), General Ledger, AP/AR, Asset Accounting, cost center & profit center accounting", hours: "40+ hours HD video" },
  { key: "abap", short: "SAP ABAP", name: "SAP ABAP (Advanced Business Application Programming)", cats: "technical", tags: "abap developer programming hana cds amdp odata fiori enhancements badi reports smartforms technical sap abap", skills: "ABAP on HANA, CDS views, AMDP, OData services, enhancements, reports & SmartForms", hours: "40+ hours HD video" },
  { key: "basis", short: "SAP BASIS", name: "SAP BASIS (System Administration)", cats: "technical", tags: "basis administration admin hana database security roles stms transport kernel upgrade technical sap basis", skills: "S/4HANA architecture, HANA DB administration, user & role security, transport management (STMS), kernel upgrades", hours: "35+ hours HD video" },
  { key: "ewm", short: "SAP EWM", name: "SAP EWM (Extended Warehouse Management)", cats: "functional supply", tags: "extended warehouse management ewm inbound outbound wave rf slotting posc losc yard sap ewm", skills: "Inbound/outbound processing, wave management, RF framework, slotting, POSC/LOSC, yard management", hours: "40+ hours HD video", recordedBadge: "Specialized" },
  { key: "tm", short: "SAP TM", name: "SAP TM (Transportation Management)", cats: "functional supply", tags: "transportation management tm freight order carrier selection charge calculation shipper lsp logistics sap tm", skills: "Freight order management, carrier selection, charge calculation, shipper/LSP scenarios, S/4HANA embedded TM", hours: "40+ hours HD video", recordedBadge: "Specialized" },
  { key: "logistics", short: "SAP Logistics", name: "SAP Logistics (End-to-End Supply Chain)", cats: "supply functional", tags: "logistics supply chain end to end mm sd ewm tm integrated procurement fulfilment warehouse sap logistics", skills: "Integrated MM + SD + EWM + TM workflows across procurement, order fulfilment and warehouse execution", hours: "45+ hours HD video", recordedBadge: "Complete Suite" },
];

export type Course = {
  id: string;
  format: CourseFormat;
  cats: string;
  tags: string;
  image: string;
  short: string;
  name: string;
  formatLabel: string;
  formatTag: string;
  badge?: string;
  skills: string;
  meta: string[];
  feat: string;
  price: string;
  priceNote: string;
  amount: number;
  /** Shown but not for sale yet (recorded courses other than recordedAvailable). */
  comingSoon: boolean;
  /** Shareable course detail page, e.g. /course/sap-mm-live */
  slug: string;
  pageHref: string;
  enrollHref: string;
};

const formatDetails = {
  recorded: {
    tag: "Recorded",
    meta: (m: Module) => ["SAP standard classes", m.hours, "Self-paced"],
    feat: "Recorded SAP standard classes · watch anytime, any device",
    priceNote: "one-time",
  },
  live: {
    tag: "Live · Weekday & Weekend",
    meta: () => ["Weekday & weekend batches", "3-month S/4HANA server", "EMI available"],
    feat: "Standard classes · Project classes · Integrated AI classes · Class recordings",
    priceNote: "EMI available",
  },
};

function buildCourses(format: CourseFormat): Course[] {
  const d = formatDetails[format];
  const label = formatLabels[format];
  return modules.map((m) => ({
    id: `${m.key}-${format}`,
    slug: `sap-${m.key}-${format}`,
    pageHref: `/course/sap-${m.key}-${format}`,
    amount: priceFor(m.short, label) ?? 0,
    comingSoon: format === "recorded" && !recordedAvailable.includes(m.key),
    format,
    cats: m.cats,
    tags: `${m.tags} ${format}`,
    image: `/images/courses/${m.key}.svg`,
    short: m.short,
    name: m.name,
    formatLabel: label,
    formatTag: d.tag,
    badge: format === "recorded" ? m.recordedBadge : undefined,
    skills: m.skills,
    meta: d.meta(m),
    feat: d.feat,
    price: inr(priceFor(m.short, label) ?? 0),
    priceNote: d.priceNote,
    enrollHref: `/course/sap-${m.key}-${format}`,
  }));
}

export const catalog = {
  eyebrow: "Course catalog",
  title: "Explore SAP S/4HANA courses",
  sub: "8 SAP modules, each available as 24/7 recorded classes or live mentored weekday & weekend batches.",
  filtersLabel: "Filter courses",
  filters: [
    { key: "all", label: "All" },
    { key: "recorded", label: "Recorded Sessions" },
    { key: "live", label: "Live Mentored" },
    { key: "functional", label: "Functional" },
    { key: "technical", label: "Technical" },
    { key: "supply", label: "Supply Chain" },
  ],
  providerPrefix: "theTechMentor · ",
  skillsLabel: "Skills:",
  enrollLabel: "Enroll now",
  advisorLabel: "Ask an advisor",
  advisorHref: "#enroll-form",
  noResults: "No course matches that search.",
  resetLabel: "Show all courses",
  sections: [
    {
      id: "recorded" as CourseFormat,
      title: "Recorded Sessions — Self-Paced Mastery",
      sub: "Learn on your own schedule with HD recorded classes, configuration workbooks, and lifetime access.",
      price: "SAP MM ₹4,999 · SAP EWM ₹6,999 · more coming soon",
      courses: buildCourses("recorded"),
    },
    {
      id: "live" as CourseFormat,
      title: "Live Mentored Sessions — Weekday & Weekend Batches",
      sub: "Instructor-led live classes in weekday and weekend batches, with 24/7 S/4HANA practice server access, real-time project scenarios, and mock interviews.",
      price: "₹29,999 MM, ABAP · ₹34,999 SD, FICO, BASIS, EWM, TM & Logistics",
      courses: buildCourses("live"),
    },
  ],
};

/** Next live batch start (shown as "Starts {date}" for Live Mentored Sessions). */
export const liveBatch = { startDate: "2026-11-28", startLabel: "28 Nov 2026", startsPrefix: "Starts " };

export const filterKeys = ["recorded", "live", "functional", "technical", "supply"];

/* ---------- Stats / Why ---------- */
export const stats = [
  { value: "1,000+", label: "Community learners" },
  { value: "12+ yrs", label: "SAP implementation experience" },
  { value: "20+", label: "Full-cycle S/4HANA projects" },
  { value: "24/7", label: "Practice server access" },
];

export const why = {
  eyebrow: "Why theTechMentor",
  title: "Built for real SAP jobs, not just certificates",
  items: [
    { icon: "🖥️", title: "Live S/4HANA servers", text: "Practise every configuration and transaction yourself on a real system — not just slides." },
    { icon: "🏗️", title: "Project-based learning", text: "Implementation and support scenarios, ticket resolution and a capstone project you can talk about in interviews." },
    { icon: "👨‍🏫", title: "Taught by practitioners", text: "Mentors who have delivered MM and EWM implementations across manufacturing, retail and 3PL." },
    { icon: "🎯", title: "Interview preparation", text: "Mock interviews, scenario questions and resume reviews for consultant and analyst roles." },
    { icon: "📅", title: "Weekday & weekend batches", text: "Choose a live batch that fits your job — weekday or weekend — with recordings within 24 hours. Recorded courses are available 24/7." },
    { icon: "🤝", title: "Placement support", text: "Resume and LinkedIn optimisation, referrals and interview guidance. We support you — we don't promise jobs." },
  ],
};

/* ---------- Career paths ---------- */
export const paths = {
  eyebrow: "Career paths",
  title: "Pick the role you want. We'll map the route.",
  items: [
    { tag: "For logistics & procurement professionals", title: "SAP MM Consultant", steps: ["SAP basics & MM master data", "Procure-to-pay on S/4HANA", "Inventory, valuation & OBYC", "Projects + interview prep"], cta: { label: "View MM courses", href: "#mm-live" }, featured: false },
    { tag: "For warehouse & supply chain roles", title: "SAP EWM Consultant", steps: ["Warehouse structure & master data", "Inbound, outbound & waves", "RF framework & automation", "Embedded EWM capstone"], cta: { label: "View EWM courses", href: "#ewm-live" }, featured: true },
    { tag: "For IT support & career switchers", title: "SAP Logistics Consultant (MM + EWM)", steps: ["MM foundation", "EWM on top of MM", "End-to-end integration", "Placement support"], cta: { label: "View Logistics course", href: "#logistics-live" }, featured: false },
  ],
};

/* ---------- Curriculum ---------- */
export const curriculum = {
  eyebrow: "Curriculum",
  title: "What you'll master",
  sub: "A week-by-week plan from fundamentals to a capstone project. Every live batch includes recordings and practice server access.",
  tabs: [
    {
      key: "mm",
      label: "SAP MM",
      weeks: [
        ["Week 1", "SAP overview, organisational structure, MM master data"],
        ["Week 2", "Procurement cycle: requisition, RFQ, quotation, PO"],
        ["Week 3", "Goods receipt, invoice verification, account determination"],
        ["Week 4", "Inventory management, reservations, transfer postings"],
        ["Week 5", "Special procurement: subcontracting, consignment"],
        ["Week 6", "Integration, reporting and capstone implementation project"],
      ],
    },
    {
      key: "ewm",
      label: "SAP EWM",
      weeks: [
        ["Week 1–2", "EWM architecture, warehouse structure, master data"],
        ["Week 3", "Inbound: ASN, goods receipt, putaway strategies"],
        ["Week 4", "Outbound: waves, picking, packing, goods issue"],
        ["Week 5", "Internal processes: replenishment, rearrangement, physical inventory"],
        ["Week 6", "RF devices, production supply, quality inspection"],
        ["Week 7–8", "TM integration, monitoring and capstone warehouse project"],
      ],
    },
  ],
};

/* ---------- Formats ---------- */
export const formats = {
  eyebrow: "Learning formats",
  title: "Choose how you want to learn",
  items: [
    {
      title: "Recorded Sessions",
      price: "Starting at ₹4,999",
      split: "SAP MM ₹4,999 | SAP EWM ₹6,999 | more coming soon",
      points: ["SAP standard classes, recorded in HD (35–45+ hours)", "Self-paced — watch anytime, any device"],
      cta: { label: "Browse recorded courses", href: "#recorded", jump: "recorded" },
      featured: false,
      ribbon: "",
    },
    {
      title: "Live Mentored Sessions",
      price: "Starting at ₹29,999",
      split: "₹29,999 MM, ABAP | ₹34,999 SD, FICO, BASIS, EWM, TM & Logistics",
      points: ["Live classes in weekday or weekend batches + recordings within 24 hours", "SAP standard classes + project classes", "Integrated AI classes", "3 months S/4HANA practice server access", "Resume & LinkedIn review + mock interviews", "EMI available"],
      cta: { label: "See live batches", href: "#live", jump: "live" },
      featured: true,
      ribbon: "Most popular",
    },
  ],
};

/* ---------- Outcomes ---------- */
export const outcomes = {
  eyebrow: "Learner outcomes",
  title: "Career transitions our learners made",
  beforeLabel: "Before",
  afterLabel: "After",
  arrow: "→",
  items: [
    { company: "Accenture", before: "Mechanical Engineer", after: "SAP MM Consultant", quote: "“The S/4HANA sandbox practice and P2P scenarios made all the difference in my interviews.”" },
    { company: "Capgemini", before: "Warehouse Executive", after: "SAP EWM Analyst", quote: "“Embedded EWM and the RF framework sessions were exactly what interviewers asked about.”" },
    { company: "Wipro", before: "L1 IT Support", after: "SAP MM/EWM Consultant", quote: "“The resume rewrite and mock interviews were crucial for my switch to functional consulting.”" },
    { company: "Infosys", before: "Supply Chain Trainee", after: "Associate SAP Consultant", quote: "“Project documentation and hands-on inventory configuration helped me clear my first attempt.”" },
  ],
  fineprint: "Individual results vary. We provide placement support, not job guarantees.",
};

/* ---------- Mentor ---------- */
export const mentor = {
  photo: "/images/anshuman-behuria-cutout.webp",
  photoWidth: 848,
  photoHeight: 900,
  photoAlt: "Anshuman Behuria, SAP community mentor at theTechMentor",
  eyebrow: "Meet the mentor",
  greeting: "Hello, I'm",
  firstName: "Anshuman",
  lastName: "Behuria",
  name: "Anshuman Behuria",
  roleLead: "SAP MM & EWM",
  roleFocus: "Community Mentor",
  role: "SAP MM & EWM Community Mentor, theTechMentor",
  bio: "Anshuman brings hands-on SAP MM and EWM experience across manufacturing, retail and 3PL — from greenfield S/4HANA rollouts to brownfield migrations — and mentors the theTechMentor community, sharing real-project know-how with 1,000+ SAP learners.",
  /** Same bio, split so key phrases can be highlighted. */
  bioParts: [
    { text: "Anshuman brings hands-on " },
    { text: "SAP MM and EWM experience", hl: true },
    { text: " across manufacturing, retail and 3PL — from greenfield S/4HANA rollouts to brownfield migrations — and mentors the theTechMentor community, sharing real-project know-how with " },
    { text: "1,000+ SAP learners", hl: true },
    { text: "." },
  ] as { text: string; hl?: boolean }[],
  stats: [
    { value: "12+ yrs", label: "SAP experience" },
    { value: "1,000+", label: "Community learners" },
    { value: "S/4HANA", label: "Hands-on experience" },
  ],
  ticks: ["SAP certified — MM & EWM (S/4HANA)", "Hands-on S/4HANA project experience", "6,900+ LinkedIn followers"],
  cta: { label: "View LinkedIn profile ↗", href: links.linkedin },
};

/* ---------- Blog ---------- */
export const blog = {
  eyebrow: "Free learning hub",
  title: "Free SAP guides & interview prep",
  sub: "New in-depth articles every day, plus a free 40+ lesson video playlist.",
  playlistCta: { label: "▶ Free video playlist", href: links.youtubePlaylist },
  allCta: { label: "All articles", href: links.blog },
  byPrefix: "By ",
  author: "Anshuman Behuria",
  minRead: " min read",
  readLabel: "Read article & join Q&A →",
  posts: [
    { slug: "sap-s4hana-system-architecture-basis-beginners", badge: "SAP BASIS TUTORIAL", tone: "teal", title: "SAP S/4HANA System Architecture Explained for BASIS Beginners", minutes: 10, date: "2026-11-15", dateLabel: "Nov 15, 2026" },
    { slug: "sap-sd-organisational-structure-s4hana-guide", badge: "SAP SD TUTORIAL", tone: "blue", title: "Mastering SAP SD Organisational Structure in S/4HANA for Logistics Consultants", minutes: 13, date: "2026-11-15", dateLabel: "Nov 15, 2026" },
    { slug: "abap-on-hana-code-pushdown-examples", badge: "SAP ABAP TUTORIAL", tone: "teal", title: "Mastering ABAP on HANA: Code Pushdown Techniques with Practical Examples", minutes: 11, date: "2026-11-14", dateLabel: "Nov 14, 2026" },
    { slug: "sap-ewm-warehouse-structure-storage-types-sections-bins", badge: "SAP EWM TUTORIAL", tone: "teal", title: "Mastering the SAP EWM Warehouse Structure: Storage Types, Sections, and Bins", minutes: 13, date: "2026-11-14", dateLabel: "Nov 14, 2026" },
    { slug: "sap-fico-organisational-structure-s4hana-guide", badge: "SAP FICO TUTORIAL", tone: "blue", title: "Mastering SAP FICO Organisational Structure in S/4HANA: Company Code, Controlling Area, and Chart of Accounts", minutes: 13, date: "2026-11-13", dateLabel: "Nov 13, 2026" },
    { slug: "material-master-views-s4hana-field-by-field-guide", badge: "SAP MM TUTORIAL", tone: "teal", title: "Mastering Material Master Views in S/4HANA: A Field-by-Field Deep Dive for MM & EWM Consultants", minutes: 10, date: "2026-11-13", dateLabel: "Nov 13, 2026" },
    { slug: "sap-mm-organisational-structure-s4hana", badge: "SAP MM TUTORIAL", tone: "teal", title: "Mastering SAP MM Organisational Structure in S/4HANA: Company Code, Plant, Storage Location, & Purchasing Org", minutes: 12, date: "2026-11-12", dateLabel: "Nov 12, 2026" },
    { slug: "sap-ewm-yard-management-tu-dock-door-check-in-guide", badge: "SAP EWM TUTORIAL", tone: "teal", title: "SAP EWM Yard Management: Transportation Unit, Dock Door, and Check-In Guide", minutes: 12, date: "2026-11-11", dateLabel: "Nov 11, 2026" },
    { slug: "sap-mm-subcontracting-process-s4hana-special-stock-o", badge: "SAP MM TUTORIAL", tone: "teal", title: "Mastering the SAP MM Subcontracting Process in S/4HANA: Special Stock 'O' Lifecycle", minutes: 14, date: "2026-11-08", dateLabel: "Nov 08, 2026" },
    { slug: "sap-ewm-slotting-rearrangement-optimization", badge: "SAP EWM TUTORIAL", tone: "teal", title: "SAP EWM Slotting and Rearrangement: Master Warehouse Optimization", minutes: 9, date: "2026-11-08", dateLabel: "Nov 08, 2026" },
    { slug: "sap-mm-batch-management-s4hana-configuration", badge: "SAP MM TUTORIAL", tone: "teal", title: "SAP MM Batch Management and Batch Determination in S/4HANA: A Masterclass", minutes: 11, date: "2026-11-07", dateLabel: "Nov 07, 2026" },
    { slug: "sap-s4hana-o2c-process-fi-vkoa", badge: "SAP SD TUTORIAL", tone: "blue", title: "SAP S/4HANA Order-to-Cash (O2C) Process Flow: Deep Dive into FI Integration & VKOA", minutes: 14, date: "2026-11-07", dateLabel: "Nov 07, 2026" },
  ],
};

/* ---------- Advisor / lead form ---------- */
export const advisor = {
  eyebrow: "Free career counselling",
  title: "Not sure which course is right for you?",
  sub: "Answer three quick questions and get a free 15-minute call with a theTechMentor career advisor. We'll recommend the right course, batch and budget for your background.",
  ticks: ["Personal learning roadmap", "Batch dates, fees and EMI options", "Instant access to our free video library"],
  contactWhatsapp: `💬 ${contact.whatsappLabel}`,
  contactEmail: `✉️ ${contact.email}`,
  form: {
    title: "Book your free counselling call",
    courseLabel: "Course *",
    coursePlaceholder: "Select course",
    courseOptions: ["SAP MM", "SAP SD", "SAP FICO", "SAP ABAP", "SAP BASIS", "SAP EWM", "SAP TM", "SAP Logistics", "Not sure yet"],
    formatLabel: "Format *",
    formatPlaceholder: "Select format",
    formatOptions: ["Recorded Session", "Live Mentored Session", "Not sure yet"],
    liveNote: " · EMI available",
    recordedNote: " · one-time, lifetime access",
    nameLabel: "Full name *",
    namePlaceholder: "Your name",
    phoneLabel: "Phone / WhatsApp *",
    phonePlaceholder: "+91 98765 43210",
    submit: "Get my free roadmap",
    fineprint: `We reply within 4 working hours · ${contact.hours}`,
    defaultProgram: "Free counselling call",
    defaultName: "Applicant",
  },
  success: {
    title: "🎉 Candidate Pre-Qualified!",
    text: (name: string) =>
      `Congratulations ${name}! Based on your experience and commitment, your application is approved for a 15-minute Strategy Call with Anshuman Behuria.`,
    cta: {
      label: "Confirm Strategy Call Slot on WhatsApp ↗",
      href: whatsappLink("Hi Anshuman, my application is approved. I want to schedule my 15-min strategy call."),
    },
    unlockLabel: "Curriculum Playlist Unlocked:",
    unlockLink: { label: "Access 40+ Module Video Library ↗", href: links.youtubePlaylist },
  },
};

/* ---------- FAQ ---------- */
export const faq = {
  eyebrow: "FAQ",
  title: "Frequently asked questions",
  items: [
    { q: "Do I need prior SAP experience?", a: "No. A basic understanding of ERP or supply chain helps, but we start from fundamentals. IT and logistics professionals with 0–2 years of SAP exposure do well in our batches." },
    { q: "Which SAP version do you teach?", a: "SAP S/4HANA, with a focus on embedded EWM and modern MM processes. We point out ECC differences where relevant." },
    { q: "Are classes live or recorded?", a: "Both. Live mentored courses run in weekday and weekend batches, with recordings within 24 hours. Recorded courses are available 24/7 with lifetime access, on any device." },
    { q: "Do you provide placement assistance?", a: "Yes — resume review, LinkedIn optimisation, referral network access and mock interviews. Placement is strongly supported but not guaranteed." },
    { q: "Will I get a certificate?", a: "Yes, a theTechMentor certificate of completion. It is not an official SAP SE certification; we guide you on SAP's own certification exams if you want one." },
    { q: "Can I pay in instalments?", a: "Yes. EMI and corporate billing are available for live batches and mentorship — ask your advisor after booking a counselling call." },
    {
      q: "What is your refund policy?",
      a: "Our courses are digital products, so all sales are final and no refunds are offered once you enrol. Please watch the free playlist or book a free counselling call before buying. Details are in our ",
      link: { label: "refund policy", href: links.refund },
      after: ".",
    },
  ] as { q: string; a: string; link?: { label: string; href: string }; after?: string }[],
};

/* ---------- Closing CTA ---------- */
export const ctaBand = {
  title: "Start your SAP career with theTechMentor",
  text: "Join the next weekday or weekend batch, or start a recorded course today.",
  primary: { label: "Explore courses", href: "#courses" },
  secondary: { label: "Free counselling", href: "#advisor" },
};

/* ---------- Footer ---------- */
export const footer = {
  tagline: "Online SAP S/4HANA academy for logistics, procurement and warehouse careers.",
  columns: [
    {
      title: "Courses",
      links: [
        { label: "Recorded Sessions", href: "#recorded", jump: "recorded" },
        { label: "Live Mentored Sessions", href: "#live", jump: "live" },
        { label: "Functional", href: "#courses", jump: "functional" },
        { label: "Technical", href: "#courses", jump: "technical" },
        { label: "Supply Chain", href: "#courses", jump: "supply" },
      ],
    },
    {
      title: "Resources",
      links: [
        { label: "Digital Products", href: links.digitalProducts },
        { label: "Blog", href: links.blog },
        { label: "Free videos", href: links.youtubePlaylist, external: true },
        { label: "FAQ", href: "#faq" },
        { label: "Free counselling", href: "#advisor" },
      ],
    },
    {
      title: "Contact",
      links: [
        { label: contact.email, href: contact.emailUrl },
        { label: contact.whatsappLabel, href: contact.whatsappUrl, external: true },
        { label: contact.hours },
        { label: contact.reviewLabel, href: contact.reviewUrl, external: true },
      ],
    },
    {
      title: "Legal",
      links: [
        { label: "Privacy policy", href: links.privacy },
        { label: "Terms", href: links.terms },
        { label: "Refunds", href: links.refund },
        { label: "Cookie settings", href: "/privacy.html#cookies" },
      ],
    },
  ] as { title: string; links: { label: string; href?: string; jump?: string; external?: boolean }[] }[],
  copyright: "© 2026 theTechMentor. SAP and S/4HANA are trademarks of SAP SE; theTechMentor is not affiliated with SAP SE.",
  wordmark: "/images/footer-wordmark.webp?v=3",
};

export const stickyBar = {
  primary: { label: "Explore courses", href: "#courses" },
  secondary: { label: "Free counselling", href: "#enroll-form" },
};

/* ---------- Private analytics dashboard (/admin) ---------- */
export const admin = {
  title: "Dashboard · theTechMentor",
  tagline: "Everything you need to run your academy smoothly",
  loginTitle: "theTechMentor dashboard",
  loginSub: "Enter the admin password to view your analytics.",
  passwordLabel: "Admin password",
  loginButton: "Open dashboard",
  wrongPassword: "Wrong password — try again.",
  logout: "Log out",
  refresh: "Refresh",
  rangeLabel: "In the last 30 days",
  updated: (secs: number) => (secs < 60 ? `${secs} secs ago` : `${Math.floor(secs / 60)} min ago`),
  nav: [
    { id: "home", label: "Home", icon: "🏠" },
    { id: "traffic", label: "Traffic", icon: "📈" },
    { id: "signups", label: "Sign Ups", icon: "👤" },
    { id: "products", label: "Digital Products", icon: "📘" },
    { id: "pages", label: "Top Pages", icon: "📄" },
    { id: "payments", label: "Payments", icon: "💳" },
    { id: "setup", label: "Settings", icon: "⚙️" },
  ],
  cards: {
    visitors: "Visitors",
    signups: "Sign Ups",
    paidUsers: "Paid Users",
    revenue: "Total Revenue",
  },
  sections: {
    traffic: "Visitors per day",
    sources: "Where visitors come from",
    signups: "Sign-ups by type",
    modules: "WhatsApp batch joins by module",
    products: "Digital products",
    pages: "Top pages",
    payments: "Recent payments (Cashfree)",
  },
  eventLabels: {
    lead: "Counselling form submitted",
    whatsapp_batch_click: "Joined a WhatsApp batch group",
    purchase: "Payments (purchase)",
    begin_checkout: "Checkout opened",
    product_page_view: "Product page views",
    free_document_open: "Free PDF / doc opened",
    share_click: "Share button clicks",
  } as Record<string, string>,
  sessionsLabel: "Sessions",
  pageViewsLabel: "Page views",
  usersLabel: "Users",
  viewsLabel: "Views",
  countLabel: "Count",
  noData: "No data yet for this period.",
  modulesHint: "To see the module split, register \"module_name\" as a custom dimension in GA4 (Admin → Custom definitions → Create custom dimension, scope Event, parameter module_name).",
  paymentsHint: "Verified Cashfree payments appear under Leads as type \"sale\". Revenue here comes from purchase events in Google Analytics.",
  sourceLabel: (fromCashfree: boolean) => (fromCashfree ? "Verified by Cashfree" : "From Google Analytics"),
  setupTitle: "Connect Google Analytics",
  setupIntro: "The dashboard reads your Google Analytics data on the server, so nothing private is exposed in the browser. One-time setup (about 10 minutes):",
  setupSteps: [
    "Google Cloud Console (console.cloud.google.com) → create a project → APIs & Services → Library → enable \"Google Analytics Data API\".",
    "IAM & Admin → Service Accounts → Create service account → open it → Keys → Add key → JSON. A .json file downloads.",
    "Google Analytics → Admin → Property access management → + → add the service account's email (…@….iam.gserviceaccount.com) as Viewer.",
    "Google Analytics → Admin → Property details → copy the numeric Property ID (not the G- ID).",
    "Vercel → your project → Settings → Environment Variables → add GA4_PROPERTY_ID (the number) and GA_SERVICE_ACCOUNT_JSON (paste the whole .json file content). Then redeploy.",
  ],
  missingLabel: "Still missing:",
  gaErrorTitle: "Google Analytics returned an error",
  passwordMissing: "Set ADMIN_PASSWORD in Vercel → Settings → Environment Variables, then redeploy.",
};

/* ---------- Ad landing pages: /batch/<slug> (one per live batch we advertise) ---------- */
export const batchPages = {
  slugs: { "sap-mm": "mm", "sap-basis": "basis", "sap-fico": "fico", "sap-sd": "sd" } as Record<string, string>,
  backLabel: "← All courses",
  eyebrow: "Live mentored batch · Online",
  startsLabel: "Starts",
  timingLabel: "Timing",
  modeLabel: "Mode",
  feeLabel: "Course fee",
  emiNote: "EMI available",
  seatsNote: "Small batch — maximum 8 seats so every learner gets attention",
  demoCta: "Join the FREE demo class →",
  demoNote: "Join the WhatsApp group to get the demo link and timings. No payment needed to attend the demo.",
  askCta: "Ask a question on WhatsApp",
  askText: (name: string) => `Hi, I saw the ${name} live batch. I have a question.`,
  learnTitle: "What you'll learn",
  includesTitle: "Every live batch includes",
  includes: [
    "Live instructor-led classes + recordings within 24 hours",
    "3 months of 24/7 S/4HANA practice server access",
    "Real project scenarios and a capstone project",
    "Resume & LinkedIn review + mock interviews",
    "Placement support (we support you — we don't promise jobs)",
    "Certificate of completion",
  ],
  mentorTitle: "Your mentor",
  faqTitle: "Quick answers",
  faqs: [
    { q: "Do I need prior SAP experience?", a: "No. We start from fundamentals. IT, finance, logistics and supply chain professionals with 0–2 years of SAP exposure do well." },
    { q: "What happens in the free demo?", a: "A 45-minute live session where you see how classes run, the practice server and the syllabus, and can ask questions. You decide after the demo." },
    { q: "Will I get recordings?", a: "Yes, every live class is recorded and shared within 24 hours." },
  ],
  topics: {
    mm: ["SAP overview, organisational structure & MM master data", "Procure-to-Pay: PR, RFQ, PO, goods receipt, invoice verification (MIGO, MIRO)", "Inventory management, reservations & transfer postings", "Account determination (OBYC) & split valuation", "Special procurement: subcontracting & consignment", "Integration with FI/SD + capstone implementation project"],
    basis: ["S/4HANA system architecture & landscape", "HANA database administration basics", "User & role administration (SU01, PFCG) and security", "Transport management (STMS) & client administration", "System monitoring, backups & troubleshooting", "Kernel upgrades & real support scenarios"],
    fico: ["Enterprise structure: company code, controlling area, chart of accounts", "Universal Journal (ACDOCA) & General Ledger", "Accounts payable & accounts receivable", "Asset accounting", "Cost center & profit center accounting", "Integration with MM/SD + month-end close scenarios"],
    sd: ["SD organisational structure & master data", "Order-to-Cash: inquiry, quotation, sales order, delivery, billing", "Pricing procedure & condition technique", "Credit management & output determination", "Revenue account determination (VKOA) & FI integration", "Real project scenarios + capstone"],
  } as Record<string, string[]>,
};

/* ---------- Course detail pages: /course/sap-<module>-<live|recorded> (shareable, with Buy now) ---------- */
export const coursePages = {
  comingSoon: {
    title: "Coming soon",
    note: "This recorded course is being prepared and is not on sale yet. Message us on WhatsApp to be told when it launches, or join the live batch now.",
    notifyCta: "Notify me on WhatsApp",
    notifyText: (name: string) => `Hi, please tell me when the ${name} recorded course is available.`,
    liveCta: "See the live course",
  },
  backLabel: "← All courses",
  eyebrow: { live: "Live mentored course · Online", recorded: "Recorded course · Self-paced" },
  durationLabel: "Duration",
  timingLabel: "Class timing",
  modeLabel: "Mode",
  feeLabel: "Course fee",
  live: {
    duration: "About 2.5 months",
    mode: "Live online (Mon–Fri)",
    timingFallback: "Morning & evening batches — confirm your slot on WhatsApp",
    offeringsTitle: "What you get",
    offerings: [
      { icon: "📘", title: "SAP standard classes", text: "45+ hours of live instructor-led classes covering the full standard SAP module, step by step on the system." },
      { icon: "🏗️", title: "Project classes", text: "10+ hours of real end-to-end implementation project work: business scenarios, configuration, testing and documentation." },
      { icon: "🖥️", title: "3 months S/4HANA server", text: "24/7 access to an SAP S/4HANA practice server for 3 months, so you practise every class yourself." },
      { icon: "🤖", title: "Integrated AI classes", text: "5+ hours on AI in SAP: SAP Joule, and using AI tools for configuration notes, test scripts and interview preparation." },
    ],
    alsoTitle: "Also included",
    also: ["Recording of every live class within 24 hours", "Resume & LinkedIn review + mock interviews", "Certificate of completion"],
  },
  recorded: {
    mode: "Recorded videos",
    timing: "Anytime — self-paced",
    offeringsTitle: "What you get",
    offeringTitle: "SAP standard classes (recorded)",
    offeringText: (hours: string) => `${hours} of recorded SAP standard classes covering the full module, step by step. Watch at your own pace.`,
  },
  learnTitle: "What you'll learn",
  buyTitle: "Buy this course",
  buyNote: "Pay securely with UPI, card, net banking or wallet via Cashfree.",
  nameLabel: "Full name",
  emailLabel: "Email",
  phoneLabel: "WhatsApp number",
  buyButton: (price: string) => `Buy now · ${price}`,
  opening: "Opening secure payment…",
  payFailed: "Payment didn't go through. No money was taken — please try again.",
  afterPay: {
    live: "After payment you'll be taken to WhatsApp to get your class link and recording link.",
    recorded: "After payment you'll be taken to WhatsApp to get your recording link.",
  },
  askCta: "Have a question? Ask on WhatsApp",
  askText: (name: string) => `Hi, I have a question about the ${name} course.`,
  shareLabel: "Share course",
  copied: "Link copied!",
  shareText: (name: string) => `Check out the ${name} course at theTechMentor`,
  /** Optional add-ons shown at checkout on every recorded course. Server options are either/or. */
  addonsTitle: "Add to your course (optional)",
  addons: [
    { id: "server1", group: "server", label: "S/4HANA practice server — 1 month", short: "S/4HANA server (1 month)", price: 900, ask: "server access details" },
    { id: "server3", group: "server", label: "S/4HANA practice server — 3 months", short: "S/4HANA server (3 months)", price: 1800, ask: "server access details" },
    { id: "live", group: "live", label: "Real-time live classes", short: "Real-time live classes", price: 3500, ask: "live class link" },
  ],
  bundleLabel: "Bundle total",
  basePriceLabel: "Recorded course",
  waAfterPay: (course: string, format: "live" | "recorded", pid: string, name: string, amount: number, extras: { short: string; ask: string }[] = []) =>
    `Hi Anshuman, I have paid ₹${amount.toLocaleString("en-IN")} for ${course} (${format === "live" ? "Live Mentored" : "Recorded"})` +
    extras.map((x) => ` + ${x.short}`).join("") +
    `. Payment ID: ${pid}. Name: ${name}. ` +
    (format === "live"
      ? "Please share the class link and recording link."
      : `Please share the recording link${[...new Set(extras.map((x) => x.ask))].map((a) => `, ${a}`).join("")}.`),
};

/* ---------- 404 page ---------- */
export const notFoundPage = {
  title: "Page not found | theTechMentor",
  code: "404",
  heading: "This page took a wrong turn",
  text: "The link may be old or mistyped. Here are the places most people are looking for:",
  links: [
    { label: "Home", href: "/" },
    { label: "SAP courses & live batches", href: "/#courses" },
    { label: "Free SAP guides (blog)", href: "/blog/index.html" },
    { label: "Free PDFs & digital products", href: "/digital-products" },
  ],
  helpText: "Still stuck? Message us on WhatsApp",
};

/* ---------- Admin dashboard v2 (Apps Script backend: login + GA4 + leads) ---------- */
export const adminV2 = {
  notConnectedTitle: "Dashboard backend not connected yet",
  notConnectedText: "Deploy the theTechMentor Apps Script web app and add its URL to the site. Until then login and data are unavailable.",
  setupTitle: "Set your admin password",
  setupText: (email: string) => `We'll email a 6-digit verification code to ${email || "the owner email"}.`,
  resetTitle: "Reset your password",
  sendCode: "Send verification code",
  codeSent: (email: string) => `Code sent to ${email}. It expires in 10 minutes.`,
  codeLabel: "Verification code",
  newPassword: "New password (min. 8 characters)",
  confirmPassword: "Confirm new password",
  mismatch: "Passwords don't match.",
  savePassword: "Save password & open dashboard",
  loginTitle: "theTechMentor dashboard",
  loginText: "Log in to see your website's performance and leads.",
  passwordLabel: "Password",
  loginButton: "Log in",
  forgot: "Forgot password?",
  back: "← Back to login",
  logout: "Log out",
  refresh: "Refresh",
  range: "Period",
  rangeOptions: [7, 28, 90],
  rangeLabel: (d: number) => `Last ${d} days`,
  updated: (s: number) => (s < 60 ? `updated ${s}s ago` : `updated ${Math.floor(s / 60)} min ago`),
  vsPrev: "vs previous period",
  cards: {
    users: "Visitors",
    sessions: "Visits",
    views: "Page views",
    leads: "Enquiries (forms)",
    whatsapp: "WhatsApp batch joins",
    downloads: "Free PDF downloads",
  },
  sections: {
    daily: "Visitors per day",
    sources: "Where visitors come from",
    pages: "Most viewed pages",
    blogs: "Blog performance",
    actions: "What visitors did",
    devices: "Devices",
    cities: "Top cities",
    leads: "Latest enquiries (from your Google Sheet)",
  },
  eventLabels: {
    lead: "Form submitted (counselling / PDF)",
    whatsapp_batch_click: "Joined a batch WhatsApp group",
    free_document_open: "Opened a free PDF",
    batch_page_view: "Viewed a batch ad page",
    product_page_view: "Viewed a digital product page",
    share_click: "Shared a page",
    begin_checkout: "Started a payment",
    purchase: "Payment completed",
    contact: "Asked a question on WhatsApp",
  } as Record<string, string>,
  leadCols: ["When", "Name", "Email", "Phone", "Interested in", "Came from"],
  noLeads: "No enquiries saved yet. New form submissions will appear here.",
  sheetLink: "https://docs.google.com/spreadsheets/d/1bjySZ3oYR4MYNnsINvUDV1luKOQqbSRlFuRLmv3F8So/edit",
  openSheet: "Open Google Sheet ↗",
  salesLine: (n: number, amt: string) => `${n} payment${n === 1 ? "" : "s"} recorded · ${amt}`,
  engagement: (rate: number, secs: number) => `${Math.round(rate * 100)}% engaged · avg visit ${Math.floor(secs / 60)}m ${Math.round(secs % 60)}s`,
  newUsers: (n: string) => `${n} new visitors`,
  gaError: "Google Analytics data couldn't be loaded:",
  leadsError: "Leads couldn't be loaded:",
  networkError: "Couldn't reach the dashboard backend. Check your connection and try again.",
  noData: "No data for this period yet.",
};

/* ---------- Accounts: login, learner dashboard, admin panel (Supabase) ---------- */
/** Public by design: the browser key only allows what the database's row-level security permits. */
export const supabaseConfig = { url: trackingConfig.SUPABASE_URL, anonKey: trackingConfig.SUPABASE_KEY };

export const accounts = {
  loginTitle: "Log in to theTechMentor",
  loginText: "Learners see their batches and free PDFs. Admins also get the admin panel.",
  signupTitle: "Create your free account",
  signupText: "Get batch dates, WhatsApp groups and free SAP PDFs in one place.",
  forgotTitle: "Forgot your password?",
  forgotText: "Enter your email and we'll send you a 6-digit code.",
  verifyTitle: "Confirm your email",
  verifyText: (email: string) => `Enter the 6-digit code we emailed to ${email || "you"}. Check spam too.`,
  verifyButton: "Confirm email",
  codeLabel: "6-digit code",
  codeSent: (email: string) => `Code sent to ${email}.`,
  resend: "Send a new code",
  verifiedLogin: "Email confirmed. Please log in.",
  recoverTitle: "Set a new password",
  name: "Full name",
  email: "Email",
  phone: "WhatsApp number",
  password: "Password (min. 8 characters)",
  newPassword: "New password (min. 8 characters)",
  loginButton: "Log in",
  signupButton: "Create account",
  forgotButton: "Send code",
  saveButton: "Save new password",
  toSignup: "New here? Create an account",
  toLogin: "Already have an account? Log in",
  toForgot: "Forgot password?",
  resetSent: "If that email has an account, a code is on its way. Check inbox and spam.",
  saved: "Password saved. Opening your dashboard…",
  resetHelp: "No email? Message us on WhatsApp and we'll reset it for you.",
  resetHelpLink: "https://wa.me/917848942021?text=Hi%2C%20please%20reset%20my%20theTechMentor%20login%20password",
  logout: "Log out",
  backHome: "← Back to website",
  roles: { super_admin: "Super admin", admin: "Admin", user: "Learner" } as Record<string, string>,
  /* learner dashboard */
  hello: (name: string) => `Hi ${name || "there"} 👋`,
  dashText: "Your SAP learning hub: upcoming live batches, WhatsApp groups and free study material.",
  openAdmin: "Open admin panel →",
  batchesTitle: "Upcoming live batches",
  joinGroup: "Join WhatsApp group",
  startsOn: "Starts",
  freeTitle: "Free PDFs & guides",
  openPdf: "Open",
  moreTitle: "Keep learning",
  more: [
    { label: "⭐ Liked the training? Review us on Google", href: "https://youronementor.com/review" },
    { label: "Read SAP blog articles", href: "/blog/index.html" },
    { label: "All digital products (resumes, interview Q&A, notes)", href: "/digital-products" },
    { label: "Watch free YouTube lessons", href: "https://www.youtube.com/playlist?list=PL71i23QiQd9VSrHTuXQyiOlLsi8NnGbSp" },
    { label: "Talk to the mentor on WhatsApp", href: "https://wa.me/917848942021?text=Hi%2C%20I%20want%20to%20know%20about%20the%20SAP%20batches" },
  ],
  /* admin panel */
  adminTitle: "Admin panel",
  noAccess: "This area is for admins only.",
  toDashboard: "Go to my learning dashboard",
  tabs: { performance: "Website performance", leads: "Enquiries", users: "Users & roles" },
  firstParty: "Counted by the website itself (no Google setup needed). Tracking started on 5 Dec 2026, so older visits aren't included.",
  cards: {
    visitors: "Visitors",
    visits: "Visits",
    views: "Page views",
    leads: "Enquiries (forms)",
    whatsapp: "WhatsApp batch joins",
    downloads: "Free PDF opens",
    signups: "New sign-ups",
  } as Record<string, string>,
  locations: "Visitor time zones",
  usersText: "You're the super admin. Make someone an admin to give them the admin panel; everyone else is a learner.",
  userCols: ["Name", "Email", "Phone", "Role", "Joined", "Last login", ""],
  makeAdmin: "Make admin",
  makeUser: "Remove admin",
  resetPw: "Set password",
  resetPrompt: (email: string) => `New password for ${email} (min. 8 characters). Share it with them on WhatsApp:`,
  pwDone: "Password updated.",
  search: "Search name, email or phone",
  exportCsv: "Download CSV",
  leadCols: ["When", "Type", "Name", "Email", "Phone", "Interested in", "Came from"],
};

/* ---------- AI Mock Interview (/mock-interview) ---------- */
export const mockInterview = {
  /** Interview API: the Supabase Edge Function `interview` (supabase/functions/interview). Override with NEXT_PUBLIC_INTERVIEW_API at build time. */
  api: process.env.NEXT_PUBLIC_INTERVIEW_API || "https://wvlivgyvuvtjejlxxllv.supabase.co/functions/v1/interview",
  title: "AI SAP Mock Interview",
  lead: "A real-panel style SAP interview with Anshuman, Principal SAP Consultant. Answer by typing or speaking; get a scored Readiness Scorecard with what to study next.",
  points: [
    "8 modules: MM, EWM, SD, FICO, PP, TM, ABAP, BASIS",
    "First interview free · Full Mock Interview (₹599): 15 questions up to senior level, with a detailed report",
    "Scored on concept, SAP artifacts (T-codes, tables, entries) and project examples",
  ],
  freeNote: "Your first interview is free: 4 basic questions, and the AI shows you exactly where you are lagging. One free interview per account. Log in to start.",
  freeLine: (n: number) => `Free interview: ${n} basic questions, with AI feedback on where you are lagging. One free interview per account.`,
  freeUsed: "You have used your free interview. Take the complete Full Mock Interview below for a senior-level interview and a detailed report.",
  /** The ₹599 one-time Full Mock Interview (backend pass "pro_interview"). */
  fullInterview: {
    points: [
      "15 questions, about 30 minutes, from your level up to senior (10+ years) questions",
      "Detailed report: a score on every answer, exactly where you are lagging and what to revise",
      "Your report on WhatsApp, plus course suggestions for your weak areas",
    ],
    cta: (price: string) => `Take the Full Mock Interview · ${price}`,
    line: "Full Mock Interview: 15 questions, about 30 minutes, from your level up to senior questions, with a detailed report.",
    afterFree: "That was a short free interview. Want the complete picture? Take the Full Mock Interview: it checks everything up to senior level and builds your detailed report.",
    reportTitle: "Get your detailed report on WhatsApp",
    reportNote: "Tap below to send your interview to Anshuman on WhatsApp. You'll get your detailed report and a study plan for the areas where you are lagging.",
    reportCta: "Send my report on WhatsApp",
  },
  modules: [
    ["SAP_MM", "SAP MM"], ["SAP_EWM", "SAP EWM"], ["SAP_SD", "SAP SD"], ["SAP_FICO", "SAP FICO"],
    ["SAP_PP", "SAP PP"], ["SAP_TM", "SAP TM"], ["SAP_ABAP", "SAP ABAP"], ["SAP_BASIS", "SAP BASIS"],
  ] as [string, string][],
  tiers: [
    ["0-2_years", "0–2 yrs"], ["2-5_years", "2–5 yrs"], ["5-7_years", "5–7 yrs"], ["7-10_years", "7–10 yrs"], ["10+_years", "10+ yrs"],
  ] as [string, string][],
  /** Shown when the backend price list cannot be loaded. Must match the backend's plan settings. */
  plans: [
    { tier: "pro", name: "Pro", interviews: 10, monthly: 699, yearly: 499 },
    { tier: "unlimited", name: "Unlimited", interviews: 30, monthly: 1199, yearly: 999 },
  ],
  /** One-time passes, shown under the plans. Must match the backend's DAY_PASS_* / WEEK_PASS_* settings. */
  passes: [
    { key: "day_pass", name: "Day Pass", price_inr: 149, interviews: 3, valid_for: "24 hours" },
    { key: "week_pass", name: "Week Pass", price_inr: 1099, interviews: 3, valid_for: "7 days" },
    { key: "pro_interview", name: "Full Mock Interview", price_inr: 599, interviews: 1, valid_for: "30 days", featured: true, questions: 15 },
  ],
  disclaimer: "AI-generated questions and feedback, for practice only.",
};

/* ---------- SAP S/4HANA practice server offer (ad landing page /server) ---------- */
export const serverOffer = {
  title: "SAP S/4HANA Practice Server — December offer | theTechMentor",
  description: "Hands-on SAP S/4HANA functional server access with Fiori. December offer: 1 month ₹800, 3 months ₹1,700.",
  eyebrow: "December special offer · Limited subscriptions",
  heading: "SAP S/4HANA Functional Server",
  lead: "Get hands-on SAP experience anytime: real-time system access with the Fiori UI, for practice, interviews and project work.",
  plans: [
    { id: "1m", label: "1 Month", price: 800, regular: 999 },
    { id: "3m", label: "3 Months", price: 1700, regular: 2199 },
  ],
  regularLabel: "Regular",
  subscribeCta: (label: string) => `Subscribe — ${label}`,
  waText: (label: string, price: string) => `Hi, I want the SAP S/4HANA practice server — ${label} plan (${price}, December offer).`,
  askCta: "Ask a question on WhatsApp",
  askText: "Hi, I have a question about the SAP S/4HANA practice server offer.",
  whyTitle: "Why choose our SAP S/4HANA server?",
  why: ["Real-time SAP system access", "Fiori UI experience", "Perfect for learning & practice (MM, SD, FICO, PP, EWM)", "Ideal for students & working professionals"],
  note: "After you message us, we share payment details and your login within the same day.",
  image: "/ads/sap-server-offer.jpg",
};

/* ---------- Lead form on ad landing pages (/batch/*, /server) ---------- */
export const leadForm = {
  title: "Get the free demo link on WhatsApp",
  name: "Your name",
  phone: "WhatsApp number",
  note: "We'll add you to the batch WhatsApp group. No spam, no payment needed for the demo.",
  thanks: (name: string) => `Thanks${name ? `, ${name}` : ""}! WhatsApp is opening — tap "Join group" to get the demo link.`,
  openAgain: "Open WhatsApp again →",
  plan: "Plan",
  serverTitle: "Get the S/4HANA server on WhatsApp",
  serverNote: "We'll message you the payment details and your login the same day.",
  serverThanks: "Thanks! WhatsApp is opening — send the message and we'll reply with payment details.",
};

/* ---------- Auto webinar: /webinar (registration) and /webinar/room (plays the recording at set times) ---------- */
export const webinar = {
  title: "Free SAP Career Masterclass",
  eyebrow: "Free online webinar · 60 minutes",
  lead: "How to start or switch to an SAP career in 2026: which module to pick, what companies ask in interviews, and a clear 90-day plan.",
  points: [
    "Which SAP module fits your background (MM, SD, FICO, EWM, ABAP)",
    "What a real S/4HANA project looks like, shown on a live system",
    "The interview questions freshers and switchers get asked most",
    "A step-by-step 90-day plan to your first SAP role",
  ],
  /** Start times, India time (24h), every day. */
  timesIST: ["20:00"],
  /** How many days ahead people can pick a slot. */
  daysAhead: 3,
  durationMin: 60,
  /** The recording. type "hls": Bunny Stream "HLS Playlist URL" (…b-cdn.net/<video id>/playlist.m3u8).
   *  type "mp4": a direct video URL. type "youtube": an unlisted video id. Empty src = not set yet (demo buttons stay hidden). */
  video: { type: "hls" as "hls" | "mp4" | "youtube", src: "" },
  /** Replay stays open this many hours after the session ends. */
  replayHours: 24,
  /** "Free demo class" buttons on course cards and pages appear only once the video is set. */
  demoLabel: "▶ Free demo class",
  demoFor: (course: string) => `Free demo class for ${course}`,
  demoOfferTitle: (course: string) => `Enroll in ${course}`,
  /** Offer card shown from this minute of the recording (and on the replay). */
  offer: {
    atMinute: 40,
    title: "Join the SAP MM live batch",
    text: "Live weekday & weekend classes, project classes, AI classes and 3 months of S/4HANA server access.",
    cta: "See the course & enroll",
    href: "/course/sap-mm-live",
    secondCta: "Talk to a career advisor",
    secondText: "Hi, I attended the SAP webinar and want to talk to a career advisor.",
  },
  form: {
    title: "Reserve your free seat",
    name: "Your name",
    phone: "WhatsApp number",
    email: "Email (optional)",
    slot: "Pick a time",
    button: "Reserve my seat",
    note: "Free. We'll use your number only for webinar updates.",
  },
  done: {
    title: (name: string) => `You're registered${name ? `, ${name}` : ""}!`,
    when: "Your webinar starts",
    calendar: "Add to Google Calendar",
    ics: "Add to calendar (other apps)",
    join: "Open the webinar room",
    tip: "Save this page or the calendar invite: the room link is inside it. Join 5 minutes early.",
  },
  room: {
    startsIn: "The webinar starts in",
    early: "You're early. This page will start the webinar automatically.",
    join: "Join the webinar",
    joinNote: "Tap to start with sound.",
    playing: "Playing now",
    replay: "Replay",
    replayNote: "You're watching the replay. It's available for a limited time.",
    ended: "This session has ended and the replay has expired.",
    nextCta: "Register for the next session",
    noVideo: "The webinar video will be added soon.",
    askTitle: "Have a question?",
    askPlaceholder: "Type your question for Anshuman",
    askButton: "Send question",
    askThanks: "Thanks! Your question has been sent. We'll reply on WhatsApp.",
    badLink: "This webinar link is not valid. Please register again.",
  },
};

/** Every course (recorded + live), and lookup by page slug (e.g. sap-sd-live). */
export const allCourses = () => catalog.sections.flatMap((sec) => sec.courses);
export const courseBySlug = (slug: string | null | undefined) => (slug ? allCourses().find((c) => c.slug === slug) || null : null);
export const demoReady = () => Boolean(webinar.video.src);
/** Link from a course to the webinar (demo class). Coming-soon recorded courses demo the live course instead. */
export const demoHref = (c: { slug: string; comingSoon: boolean }) => `/webinar?course=${c.comingSoon ? c.slug.replace(/-recorded$/, "-live") : c.slug}`;
