// Thin wrapper over the Anthropic SDK: structured calls, streamed text, token accounting, and a mock mode.

import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import { settings } from "./config.ts";

// USD per 1M tokens (input, output): used only for the cost estimate and the daily budget guard.
const PRICES: [string, number, number][] = [
  ["claude-sonnet-4-6", 3.0, 15.0],
  ["claude-sonnet-5-5", 2.0, 10.0],
  ["claude-haiku-5-5", 0.10, 0.50],
  ["claude-haiku-4-5", 1.0, 5.0],
  ["claude-opus-5-5", 4.0, 20.0],
];

// Models that accept the server-side refusal fallback (`fallbacks: "default"`).
const FALLBACK_MODELS = /^claude-(sonnet-5-5|opus-5|fable-5)/;
// Models that accept output_config.effort.
const EFFORT_MODELS = /^claude-(sonnet-4-6|opus-4-[5-9]|sonnet-5|opus-5|fable-5|haiku-5)/;

export class Usage {
  inputTokens = 0;
  outputTokens = 0;
  costUsd = 0;

  add(model: string, inputTokens: number, outputTokens: number) {
    this.inputTokens += inputTokens;
    this.outputTokens += outputTokens;
    const p = PRICES.find(([k]) => model.startsWith(k)) ?? ["", 3.0, 15.0];
    this.costUsd += (inputTokens * p[1] + outputTokens * p[2]) / 1_000_000;
  }
}

export class LLMError extends Error {}

let _client: Anthropic | null = null;
const client = () => (_client ??= new Anthropic({ maxRetries: 2, timeout: 90_000 }));

type UsageLike = {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
};
const tokens = (u: UsageLike): [number, number] => [
  (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0),
  u.output_tokens ?? 0,
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One structured-output call. Retries once on a parse/content failure (API errors are retried by the SDK). */
export async function structured<S extends z.ZodType>(opts: {
  model: string;
  system: string;
  user: string;
  schema: S;
  effort: "low" | "medium" | "high";
  usage: Usage;
  mock: () => z.infer<S>;
  maxTokens?: number;
}): Promise<z.infer<S>> {
  if (settings.mockLlm) {
    await sleep(30);
    return opts.mock();
  }
  const { model, system, user, schema, effort, usage } = opts;
  const max_tokens = opts.maxTokens ?? 8000;
  const output_config_extra = EFFORT_MODELS.test(model) ? { effort } : {};
  const messages = [{ role: "user" as const, content: user }];
  let last: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const resp = FALLBACK_MODELS.test(model)
        ? await client().beta.messages.parse({
          model, max_tokens, system, messages,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          output_config: { format: betaZodOutputFormat(schema), ...output_config_extra },
        })
        : await client().messages.parse({
          model, max_tokens, system, messages,
          output_config: { format: zodOutputFormat(schema), ...output_config_extra },
        });
      usage.add(resp.model, ...tokens(resp.usage as UsageLike));
      if (resp.stop_reason === "refusal") throw new LLMError("model declined the request");
      if (resp.stop_reason === "max_tokens") throw new LLMError("output truncated");
      if (resp.parsed_output == null) throw new LLMError("no parsed output");
      return resp.parsed_output as z.infer<S>;
    } catch (e) {
      if (e instanceof Anthropic.APIError) throw e;
      last = e;
      console.warn(`structured call attempt ${attempt + 1} failed: ${e}`);
    }
  }
  throw new LLMError(String(last));
}

/** Yields text deltas. Interviewer turns are short, so effort stays low for latency. */
export async function* streamText(opts: {
  model: string;
  system: string;
  messages: { role: "user" | "assistant"; content: string }[];
  usage: Usage;
  mock: () => string;
  maxTokens?: number;
}): AsyncGenerator<string> {
  if (settings.mockLlm) {
    for (const piece of opts.mock().split(/(\s+)/)) {
      if (piece) {
        yield piece;
        await sleep(0);
      }
    }
    return;
  }
  const stream = client().messages.stream({
    model: opts.model,
    max_tokens: opts.maxTokens ?? 600,
    system: opts.system,
    messages: opts.messages,
    ...(EFFORT_MODELS.test(opts.model) && !opts.model.startsWith("claude-sonnet-4-6") ? { output_config: { effort: "low" as const } } : {}),
    // A one- or two-sentence spoken line needs no reasoning: thinking off keeps the first word fast and
    // stops thinking from eating the small max_tokens.
    ...(opts.model.startsWith("claude-sonnet-5-5") ? { thinking: { type: "between_tools" as const } } : {}),
  });
  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") yield event.delta.text;
  }
  const final = await stream.finalMessage();
  opts.usage.add(final.model, ...tokens(final.usage as UsageLike));
}
