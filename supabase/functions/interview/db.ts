// Direct Postgres access to the private `interview` schema (not exposed through the Data API).
// SUPABASE_DB_URL is provided to every Edge Function by Supabase.

import postgres from "postgres";
import { settings } from "./config.ts";

if (!settings.databaseUrl) throw new Error("SUPABASE_DB_URL is not set");

export const sql = postgres(settings.databaseUrl, {
  prepare: false, // works with the transaction pooler too
  max: 4,
  idle_timeout: 20,
  connect_timeout: 15,
  types: { bigint: postgres.BigInt },
  transform: { undefined: null },
});

// bigint ids come back as BigInt; the API never exposes them, but keep JSON.stringify safe.
(BigInt.prototype as unknown as { toJSON: () => string }).toJSON = function () {
  return this.toString();
};

export type Json = Record<string, unknown>;

export type QuestionRow = {
  id: number;
  question_code: string;
  module: string;
  experience_tier: string;
  category: string;
  difficulty_score: number;
  question_text: string;
  expected_answer: Json;
  follow_up_probe: string;
};

export type SessionRow = {
  id: string;
  user_id: string;
  user_email: string | null;
  user_name: string | null;
  module: string;
  experience_tier: string;
  num_questions: number;
  access: "free" | "pro" | "unlimited";
  status: "created" | "active" | "completed";
  plan: string[];
  live: LiveState | Record<string, never>;
  escalations: number;
  highest_tier: string | null;
  overall_score: number | null;
  scorecard: Json | null;
  cost_usd: number;
  created_at: Date;
  completed_at: Date | null;
  pass_id: bigint | null;
};

export type TurnRow = {
  session_id: string;
  position: number;
  question_id: number;
  question_code: string;
  experience_tier: string;
  category: string;
  escalated: boolean;
  answer_text: string | null;
  probe_text: string | null;
  probe_answer_text: string | null;
  grade: Json | null;
  total_score: number | null;
  graded_at: Date | null;
  grading_started_at: Date | null;
};

export type LiveState = {
  queue: string[]; // question codes in the order they will be asked (escalation rewrites future slots)
  position: number; // index of the current question in queue
  phase: string;
  probe_used: boolean; // the current question already had its ONE probe
  current_tier: string;
  used: string[];
  history: { role: string; text: string }[]; // short transcript for the interviewer's tone (no scores)
};
