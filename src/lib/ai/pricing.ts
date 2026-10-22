/**
 * Per-model token prices, and the cost arithmetic built on them.
 *
 * Every AI call records what it cost, so these numbers feed both the spend
 * ceiling and the "AI cost per active user" metric. Getting them wrong makes a
 * resume figure wrong, so they live in one table with no duplicates.
 *
 * Rates are USD per million tokens, from Anthropic's published pricing.
 * Re-check them before quoting the metric anywhere public.
 */

export const MODELS = {
  /** Syllabus extraction: cheap, and the task is structured extraction. */
  syllabusParse: "claude-haiku-5-5",
  /** The leak guard's second pass — rules first, this only when needed. */
  leakGuard: "claude-haiku-5-5",
  /**
   * CheckMyWork. Provisional: Phase 4 runs the 20-problem eval across
   * haiku/sonnet/opus and the cheapest model clearing 80% wins. Opus costs
   * roughly 17x Haiku per check, so this choice dominates the bill.
   */
  checkMyWork: "claude-opus-5-5",
} as const;

type Rate = {
  /** USD per million input tokens. */
  input: number;
  /** USD per million output tokens. Thinking tokens bill as output. */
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
 * What one call cost, in USD.
 *
 * Throws on an unknown model rather than silently costing it at zero: a
 * mispriced call would quietly erode the spend ceiling that depends on this.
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

  // ai_usage.cost_usd is numeric(10,6); rounding here keeps what we compare
  // against the ceiling identical to what the database stores.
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
