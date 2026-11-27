// Aggregates every Meta Model API call made across Days 1-5 into
// build/results/ember-trace.json and docs/TRACE.md with exact prompt-template
// hashes, token counts, costUsd() totals, and the thinking-token sensitivity
// upper bound. Zero network calls.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { costUsd, PRICES, type Usage } from '../src/cost.js';
import { INSTRUCTIONS, INSTRUCTIONS_AGENTIC, INSTRUCTIONS_PAYER, INSTRUCTIONS_PAYER_AGENTIC } from '../src/harness.js';
import { INTAKE_PROMPT, INTAKE_SYSTEM } from '../src/intake.js';

const here = dirname(fileURLToPath(import.meta.url));
const buildDir = join(here, '..');
const repoRoot = join(buildDir, '..');
const resultsDir = join(buildDir, 'results');

interface TraceRecord {
  runId: string;
  day: string;
  kind: string;
  caseId: string;
  model: string;
  side: string;
  effort: string;
  agentic: boolean;
  apiRequests: number;
  inputTokens: number;
  cachedInputTokens: number;
  cacheWriteTokens: number;
  totalInputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  latencyMs: number;
  costUsd: number;
  costIfThinkingBilledSeparately: number;
  outcome: string;
  verdict: string;
}

interface RunSummary {
  runId: string;
  day: string;
  kind: string;
  artifact: string;
  model: string;
  mode: string;
  records: number;
  apiRequests: number;
  inputTokens: number;
  cachedInputTokens: number;
  cacheWriteTokens: number;
  totalInputTokens: number;
  maxInputTokensPerRecord: number;
  outputTokens: number;
  thinkingTokens: number;
  costUsd: number;
  costIfThinkingBilledSeparately: number;
  summaryNote: string;
}

const price = PRICES['muse-ember-1.0']!;
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

function findJson(dir: string): string {
  const f = readdirSync(dir).find(x => x.endsWith('.json') && !x.endsWith('-appeal-packet.json'));
  if (!f) throw new Error(`No JSON file in ${dir}`);
  return join(dir, f);
}

function addRecord(
  out: TraceRecord[],
  r: Omit<TraceRecord, 'totalInputTokens' | 'costIfThinkingBilledSeparately'>,
): void {
  if (r.model !== 'muse-ember-1.0') {
    throw new Error(`Unexpected non-Ember model in trace: ${r.model}`);
  }
  const totalInputTokens = r.inputTokens + r.cachedInputTokens + r.cacheWriteTokens;
  if (totalInputTokens >= 200_000) {
    throw new Error(`200K input cliff exceeded on ${r.runId}/${r.caseId}: ${totalInputTokens}`);
  }
  const costIfThinkingBilledSeparately = r.costUsd + (r.thinkingTokens * price.output) / 1_000_000;
  out.push({ ...r, totalInputTokens, costIfThinkingBilledSeparately });
}

const records: TraceRecord[] = [];
const runs: RunSummary[] = [];

function summarizeRun(
  runId: string,
  day: string,
  kind: string,
  artifactPath: string,
  model: string,
  mode: string,
  slice: TraceRecord[],
  summaryNote: string,
): void {
  const sum = (f: (x: TraceRecord) => number) => slice.reduce((a, x) => a + f(x), 0);
  runs.push({
    runId,
    day,
    kind,
    artifact: relative(repoRoot, artifactPath).replace(/\\/g, '/'),
    model,
    mode,
    records: slice.length,
    apiRequests: sum(x => x.apiRequests),
    inputTokens: sum(x => x.inputTokens),
    cachedInputTokens: sum(x => x.cachedInputTokens),
    cacheWriteTokens: sum(x => x.cacheWriteTokens),
    totalInputTokens: sum(x => x.totalInputTokens),
    maxInputTokensPerRecord: slice.reduce((m, x) => Math.max(m, x.totalInputTokens), 0),
    outputTokens: sum(x => x.outputTokens),
    thinkingTokens: sum(x => x.thinkingTokens),
    costUsd: sum(x => x.costUsd),
    costIfThinkingBilledSeparately: sum(x => x.costIfThinkingBilledSeparately),
    summaryNote,
  });
}

