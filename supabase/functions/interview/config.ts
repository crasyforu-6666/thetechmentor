// Runtime settings from the function's secrets / environment. Same names and defaults as the Python backend.
import { cashfree } from "../_shared/cashfree.ts";

const env = (k: string, d = "") => (Deno.env.get(k) ?? d).trim();
const num = (k: string, d: number) => {
  const v = Number(env(k, String(d)));
  return Number.isFinite(v) ? v : d;
};
const bool = (k: string, d: boolean) => {
  const v = env(k).toLowerCase();
  return v ? ["1", "true", "yes", "on"].includes(v) : d;
};
const list = (k: string, d: string[]) => {
  const v = env(k);
  if (!v) return d;
  try {
    const j = JSON.parse(v);
    if (Array.isArray(j)) return j.map(String);
  } catch { /* comma separated */ }
  return v.split(",").map((s) => s.trim()).filter(Boolean);
};

export const settings = {
  environment: env("ENVIRONMENT", "production"),
  siteUrl: env("SITE_URL", "https://youronementor.com"),
  whatsappNumber: env("WHATSAPP_NUMBER", "+91-7848942021"),

  // AI (ANTHROPIC_API_KEY is read by the SDK)
  modelTurn: env("MODEL_TURN", "claude-sonnet-5-5"),
  modelGrader: env("MODEL_GRADER", "claude-sonnet-5-5"),
  modelGraderFree: env("MODEL_GRADER_FREE", "claude-haiku-5-5"), // grades Free-plan answers (cheaper)
  modelFast: env("MODEL_FAST", "claude-haiku-5-5"),
  mockLlm: bool("MOCK_LLM", false),

  // storage (set automatically for Supabase Edge Functions)
  databaseUrl: env("SUPABASE_DB_URL") || env("DATABASE_URL"),

  // auth: Supabase Auth tokens
  supabaseUrl: env("SUPABASE_URL", "https://wvlivgyvuvtjejlxxllv.supabase.co"),
  jwtJwksUrl: env("JWT_JWKS_URL"),
  jwtSecret: env("JWT_SECRET"), // only for a project still on the legacy shared HS256 secret
  jwtAudience: env("JWT_AUDIENCE", "authenticated"),
  jwtPlanClaim: env("JWT_PLAN_CLAIM", "plan"),
  proPlanValues: list("PRO_PLAN_VALUES", ["pro", "premium", "paid"]),
  unlimitedPlanValues: list("UNLIMITED_PLAN_VALUES", ["unlimited"]),

  corsOrigins: list("CORS_ORIGINS", [
    "https://youronementor.com", "https://www.youronementor.com", "http://localhost:3000", "http://localhost:4123",
  ]),

  // interview rules
  defaultNumQuestions: num("DEFAULT_NUM_QUESTIONS", 10),
  minQuestions: num("MIN_QUESTIONS", 3),
  maxQuestions: num("MAX_QUESTIONS", 30),
  escalationThreshold: num("ESCALATION_THRESHOLD", 8.5),
  escalationStreak: num("ESCALATION_STREAK", 2),
  escalationWaitSeconds: num("ESCALATION_WAIT_SECONDS", 12),
  maxAnswerChars: num("MAX_ANSWER_CHARS", 4000),
  maxSessionsPerUserPerDay: num("MAX_SESSIONS_PER_USER_PER_DAY", 5),
  dailyBudgetUsd: num("DAILY_BUDGET_USD", 0),
  freeDailyBudgetUsd: num("FREE_DAILY_BUDGET_USD", 12), // about ₹1,000 a day of AI spend on free interviews
  // How long /finish waits for background grades before grading the rest itself. Kept well under the
  // Edge Function 150 s response limit.
  finishWaitSeconds: num("FINISH_WAIT_SECONDS", 40),

  // plans
  // Free: one short intro interview per account, ever (FREE_INTRO_QUESTIONS basic questions, randomly picked).
  freeQuestions: num("FREE_INTRO_QUESTIONS", 4),
  freeInterviewsPerMonth: num("FREE_LIFETIME_INTERVIEWS", 1), // lifetime, not per month (name kept for the API)
  freeTier: "0-2_years",
  freeCannedTurns: bool("FREE_CANNED_TURNS", true),
  proInterviewsPerMonth: num("PRO_INTERVIEWS_PER_MONTH", 10),
  unlimitedInterviewsPerMonth: num("UNLIMITED_INTERVIEWS_PER_MONTH", 30),

  // payments: Cashfree (secrets CASHFREE_APP_ID / CASHFREE_SECRET_KEY, read in ../_shared/cashfree.ts).
  // CASHFREE_SUBSCRIPTIONS=off hides the monthly / yearly plans (e.g. until Cashfree Subscriptions is enabled).
  cashfreeSubscriptions: env("CASHFREE_SUBSCRIPTIONS", "on") !== "off",
  proMonthlyInr: num("PRO_MONTHLY_INR", 699),
  proYearlyInrPerMonth: num("PRO_YEARLY_INR_PER_MONTH", 499),
  unlimitedMonthlyInr: num("UNLIMITED_MONTHLY_INR", 1199),
  unlimitedYearlyInrPerMonth: num("UNLIMITED_YEARLY_INR_PER_MONTH", 999),
  monthlyTotalCount: num("MONTHLY_TOTAL_COUNT", 60),
  // one-time passes (Cashfree orders): full interviews for a short time
  dayPassInr: num("DAY_PASS_INR", 149),
  dayPassInterviews: num("DAY_PASS_INTERVIEWS", 3),
  dayPassHours: num("DAY_PASS_HOURS", 24),
  weekPassInr: num("WEEK_PASS_INR", 1099),
  weekPassInterviews: num("WEEK_PASS_INTERVIEWS", 3),
  weekPassHours: num("WEEK_PASS_HOURS", 168),
  yearlyTotalCount: num("YEARLY_TOTAL_COUNT", 5),
  // Full Mock Interview: one long (about 30 minute) interview that climbs to senior level, with a detailed report.
  proInterviewInr: num("PRO_INTERVIEW_INR", 599),
  proInterviewQuestions: num("PRO_INTERVIEW_QUESTIONS", 15),
  proInterviewHours: num("PRO_INTERVIEW_HOURS", 720),

  get paymentsEnabled(): boolean {
    return cashfree.ready && this.cashfreeSubscriptions;
  },
  get jwksUrl(): string {
    return this.jwtJwksUrl || `${this.supabaseUrl.replace(/\/$/, "")}/auth/v1/.well-known/jwks.json`;
  },
};

