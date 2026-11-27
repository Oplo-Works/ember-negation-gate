// Modified for Ember Negation Gate (Oplo-Works, Nov 2026) — Apache-2.0 §4(b) notice.
// List prices per 1M tokens, USD, read from dev.meta.ai/docs/pricing-rate-limits
// and the Baseten and Fireworks model pages on Oct 26, 2026. We assume
// thinking_tokens are already counted inside output_tokens by the Meta API
// (consistent with outputTokens >= thinkingTokens across all 68 Ember records,
// though not separately invoiced in API responses), so costUsd() does not add
// a separate thinking charge; thinkingTokens are kept in usage for sensitivity
// accounting (see docs/TRACE.md). Meta publishes no cache-write price, so cache
// writes bill at the input rate and are tracked separately so the assumption is
// visible in every result.
export interface Price {
  input: number;
  cachedInput: number;
  cacheWrite: number;
  output: number;
}

// `muse-ember-1.0` pricing: $0.10/M input, $0.004/M cachedInput, $0.50/M output.
// Note: requests >200K input tokens bill at 3x — keep every request under 200K input.
export const PRICES: Record<string, Price> = {
  'muse-spark-1.3': { input: 1.25, cachedInput: 0.15, cacheWrite: 1.25, output: 4.25 },
  'muse-wonder-1.0': { input: 4.0, cachedInput: 0.2, cacheWrite: 4.0, output: 20.0 },
  'muse-spark-open': { input: 1.25, cachedInput: 0.15, cacheWrite: 1.25, output: 4.25 },
  'muse-ember-1.0': { input: 0.10, cachedInput: 0.004, cacheWrite: 0.10, output: 0.50 },
};

export interface Usage {
  inputTokens: number; // uncached, non-cache-write input, as the API reports it
  cachedInputTokens: number; // read from cache
  cacheWriteTokens: number; // written to cache on this call
  outputTokens: number; // assumed to include thinking (see sensitivity in docs/TRACE.md)
  thinkingTokens: number;
}

const USAGE_FIELDS: (keyof Usage)[] = ['inputTokens', 'cachedInputTokens', 'cacheWriteTokens', 'outputTokens', 'thinkingTokens'];

export function costUsd(priceKey: string, usage: Usage): number {
  const p = PRICES[priceKey];
  if (!p) throw new Error(`no price on file for ${priceKey}`);
  for (const field of USAGE_FIELDS) {
    const v = usage[field];
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`usage field ${field} is not a number`);
  }
  return (usage.inputTokens * p.input + usage.cachedInputTokens * p.cachedInput + usage.cacheWriteTokens * p.cacheWrite + usage.outputTokens * p.output) / 1_000_000;
}