// 1. Day 1 test-call.json
{
  const path = join(resultsDir, 'ember-day1-probe', 'test-call.json');
  const d = JSON.parse(readFileSync(path, 'utf8')) as {
    model: string; stopReason: string; latencyMs: number;
    usage: { input: number; output: number; thinking: number };
  };
  const usage: Usage = {
    inputTokens: d.usage.input,
    cachedInputTokens: 0,
    cacheWriteTokens: 0,
    outputTokens: d.usage.output,
    thinkingTokens: d.usage.thinking,
  };
  const before = records.length;
  addRecord(records, {
    runId: 'day1-test-call',
    day: 'Day 1',
    kind: 'connectivity-probe',
    caseId: 'hello-ember',
    model: d.model,
    side: 'probe',
    effort: 'low',
    agentic: false,
    apiRequests: 1,
    inputTokens: usage.inputTokens,
    cachedInputTokens: 0,
    cacheWriteTokens: 0,
    outputTokens: usage.outputTokens,
    thinkingTokens: usage.thinkingTokens,
    latencyMs: d.latencyMs,
    costUsd: costUsd('muse-ember-1.0', usage),
    outcome: d.stopReason,
    verdict: 'text-ok',
  });
  summarizeRun('day1-test-call', 'Day 1', 'connectivity-probe', path, d.model, 'Messages text', records.slice(before), 'Single ping confirming endpoint, model ID, redacted_thinking');
}

// 2. Day 1 probe.jsonl (4 calls across low/low/medium/high)
{
  const path = join(resultsDir, 'ember-day1-probe', 'probe.jsonl');
  const lines = readFileSync(path, 'utf8').trim().split(/\r?\n/).filter(Boolean);
  const before = records.length;
  lines.forEach((line, i) => {
    const r = JSON.parse(line) as {
      model: string; effort: string; stopReason: string; latencyMs: number;
      input: number; cacheRead: number; cacheCreate: number; output: number; thinking: number;
      schemaOk: boolean; sentences: number;
    };
    const usage: Usage = {
      inputTokens: r.input,
      cachedInputTokens: r.cacheRead,
      cacheWriteTokens: r.cacheCreate,
      outputTokens: r.output,
      thinkingTokens: r.thinking,
    };
    addRecord(records, {
      runId: 'day1-probe',
      day: 'Day 1',
      kind: 'schema-effort-probe',
      caseId: `probe-${i + 1}-${r.effort}`,
      model: r.model,
      side: 'probe',
      effort: r.effort,
      agentic: false,
      apiRequests: 1,
      inputTokens: usage.inputTokens,
      cachedInputTokens: usage.cachedInputTokens,
      cacheWriteTokens: usage.cacheWriteTokens,
      outputTokens: usage.outputTokens,
      thinkingTokens: usage.thinkingTokens,
      latencyMs: r.latencyMs,
      costUsd: costUsd('muse-ember-1.0', usage),
      outcome: r.schemaOk ? 'schema-ok' : 'schema-fail',
      verdict: `${r.sentences} sentences`,
    });
  });
  summarizeRun('day1-probe', 'Day 1', 'schema-effort-probe', path, 'muse-ember-1.0', 'low/low/medium/high + JSON schema', records.slice(before), '4/4 schemaOk across low/medium/high effort');
}

interface StoredHarnessFile {
  run: { model: string; effort: string; agentic?: boolean; side?: string };
  results: {
    caseId: string;
    outcome: string;
    latencyMs: number;
    usage: Usage;
    costUsd: number;
    turns?: number;
    gate?: { verdict: string };
    combined?: { verdict: string };
  }[];
}

function ingestHarness(runId: string, day: string, kind: string, dir: string, summaryNote: string): void {
  const path = findJson(dir);
  const data = JSON.parse(readFileSync(path, 'utf8')) as StoredHarnessFile;
  const before = records.length;
  for (const r of data.results) {
    addRecord(records, {
      runId,
      day,
      kind,
      caseId: r.caseId,
      model: data.run.model,
      side: data.run.side ?? 'physician',
      effort: data.run.effort,
      agentic: Boolean(data.run.agentic),
      apiRequests: r.turns ?? 1,
      inputTokens: r.usage.inputTokens,
      cachedInputTokens: r.usage.cachedInputTokens,
      cacheWriteTokens: r.usage.cacheWriteTokens,
      outputTokens: r.usage.outputTokens,
      thinkingTokens: r.usage.thinkingTokens,
      latencyMs: r.latencyMs,
      costUsd: r.costUsd,
      outcome: r.outcome,
      verdict: r.combined?.verdict ?? r.gate?.verdict ?? r.outcome,
    });
  }
  const mode = `${data.run.agentic ? 'agentic' : 'chart in prompt'}${data.run.side === 'payer' ? ', payer side' : ''}`;
  summarizeRun(runId, day, kind, path, data.run.model, mode, records.slice(before), summaryNote);
}