if (settings.environment === "production" && settings.mockLlm) {
  throw new Error("MOCK_LLM must be off in production");
}

export const TIERS = ["0-2_years", "2-5_years", "5-7_years", "7-10_years", "10+_years"] as const;
export type Tier = typeof TIERS[number];
export const CATEGORIES = ["technical", "scenario", "project"] as const;

// Pillar maximums (total 10.0)
export const PART_1_MAX = 4.0;
export const PART_2_MAX = 3.5;
export const PART_3_MAX = 2.5;

export const MODULES: Record<string, [string, string]> = {
  SAP_MM: ["SAP MM", "SAP S/4HANA Materials Management (Sourcing & Procurement)"],
  SAP_EWM: ["SAP EWM", "SAP S/4HANA Extended Warehouse Management"],
  SAP_SD: ["SAP SD", "SAP S/4HANA Sales & Distribution"],
  SAP_FICO: ["SAP FICO", "SAP S/4HANA Finance & Controlling"],
  SAP_PP: ["SAP PP", "SAP S/4HANA Production Planning"],
  SAP_TM: ["SAP TM", "SAP S/4HANA Transportation Management"],
  SAP_ABAP: ["SAP ABAP", "SAP ABAP & RAP Development"],
  SAP_BASIS: ["SAP BASIS", "SAP BASIS & S/4HANA Technical Administration"],
};

export const shortName = (m: string) => MODULES[m]?.[0] ?? m.replace("SAP_", "SAP ");
export const fullName = (m: string) => MODULES[m]?.[1] ?? m.replace("SAP_", "SAP ");
