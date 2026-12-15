// Silent 3-Pillar grading and the "probe or move on?" decision (port of backend/app/services/evaluator.py).

import { z } from "zod";
import { PART_1_MAX, PART_2_MAX, PART_3_MAX, settings } from "./config.ts";
import type { Json } from "./db.ts";
import { structured, type Usage } from "./llm.ts";
import { fill, GRADER_SYSTEM, GRADER_USER, PROBE_BLOCK, PROBE_SYSTEM, PROBE_USER, TIER_LABELS } from "./prompts.ts";

export const ProbeDecision = z.object({
  needs_probe: z.boolean(),
  weakest_pillar: z.enum(["technical", "artifacts", "example", "none"]),
  probe_question: z.string().nullable(),
});

// Ranges are enforced after parsing (structured outputs cannot express min/max).
export const GradeOut = z.object({
  part_1_score: z.number(),
  part_1_rationale: z.string(),
  part_2_score: z.number(),
  part_2_rationale: z.string(),
  artifacts_correct: z.array(z.string()),
  artifacts_missed: z.array(z.string()),
  artifacts_wrong: z.array(z.string()),
  part_3_score: z.number(),
  part_3_rationale: z.string(),
  textbook_bluff: z.boolean(),
  coaching_tip: z.string(),
});
export type Grade = z.infer<typeof GradeOut> & { total_score: number };