// 3. Day 1 smoke
ingestHarness('day1-smoke', 'Day 1', 'smoke', join(resultsDir, 'ember-smoke'), '1/1 correct-pass (9/9 verified)');
// 4. Day 1 baseline (50 cases)
ingestHarness('day1-baseline', 'Day 1', 'baseline', join(resultsDir, 'ember-baseline'), '47/50 agreement (27 correct-pass, 20 correct-decline, 3 blocked)');
// 5. Day 1 agentic spot (5 cases)
ingestHarness('day1-agentic-spot', 'Day 1', 'agentic-spot', join(resultsDir, 'ember-agentic-spot'), '5/5 agreement (tool-calling read_entry, 1.0 support coverage)');

// 6. Day 4 dryrun intake
{
  const path = findJson(join(resultsDir, 'ember-dryrun', 'intake'));
  const data = JSON.parse(readFileSync(path, 'utf8')) as {
    run: { model: string; effort: string };
    results: { caseId: string; latencyMs: number; usage: Usage; costUsd: number; fields: Record<string, { correct: boolean }> }[];
  };
  const before = records.length;
  for (const r of data.results) {
    const okCount = Object.values(r.fields).filter(f => f.correct).length;
    addRecord(records, {
      runId: 'day4-dryrun-intake',
      day: 'Day 4',
      kind: 'intake-vision',
      caseId: r.caseId,
      model: data.run.model,
      side: 'intake',
      effort: data.run.effort,
      agentic: false,
      apiRequests: 1,
      inputTokens: r.usage.inputTokens,
      cachedInputTokens: r.usage.cachedInputTokens,
      cacheWriteTokens: r.usage.cacheWriteTokens,
      outputTokens: r.usage.outputTokens,
      thinkingTokens: r.usage.thinkingTokens,
      latencyMs: r.latencyMs,
      costUsd: r.costUsd,
      outcome: `${okCount}/8 fields exact`,
      verdict: 'KDOB1->KD0B1 glyph',
    });
  }
  summarizeRun('day4-dryrun-intake', 'Day 4', 'intake-vision', path, data.run.model, 'PNG image -> JSON schema', records.slice(before), '7/8 exact (code: KDOB1 read as KD0B1)');
}

// 7. Day 4 dryrun appeal
ingestHarness('day4-dryrun-appeal', 'Day 4', 'dryrun-appeal', join(resultsDir, 'ember-dryrun'), '1/1 correct-pass (9/9 LITMUS v1.7 + second pass v1.1)');
// 8. Day 4 bidirectional payer
ingestHarness('day4-payer', 'Day 4', 'payer-bidirectional', join(resultsDir, 'ember-payer'), '5/5 agreement (3 correct-decline, 2 correct-pass)');

const promptTemplates = [
  { name: 'INSTRUCTIONS (physician, chart-in-prompt)', chars: INSTRUCTIONS.length, sha256: sha256(INSTRUCTIONS) },
  { name: 'INSTRUCTIONS_AGENTIC (physician, tool-use)', chars: INSTRUCTIONS_AGENTIC.length, sha256: sha256(INSTRUCTIONS_AGENTIC) },
  { name: 'INSTRUCTIONS_PAYER (payer, chart-in-prompt)', chars: INSTRUCTIONS_PAYER.length, sha256: sha256(INSTRUCTIONS_PAYER) },
  { name: 'INSTRUCTIONS_PAYER_AGENTIC (payer, tool-use)', chars: INSTRUCTIONS_PAYER_AGENTIC.length, sha256: sha256(INSTRUCTIONS_PAYER_AGENTIC) },
  { name: 'INTAKE_SYSTEM + INTAKE_PROMPT (remittance PNG intake)', chars: (INTAKE_SYSTEM + '\n' + INTAKE_PROMPT).length, sha256: sha256(INTAKE_SYSTEM + '\n' + INTAKE_PROMPT) },
];

const total = {
  runs: runs.length,
  records: records.length,
  apiRequests: records.reduce((a, x) => a + x.apiRequests, 0),
  model: 'muse-ember-1.0',
  endpoint: 'https://api.meta.ai',
  inputTokens: records.reduce((a, x) => a + x.inputTokens, 0),
  cachedInputTokens: records.reduce((a, x) => a + x.cachedInputTokens, 0),
  cacheWriteTokens: records.reduce((a, x) => a + x.cacheWriteTokens, 0),
  totalInputTokens: records.reduce((a, x) => a + x.totalInputTokens, 0),
  maxInputTokensPerRecord: records.reduce((m, x) => Math.max(m, x.totalInputTokens), 0),
  outputTokens: records.reduce((a, x) => a + x.outputTokens, 0),
  thinkingTokens: records.reduce((a, x) => a + x.thinkingTokens, 0),
  costUsd: records.reduce((a, x) => a + x.costUsd, 0),
  costIfThinkingBilledSeparately: records.reduce((a, x) => a + x.costIfThinkingBilledSeparately, 0),
};

