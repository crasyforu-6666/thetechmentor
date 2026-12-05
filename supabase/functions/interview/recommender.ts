// YourOneMentor Readiness Scorecard and the 3-Pillar Course Recommender. Deterministic, no LLM.
// Port of backend/app/services/recommender.py — keep the two in step.

import { CATEGORIES, PART_1_MAX, PART_2_MAX, PART_3_MAX, settings, shortName } from "./config.ts";

const PART_1_GAP = 2.2, PART_2_GAP = 1.8, PART_3_GAP = 1.2, CTA_BELOW = 6.5;

type Course = { title: string; slug: string; covers: string };

// Per-module course catalogue. `slug` = the course page path on youronementor.com (placeholders until confirmed).
const COURSE_MAP: Record<string, Record<string, Course>> = {
  SAP_MM: {
    part_1: { title: "Core SAP MM End-to-End Configuration & S/4HANA Mastery", slug: "courses/sap-mm-s4hana-configuration",
      covers: "Enterprise structure, material & BP master, P2P, release strategy, pricing, split valuation, subcontracting, STO, consignment, MRP Live and S/4HANA simplifications." },
    part_2: { title: "SAP MM Technical Deep-Dive: Tables, Accounting Integration & Debugging", slug: "courses/sap-mm-tables-accounting-debugging",
      covers: "OBYC / OMWB account determination, BSX-WRX-GBB-PRD postings, MATDOC/ACDOCA, EKKO/EKPO/EKBE, GR/IR clearing, Material Ledger and debugging MIGO/MIRO errors." },
    part_3: { title: "Real-Time SAP S/4HANA Implementation & Support Scenarios Boot Camp", slug: "courses/sap-s4hana-real-time-project-bootcamp",
      covers: "Fit-to-Standard, FS writing, data migration, cutover, hypercare tickets and how to narrate project examples in interviews." },
  },
  SAP_EWM: {
    part_1: { title: "Core SAP EWM End-to-End Configuration & S/4HANA Mastery", slug: "courses/sap-ewm-configuration",
      covers: "Warehouse structure, inbound/outbound/internal processes, warehouse process types, POSC/LOSC, waves, putaway and removal strategies, physical inventory, production supply." },
    part_2: { title: "SAP EWM Technical Deep-Dive: Monitor, RF Framework, PPF & Integration", slug: "courses/sap-ewm-technical-deep-dive",
      covers: "Warehouse monitor, /SCWM tables, RF framework, PPF outputs, queues and ERP integration, difference analyzer, MFS basics and troubleshooting." },
    part_3: { title: "Real-Time SAP EWM Implementation & Support Scenarios Boot Camp", slug: "courses/sap-ewm-real-time-project-bootcamp",
      covers: "Warehouse go-lives, stock migration, cutover, hypercare tickets and how to narrate warehouse project examples." },
  },
  SAP_SD: {
    part_1: { title: "Core SAP SD End-to-End Configuration & S/4HANA Mastery", slug: "courses/sap-sd-configuration",
      covers: "Enterprise structure, BP customer, sales documents, item/schedule line categories, pricing, copy control, credit management, output, ATP and billing." },
    part_2: { title: "SAP SD Technical Deep-Dive: Pricing, Account Determination & Integration", slug: "courses/sap-sd-technical-deep-dive",
      covers: "Condition technique, VKOA revenue postings, PRCD_ELEMENTS/VBAK/VBRK, intercompany, third-party, rebates via condition contracts and O2C debugging." },
    part_3: { title: "Real-Time SAP S/4HANA O2C Implementation & Support Scenarios Boot Camp", slug: "courses/sap-sd-real-time-project-bootcamp",
      covers: "Fit-to-Standard, open order migration, cutover, hypercare tickets and how to narrate O2C project examples." },
  },
  SAP_FICO: {
    part_1: { title: "Core SAP FICO End-to-End Configuration & S/4HANA Mastery", slug: "courses/sap-fico-configuration",
      covers: "Enterprise structure, G/L, AP/AR, asset accounting, document splitting, cost centres, internal orders, product costing and margin analysis." },
    part_2: { title: "SAP FICO Technical Deep-Dive: Universal Journal, Integration & Closing", slug: "courses/sap-fico-technical-deep-dive",
      covers: "ACDOCA, OBYC/VKOA integration, Material Ledger, period-end closing, FX valuation, GST/TDS, bank accounting and reconciliation." },
    part_3: { title: "Real-Time SAP S/4HANA Finance Implementation & Support Scenarios Boot Camp", slug: "courses/sap-fico-real-time-project-bootcamp",
      covers: "Finance conversions, balance migration and reconciliation, month-end hypercare and how to narrate finance project examples." },
  },
  SAP_PP: {
    part_1: { title: "Core SAP PP End-to-End Configuration & S/4HANA Mastery", slug: "courses/sap-pp-configuration",
      covers: "Master data (BOM, routing, work centre, production version), MRP Live, planning strategies, production orders, REM, capacity planning and PP-PI." },
    part_2: { title: "SAP PP Technical Deep-Dive: MRP, Order Costing & Shop-Floor Integration", slug: "courses/sap-pp-technical-deep-dive",
      covers: "MRP parameters and tables, order configuration, backflush and COGI, variance analysis, Kanban, DDMRP and PP/DS basics." },
    part_3: { title: "Real-Time SAP S/4HANA Manufacturing Implementation & Support Scenarios Boot Camp", slug: "courses/sap-pp-real-time-project-bootcamp",
      covers: "Plant go-lives, master data migration, cutover, hypercare and how to narrate manufacturing project examples." },
  },
  SAP_TM: {
    part_1: { title: "Core SAP TM End-to-End Configuration & S/4HANA Mastery", slug: "courses/sap-tm-configuration",
      covers: "Transportation network, freight units and building rules, freight orders and bookings, planning profiles, carrier selection, tendering and execution." },
    part_2: { title: "SAP TM Technical Deep-Dive: Charge Management, Settlement & Integration", slug: "courses/sap-tm-technical-deep-dive",
      covers: "Freight agreements, calculation sheets and rate tables, freight settlement to MM, SD/MM/EWM integration, PPF and troubleshooting." },
    part_3: { title: "Real-Time SAP S/4HANA Transportation Implementation & Support Scenarios Boot Camp", slug: "courses/sap-tm-real-time-project-bootcamp",
      covers: "LE-TRA to TM migration, carrier onboarding, cutover, hypercare and how to narrate logistics project examples." },
  },
  SAP_ABAP: {
    part_1: { title: "Core ABAP to RAP: Modern ABAP Development for S/4HANA", slug: "courses/sap-abap-configuration",
      covers: "Data dictionary, OO ABAP, modern syntax, CDS view entities, RAP business objects, OData services and Fiori elements." },
    part_2: { title: "ABAP Technical Deep-Dive: Performance, Enhancements & Integration", slug: "courses/sap-abap-technical-deep-dive",
      covers: "SQL tracing and code pushdown, AMDP, BAdIs and enhancement framework, BAPIs/IDocs, locks and update task, ATC and ABAP Unit." },
    part_3: { title: "Real-Time ABAP Project & Support Scenarios Boot Camp", slug: "courses/sap-abap-real-time-project-bootcamp",
      covers: "RICEFW delivery, custom code migration to S/4, clean core, production support and how to narrate development project examples." },
  },
  SAP_BASIS: {
    part_1: { title: "Core SAP BASIS & S/4HANA Administration Mastery", slug: "courses/sap-basis-configuration",
      covers: "System architecture, users and roles, transports, background jobs, clients, profile parameters, printing and daily operations." },
    part_2: { title: "SAP BASIS Technical Deep-Dive: HANA, Security & Performance", slug: "courses/sap-basis-technical-deep-dive",
      covers: "HANA administration and backups, HA/DR, SNC/SSO, security audit log, RFC and interface troubleshooting, performance analysis." },
    part_3: { title: "Real-Time SAP BASIS Project & Support Scenarios Boot Camp", slug: "courses/sap-basis-real-time-project-bootcamp",
      covers: "Upgrades with SUM, conversions with DMO, cloud migrations, system copies, incident handling and how to narrate Basis project examples." },
  },
};

