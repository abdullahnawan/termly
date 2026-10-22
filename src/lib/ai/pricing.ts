/**
 * USD per million tokens, from Anthropic's pricing page. These feed both the
 * spending limit and the cost-per-user number, so keep them in one place and
 * check them against the page before quoting that number anywhere.
 */

export const MODELS = {
  /** Pulling structured fields out of a PDF. Cheap model is plenty. */
  syllabusParse: "claude-haiku-5-5",
  /** Second pass on CheckMyWork output. Rules first, this only if needed. */
  leakGuard: "claude-haiku-5-5",
  /**
   * Not settled. Phase 4 runs the 20-problem set against haiku, sonnet and
   * opus and the cheapest one over 80% wins. Opus is ~17x haiku per check,
   * so this single line decides most of the bill.
   */
  checkMyWork: "claude-opus-5-5",
} as const;

type Rate = {
  /** USD per million input tokens. */
  input: number;
  /** USD per million output tokens. Thinking counts as output. */
  output: number;
  /** USD per million tokens read from the prompt cache. */
  cacheRead: number;
  /** USD per million tokens written to the prompt cache (~1.25x input). */
  cacheWrite: number;
  /**
   * Some models price long prompts differently. When set, prompts above
   * `longPromptThreshold` tokens use `longInput`/`longOutput` instead.
   */
  longPromptThreshold?: number;
  longInput?: number;
  longOutput?: number;
};

export const PRICING: Record<string, Rate> = {
  "claude-haiku-5-5": {
    input: 0.1,
    output: 0.5,
    cacheRead: 0.01,
    cacheWrite: 0.125,
    // Above 100K tokens Haiku 5.5 moves to a higher band.
    longPromptThreshold: 100_000,
    longInput: 0.5,
    longOutput: 2.5,
  },
  "claude-sonnet-5-5": {
    input: 2,
    output: 10,
    cacheRead: 0.2,
    cacheWrite: 2.5,
  },
  "claude-opus-5-5": {
    input: 4,
    output: 20,
    cacheRead: 0.2,
    cacheWrite: 5,
  },
};

export type TokenUsage = {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
};

const PER_MILLION = 1_000_000;

/**
 * What one call cost. Throws on an unknown model instead of returning 0,
 * because a call priced at nothing quietly eats into the monthly limit.
 */
export function costOf(model: string, usage: TokenUsage): number {
  const rate = PRICING[model];
  if (!rate) {
    throw new Error(
      `No pricing for model "${model}". Add it to PRICING before using it.`,
    );
  }

  const cached = (usage.cacheReadTokens ?? 0) + (usage.cacheWriteTokens ?? 0);
  const promptTokens = usage.inputTokens + cached;

  const long =
    rate.longPromptThreshold !== undefined &&
    promptTokens > rate.longPromptThreshold;

  const inputRate = long ? (rate.longInput ?? rate.input) : rate.input;
  const outputRate = long ? (rate.longOutput ?? rate.output) : rate.output;

  const usd =
    (usage.inputTokens * inputRate +
      usage.outputTokens * outputRate +
      (usage.cacheReadTokens ?? 0) * rate.cacheRead +
      (usage.cacheWriteTokens ?? 0) * rate.cacheWrite) /
    PER_MILLION;

  // cost_usd is numeric(10,6), so round the same way here. Otherwise what we
  // check against the limit drifts from what's actually in the table.
  return Math.round(usd * 1e6) / 1e6;
}

/** Rough cost before a call, for logging and for the admin view. */
export function estimateCost(
  model: string,
  inputTokens: number,
  expectedOutputTokens: number,
): number {
  return costOf(model, { inputTokens, outputTokens: expectedOutputTokens });
}