const IDK =
  /^\s*(i\s*(do\s*not|don'?t|dont)\s*know|no\s*idea|not\s*sure|pass|skip|idk|pata\s*nahi|nahi\s*pata|malum\s*nahi)\W*\s*$/i;
const EXAMPLE_HINTS = /\b(project|client|implementation|rollout|support|ticket|go-?live|cutover|in my|we had|we did|plant)\b/i;

export const isNonAnswer = (text: string | null | undefined) => {
  const t = (text ?? "").trim();
  return t.length < 3 || IDK.test(t);
};
export const trim = (text: string | null | undefined) => (text ?? "").trim().slice(0, settings.maxAnswerChars);

const round1 = (x: number) => Math.round((x + 1e-9) * 10) / 10;
const clamp = (x: number, max: number) => round1(Math.min(Math.max(Number(x) || 0, 0), max));

export function clampGrade(g: z.infer<typeof GradeOut>): Grade {
  const p1 = clamp(g.part_1_score, PART_1_MAX), p2 = clamp(g.part_2_score, PART_2_MAX), p3 = clamp(g.part_3_score, PART_3_MAX);
  return { ...g, part_1_score: p1, part_2_score: p2, part_3_score: p3, total_score: round1(p1 + p2 + p3) };
}

export function zeroGrade(reason: string): Grade {
  return clampGrade({
    part_1_score: 0, part_1_rationale: reason, part_2_score: 0, part_2_rationale: reason,
    artifacts_correct: [], artifacts_missed: [], artifacts_wrong: [], part_3_score: 0,
    part_3_rationale: reason, textbook_bluff: false,
    coaching_tip: "Attempt every question: structure what you know as concept, T-codes/tables, then a project example.",
  });
}

type Artifacts = { tcodes?: string[]; accounting_entries?: string[]; tables?: string[]; reports?: string[] };
const artifactsOf = (expected: Json) => (expected.part_2_artifacts ?? {}) as Artifacts;
const artifactList = (expected: Json) => {
  const a = artifactsOf(expected);
  return [...(a.tcodes ?? []), ...(a.tables ?? []), ...(a.reports ?? [])];
};
/** 'MIGO (Goods Receipt)' -> 'MIGO' */
const artifactCore = (item: string) => item.trim().split(/[\s(/:]/, 1)[0];
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function mentioned(answer: string, expected: Json): [string[], string[]] {
  const hit: string[] = [], miss: string[] = [];
  for (const item of artifactList(expected)) {
    const core = artifactCore(item);
    if (core && new RegExp(`(?<![A-Za-z0-9_])${escapeRe(core)}(?![A-Za-z0-9_])`, "i").test(answer)) hit.push(core);
    else miss.push(core);
  }
  return [hit, miss];
}

/** Returns the probe question, or null to move on. Never throws: on any failure, move on. */
export async function decideProbe(o: {
  module: string; tier: string; question: string; suggestedProbe: string; expected: Json; answer: string; usage: Usage;
}): Promise<string | null> {
  if (isNonAnswer(o.answer)) return null;
  const mock = (): z.infer<typeof ProbeDecision> => {
    const [hit] = mentioned(o.answer, o.expected);
    const weakArtifacts = hit.length < 2;
    const weakExample = !EXAMPLE_HINTS.test(o.answer);
    const strong = o.answer.length > 400 && !weakArtifacts && !weakExample;
    if (strong || o.answer.length < 25) return { needs_probe: false, weakest_pillar: "none", probe_question: null };
    return { needs_probe: true, weakest_pillar: weakArtifacts ? "artifacts" : "example", probe_question: o.suggestedProbe };
  };
  try {
    const d = await structured({
      model: settings.modelFast, system: PROBE_SYSTEM,
      user: fill(PROBE_USER, {
        module: o.module, tier_label: TIER_LABELS[o.tier] ?? o.tier, question: o.question,
        suggested_probe: o.suggestedProbe, artifacts: artifactList(o.expected).slice(0, 12).join(", "), answer: trim(o.answer),
      }),
      schema: ProbeDecision, effort: "low", usage: o.usage, mock, maxTokens: 4000,
    });
    if (!d.needs_probe || !d.probe_question?.trim()) return null;
    return d.probe_question.trim().slice(0, 400);
  } catch (e) {
    console.warn(`probe decision failed, moving on: ${e}`);
    return null;
  }
}

/** Returns a clamped grade with total_score. Throws if the grader fails twice. */
export async function gradeAnswer(o: {
  module: string; tier: string; category: string; difficulty: number; question: string; expected: Json;
  answer: string | null; probe: string | null; probeAnswer: string | null; usage: Usage; model?: string;
}): Promise<Grade> {
  const main = trim(o.answer), extra = trim(o.probeAnswer);
  if (isNonAnswer(main) && (!o.probe || isNonAnswer(extra))) return zeroGrade("No substantive answer given.");
  const combined = `${main}\n${extra}`;

  const mock = (): z.infer<typeof GradeOut> => {
    const [hit, miss] = mentioned(combined, o.expected);
    const totalArt = Math.max(hit.length + miss.length, 1);
    const words = combined.split(/\s+/).filter(Boolean).length;
    const p1 = Math.min(PART_1_MAX, PART_1_MAX * Math.min(words, 120) / 120);
    const p2 = PART_2_MAX * hit.length / totalArt;
    const ex = EXAMPLE_HINTS.test(combined);
    const p3 = ex && words > 40 ? PART_3_MAX : ex ? 0.8 : 0;
    return {
      part_1_score: p1, part_1_rationale: "[mock] length-based", part_2_score: p2,
      part_2_rationale: "[mock] artifact matching", artifacts_correct: hit, artifacts_missed: miss,
      artifacts_wrong: [], part_3_score: p3, part_3_rationale: "[mock] example keywords",
      textbook_bluff: p2 < 0.5 && words > 60, coaching_tip: `Revise ${miss.slice(0, 3).join(", ") || "the end-to-end flow"}.`,
    };
  };

  const a = artifactsOf(o.expected);
  const probeBlock = o.probe ? fill(PROBE_BLOCK, { probe: o.probe, probe_answer: extra || "(no answer)" }) : "";
  const g = await structured({
    model: o.model ?? settings.modelGrader, system: GRADER_SYSTEM,
    user: fill(GRADER_USER, {
      module: o.module, tier_label: TIER_LABELS[o.tier] ?? o.tier, category: o.category, difficulty: o.difficulty,
      question: o.question, part_1: String(o.expected.part_1_technical ?? ""),
      tcodes: (a.tcodes ?? []).join(", ") || "-", entries: (a.accounting_entries ?? []).join("; ") || "-",
      tables: (a.tables ?? []).join(", ") || "-", reports: (a.reports ?? []).join(", ") || "-",
      part_3: String(o.expected.part_3_example ?? ""), answer: main || "(no answer)", probe_block: probeBlock,
    }),
    schema: GradeOut, effort: "medium", usage: o.usage, mock, maxTokens: 8000,
  });
  return clampGrade(g);
}