const site = () => settings.siteUrl.replace(/\/$/, "");

function course(module: string, pillar: string): Course & { url: string } {
  const name = shortName(module);
  const entry = COURSE_MAP[module]?.[pillar] ?? ({
    part_1: { title: `Core ${name} End-to-End Configuration & S/4HANA Mastery`, slug: "courses", covers: "" },
    part_2: { title: `${name} Technical Deep-Dive: Tables, Accounting Integration & Debugging`, slug: "courses", covers: "" },
    part_3: { title: "Real-Time SAP S/4HANA Implementation & Support Scenarios Boot Camp", slug: "courses", covers: "" },
  } as Record<string, Course>)[pillar];
  const utm = new URLSearchParams({ utm_source: "mock_interview", utm_medium: "scorecard", utm_campaign: `${module.toLowerCase()}_${pillar}` });
  return { ...entry, url: `${site()}/${entry.slug}?${utm}` };
}

export function readinessBand(overall: number) {
  if (overall >= 8.5) return { band: "Client-Ready", message: "You answer like a consultant clients trust. Go for senior roles." };
  if (overall >= 7.0) return { band: "Interview-Ready", message: "Strong. Polish the gaps below and you will clear most panels." };
  if (overall >= 5.0) return { band: "Almost Ready", message: "Good base, but panels will catch the gaps below. Fix them first." };
  return { band: "Needs Structured Training", message: "Focus on fundamentals and real project flow before facing a panel." };
}