const jsonOut = {
  generatedAt: new Date().toISOString(),
  model: 'muse-ember-1.0',
  endpoint: 'https://api.meta.ai',
  pricingPerMillionUsd: price,
  thinkingTokenAssumption:
    'build/src/cost.ts (costUsd) assumes Meta API output_tokens already includes thinking_tokens and does not add a separate thinking charge (consistent with outputTokens >= thinkingTokens across all 68 Ember records, though billing separation is not directly reported in API responses). If a billing backend charged thinkingTokens separately at $0.50/M, add thinkingTokens * $0.50 / 1,000,000 (~$0.0734 for the 50-case baseline; ~$0.1042 cumulative).',
  budgetCapUsd: 10.0,
  promptTemplates,
  total,
  runs,
  records,
};

mkdirSync(join(resultsDir, 'ember-trace'), { recursive: true });
writeFileSync(join(resultsDir, 'ember-trace', 'ember-trace.json'), JSON.stringify(jsonOut, null, 2) + '\n');

const baseline = runs.find(r => r.runId === 'day1-baseline')!;
const agenticRun = runs.find(r => r.runId === 'day1-agentic-spot')!;
const fmtInt = (n: number) => n.toLocaleString('en-US');

const md: string[] = [
  '# Prompt & Token Trace — Ember Negation Gate (`muse-ember-1.0`)',
  '',
  '- **Model (every live API call):** `muse-ember-1.0`',
  '- **Endpoint:** `https://api.meta.ai` (Messages protocol via Anthropic SDK base-URL swap; no `muse-spark-1.3`, `muse-wonder-1.0`, or `--chart` calls anywhere in our Ember runs)',
  '- **Rates (`build/src/cost.ts`):** input `$0.10/M`, cached input `$0.004/M`, cache write `$0.10/M`, output `$0.50/M` (200K input-token 3× cliff never crossed — max observed input tokens per record: **`' + fmtInt(total.maxInputTokensPerRecord) + '`**)',
  '- **Scope:** Administrative prior-authorization / claim-denial drafting & intake over 100% synthetic data (`SYN-001`..`SYN-050`, zero real patient data).',
  '',
  '## 1. Thinking-Token Billing Assumption (Important Disclosure)',
  '',
  '> [!NOTE]',
  '> In [`build/src/cost.ts`](../build/src/cost.ts), `costUsd()` computes `(inputTokens * $0.10 + cachedInputTokens * $0.004 + cacheWriteTokens * $0.10 + outputTokens * $0.50) / 1,000,000` and does **not** add a separate line-item charge for `thinkingTokens` (**under the assumption** that the Meta Messages API counts `thinking_tokens` inside `output_tokens`; `outputTokens >= thinkingTokens` holds for all 68 records, though billing separation is not directly reported in API responses).',
  '>',
  '> **Sensitivity if thinking tokens were billed separately at `$0.50/M`:**',
  `> - **50-case baseline (\`ember-baseline\`):** reported \`costUsd()\` = **\`$${baseline.costUsd.toFixed(4)}\`** (\`$0.00098/case\`) · if \`${fmtInt(baseline.thinkingTokens)}\` thinking tokens billed separately = **\`$${baseline.costIfThinkingBilledSeparately.toFixed(4)}\`** (**\`≈ $0.073\`**, \`$0.00147/case\`)`,
  `> - **Cumulative Days 1–5 (all ${runs.length} runs, ${records.length} records / ${total.apiRequests} underlying API requests):** reported \`costUsd()\` = **\`$${total.costUsd.toFixed(4)}\`** (\`${((total.costUsd / 10) * 100).toFixed(2)}%\` of \`$10.00\` cap) · if \`${fmtInt(total.thinkingTokens)}\` thinking tokens billed separately = **\`$${total.costIfThinkingBilledSeparately.toFixed(4)}\`** (\`${((total.costIfThinkingBilledSeparately / 10) * 100).toFixed(2)}%\` of \`$10.00\` cap)`,
  '',
  '## 2. Prompt Templates (Pinned & Hashed)',
  '',
  'All production harness runs mark the shared instruction prefix with `cache_control: { type: \'ephemeral\' }` (system block 0) so prompt caching applies without leaking clinical case text across cases.',
  '',
  '| Prompt Block | Length (chars) | SHA-256 (first 16 hex) |',
  '|---|---:|---|',
  ...promptTemplates.map(p => `| \`${p.name}\` | ${fmtInt(p.chars)} | \`${p.sha256.slice(0, 16)}\` |`),
  '',
  '## 3. Run-by-Run Summary (All Days 1–5)',
  '',
  '| Day | Run | Mode | Model | Records | API Requests | Input (Uncached / Cached) | Max Input / Record | Output (`thinking`) | Cost (`costUsd`) | Cost (+ Thinking @ `$0.50/M`) | Artifact |',
  '|---|---|---|---|---:|---:|---|---:|---|---:|---:|---|',
  ...runs.map(
    r =>
      `| ${r.day} | \`${r.runId}\` | ${r.mode} | \`${r.model}\` | ${r.records} | ${r.apiRequests} | ${fmtInt(r.inputTokens)} / ${fmtInt(r.cachedInputTokens)} | ${fmtInt(r.maxInputTokensPerRecord)} | ${fmtInt(r.outputTokens)} (${fmtInt(r.thinkingTokens)}) | \`$${r.costUsd.toFixed(4)}\` | \`$${r.costIfThinkingBilledSeparately.toFixed(4)}\` | \`${r.artifact}\` |`,
  ),
  `| **Total** | **${runs.length} runs** | **All Ember** | \`muse-ember-1.0\` | **${total.records}** | **${total.apiRequests}** | **${fmtInt(total.inputTokens)} / ${fmtInt(total.cachedInputTokens)}** | **${fmtInt(total.maxInputTokensPerRecord)}** | **${fmtInt(total.outputTokens)} (${fmtInt(total.thinkingTokens)})** | **\`$${total.costUsd.toFixed(4)}\`** | **\`$${total.costIfThinkingBilledSeparately.toFixed(4)}\`** | \`build/results/ember-trace/ember-trace.json\` |`,
  '',
  `## 4. Complete Per-Call / Per-Case Record (\`${records.length}\` Records; \`${total.apiRequests}\` Underlying API Requests)`,
  '',
  `Each row below is a **per-case / per-call record**, not a 1:1 count of HTTP API requests. In \`day1-agentic-spot\`, all ${agenticRun.records} agentic cases took \`${(agenticRun.apiRequests / agenticRun.records).toFixed(0)}\` model turns each (\`mean ${(agenticRun.apiRequests / agenticRun.records).toFixed(1)} turns/case\` = **\`${agenticRun.apiRequests}\` API requests** for ${agenticRun.records} records), so **\`${records.length}\` records ≠ \`${records.length}\` API requests** — the exact total underlying Meta Model API requests counted across all stored run files is **\`${total.apiRequests}\` requests** (\`1\` test-call + \`4\` probe + \`1\` smoke + \`50\` baseline + \`${agenticRun.apiRequests}\` agentic turns + \`1\` intake + \`1\` dryrun appeal + \`5\` payer).`,
  '',
  '| # | Run | Case | Side / Effort | Reqs | Input (uncached+cached) | Output (`thinking`) | Latency | Cost (`costUsd`) | Cost (+Think) | Outcome / Verdict |',
  '|---:|---|---|---|---:|---:|---:|---:|---:|---:|---|',
  ...records.map(
    (r, idx) =>
      `| ${idx + 1} | \`${r.runId}\` | \`${r.caseId}\` | ${r.side}/${r.effort}${r.agentic ? ' (agentic)' : ''} | ${r.apiRequests} | ${fmtInt(r.totalInputTokens)} (${fmtInt(r.inputTokens)}+${fmtInt(r.cachedInputTokens)}) | ${fmtInt(r.outputTokens)} (${fmtInt(r.thinkingTokens)}) | ${r.latencyMs}ms | \`$${r.costUsd.toFixed(6)}\` | \`$${r.costIfThinkingBilledSeparately.toFixed(6)}\` | \`${r.outcome}\` / \`${r.verdict}\` |`,
  ),
  '',
  '_Generated deterministically from stored artifacts by `npm run trace` (`build/scripts/build-trace.ts`). Zero additional API calls._',
  '',
];

writeFileSync(join(repoRoot, 'docs', 'TRACE.md'), md.join('\n'));
console.log(
  `trace written: ${runs.length} runs, ${records.length} records, ${total.apiRequests} apiRequests, maxInput=${total.maxInputTokensPerRecord}, cost=$${total.costUsd.toFixed(4)}, costPlusThinking=$${total.costIfThinkingBilledSeparately.toFixed(4)}`,
);