function whatsappLink(module: string, overall: number) {
  const digits = settings.whatsappNumber.replace(/\D/g, "");
  const text = `Hi Anshuman, I scored ${overall.toFixed(1)}/10 in the ${shortName(module)} mock interview. I want to book a 1-on-1 Mock Interview & Resume Review.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const round = (x: number, d: number) => Math.round((x + 1e-9) * 10 ** d) / 10 ** d;

export type ScoreTurn = {
  question_code: string; category: string; experience_tier: string; escalated: boolean;
  grade: Record<string, unknown> | null;
};

export function buildScorecard(o: {
  module: string; experienceTier: string; turns: ScoreTurn[]; escalations?: number; highestTier?: string | null;
}): Record<string, unknown> {
  // deno-lint-ignore no-explicit-any
  const graded = o.turns.filter((t) => t.grade) as (ScoreTurn & { grade: Record<string, any> })[];
  const ungraded = o.turns.filter((t) => !t.grade).map((t) => t.question_code);
  const avg = (key: string) => graded.length ? round(mean(graded.map((t) => Number(t.grade[key]))), 2) : 0;
  const p1 = avg("part_1_score"), p2 = avg("part_2_score"), p3 = avg("part_3_score");
  const overall = round(p1 + p2 + p3, 1);

  const byCat: Record<string, { questions: number; average: number }> = {};
  for (const cat of CATEGORIES) {
    const rows = graded.filter((t) => t.category === cat).map((t) => Number(t.grade.total_score));
    if (rows.length) byCat[cat] = { questions: rows.length, average: round(mean(rows), 1) };
  }

  const recs: Record<string, unknown>[] = [];
  if (graded.length) {
    for (const [pillar, score, cap, gap, why] of [
      ["part_1", p1, PART_1_MAX, PART_1_GAP, "Your core functional / configuration logic needs strengthening."],
      ["part_2", p2, PART_2_MAX, PART_2_GAP, "You are missing hard SAP artifacts: T-codes, tables and accounting entries."],
      ["part_3", p3, PART_3_MAX, PART_3_GAP, "Your answers need concrete, believable project and support examples."],
    ] as [string, number, number, number, string][]) {
      if (score < gap) recs.push({ pillar, score, max: cap, reason: why, course: course(o.module, pillar) });
    }
  }

  const strengths: string[] = [], gaps: string[] = [];
  for (const g of graded) {
    strengths.push(...(g.grade.artifacts_correct ?? []));
    gaps.push(...(g.grade.artifacts_missed ?? []), ...(g.grade.artifacts_wrong ?? []));
  }
  const top = (items: string[], k: number) => {
    const seen = new Map<string, number>();
    for (const i of items) seen.set(i, (seen.get(i) ?? 0) + 1);
    return [...seen.entries()].sort((a, b) => b[1] - a[1]).slice(0, k).map(([i]) => i); // stable: first seen wins ties
  };

  const cta = graded.length && overall < CTA_BELOW
    ? {
      headline: "Book a 1-on-1 Mock Interview & Resume Review with Anshuman",
      message: "Your score shows clear, fixable gaps. A personal session with Anshuman will show you exactly how " +
        "panels judge your answers and how to present your project experience.",
      booking_url: `${site()}/book-mock-interview?utm_source=mock_interview&utm_medium=scorecard_cta`,
      whatsapp_url: whatsappLink(o.module, overall),
      whatsapp_number: settings.whatsappNumber,
    }
    : null;

  return {
    title: "YourOneMentor Readiness Scorecard",
    module: o.module,
    module_name: shortName(o.module),
    experience_tier: o.experienceTier,
    overall_score: overall,
    pillars: {
      part_1_technical: { score: p1, max: PART_1_MAX, label: "Technical & Functional Logic" },
      part_2_artifacts: { score: p2, max: PART_2_MAX, label: "Hard SAP Artifacts" },
      part_3_example: { score: p3, max: PART_3_MAX, label: "Practical Project Example" },
    },
    ...readinessBand(overall),
    by_category: byCat,
    questions_graded: graded.length,
    questions_ungraded: ungraded,
    escalations: o.escalations ?? 0,
    highest_tier_reached: o.highestTier || o.experienceTier,
    artifacts_you_know: top(strengths, 8),
    artifacts_to_revise: top(gaps, 8),
    recommendations: recs,
    cta,
  };
}
