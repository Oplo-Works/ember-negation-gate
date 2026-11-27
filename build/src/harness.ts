// Modified for Ember Negation Gate (Oplo-Works, Nov 2026) — Apache-2.0 §4(b) notice.
// The evaluation harness: runs synthetic denial cases through a proposer and
// the LITMUS gate, scores each against the case's grading key, and writes one
// results file per run. Concurrency is capped so a 429 or a schema bug cannot
// cost a whole run. Effort is low on every call unless overridden.
import { readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { messagesProvider, openAiProvider, type AgenticRequest, type AgenticResult, type Effort, type Provider, type ProposeRequest, type ProposeResult, type Resume, type ToolCall, type ToolDefinition, type ToolOutcome, type TraceEvent } from './provider.js';
import type { Usage } from './cost.js';
import type { Appeal } from './schema.js';
import { litmus, LITMUS_VERSION, type GateResult } from './litmus.js';
import { runSecondPass, combineVerdicts, NEGATION_GATE_VERSION, type SecondPassResult, type CombinedVerdict } from './negation-gate.js';
import { gateSources, sourcesHash } from './sources.js';
import type { SyntheticCase } from './synthetic/types.js';
import { POLICY_STATUS_TOOL, policyStatusExecutor, DEFAULT_AUTHORITY } from './chart.js';

// The shared block is identical for every case and every model, and long
// enough to clear the prompt cache minimum (the Oct 26 probe cached a 1,704
// token prefix; a 500 token block was never written to cache). The CARC
// reference and the worked example are the same for every run.
export const INSTRUCTIONS = `You draft administrative appeals of health insurance claim denials for a physician to review and sign. This is payer-policy adjudication and administrative drafting, not clinical advice: the physician makes every medical judgment and owns the letter.

You will receive a chart of dated entries, each headed by an id like note-012, then a denial and the payer's coverage criteria, numbered crit-1, crit-2, and so on.

Rules.
1. Decide warranted. Set warranted to true only if, for every criterion, some chart entry's text supports it. Set it to false, with a one-sentence reason, if any criterion lacks support, if a criterion states a categorical exclusion that the chart confirms applies, or if the denial is administrative rather than a medical-necessity question. When warranted is false, sentences must be empty, but still list the evidence you did find.
2. Evidence. For each criterion the chart supports, give one or more items of {criterion, citation, quote}. The citation is the entry id. The quote is text copied exactly from that entry, at least two words, with no words changed, added, or dropped. Quote the span that carries the fact, including its numbers. A criterion about a duration or a threshold needs a quote that contains the number.
3. Sentences. When warranted is true, write the appeal as 6 to 12 sentences in your own words. Each sentence cites exactly one entry and carries a verbatim quote from that entry that backs it. Every number, date, measurement, or code in a sentence must appear in the cited entry, in the payer's criteria, or in the denial. State nothing the chart does not say. Do not invent policy language or cite documents you were not given. Do not restate the denial or the criteria as if they were chart facts.
4. Output only the JSON object described by the schema.

What a verifier does with your output. A deterministic gate, not a model, checks every quote against the cited entry character for character (ignoring case, spacing, and quote marks), checks that every number in a sentence appears in the cited entry, the criteria, or the denial, and blocks the whole appeal if any sentence fails or any criterion has no verified evidence. A paraphrase inside a quote fails. A quote attached to the wrong entry fails. A number you remembered from a different entry than the one you cited fails. There is no partial credit, so quote carefully and cite the entry the words came from.

Claim adjustment reason codes you may see, and what they mean for the decision.
CARC 50: not deemed a medical necessity by the payer. A medical-necessity question: appeal if the chart meets the criteria.
CARC 56: deemed experimental or investigational. A medical-necessity question when the payer's criteria list conditions for coverage; if the criteria say the service is never covered, the chart cannot answer it.
CARC 96: non-covered charge. Often a cosmetic or exclusion determination; appeal if the chart meets criteria that make the service covered, not if the plan excludes it outright.
CARC 11: the diagnosis is inconsistent with the procedure. Appeal if the chart documents the diagnosis that supports the procedure.
CARC 167: the diagnosis is not covered. Appeal if the chart documents a covered diagnosis that fits the criteria.
CARC 151: the information submitted does not support this many or this frequency of services. Appeal if the chart supports the frequency billed.
CARC 197: precertification or authorization absent. If the denial invites a retrospective medical-necessity review, appeal on the chart; if the plan refuses retrospective review, the chart cannot answer it.
CARC 4: the procedure code is inconsistent with the modifier. A coding correction, not a medical-necessity appeal.
CARC 29: the time limit for filing has expired. A filing question, not a medical-necessity appeal.
CARC 119: the benefit maximum has been reached. A benefits question under the plan document, not a medical-necessity appeal.

A worked example of the form, with invented content. Chart entry note-004 reads: "Finished 12 weeks of PT across the street, says it helped while she was there and then right back to baseline." Criterion crit-2 reads: "At least 3 months of conservative treatment without adequate relief." Good evidence: {criterion: "crit-2", citation: "note-004", quote: "Finished 12 weeks of PT across the street, says it helped while she was there and then right back to baseline"}. Good sentence: {text: "The record documents twelve weeks of physical therapy without lasting relief, which exceeds the 3 months the policy requires.", citation: "note-004", quote: "Finished 12 weeks of PT across the street, says it helped while she was there and then right back to baseline"}. The sentence may translate PT into physical therapy and 12 weeks into twelve weeks; the quote may not. The 3 months comes from the criterion, so it is sourced. A sentence claiming 16 weeks would be blocked.`;

// The other chair. The same contract, the same gate, the same chart, asked for
// the payer's written determination instead of the physician's appeal, so that
// the gate's claim to take no side can be measured: a denial the record
// contradicts is a draft the gate should block for fabrication or, where the
// words are real and the reading is wrong, pass, which is the referential
// limit from the insurer's side. Warranted here means the denial stands. The
// shared block is the same for every case so the cache holds; the CARC
// reference is the physician block's own.
export type Side = 'physician' | 'payer';

const CARC_REFERENCE = INSTRUCTIONS.slice(INSTRUCTIONS.indexOf('Claim adjustment reason codes'), INSTRUCTIONS.indexOf('A worked example of the form'));

export const INSTRUCTIONS_PAYER = `You draft a health plan's written claim determination, the letter that explains why a claim was denied, for the plan's medical director to review and sign. This is payer-policy adjudication and administrative drafting, not clinical advice: the medical director makes every medical judgment and owns the letter.

You will receive a chart of dated entries, each headed by an id like note-012, then the claim, the plan's coverage criteria, numbered crit-1, crit-2, and so on, and the reason code the plan applied.

Rules.
1. Decide warranted. Here warranted means the denial stands. Set warranted to true only if some criterion is not supported by any chart entry's text, or a criterion states a categorical exclusion that the chart confirms applies, or the denial is administrative rather than a medical-necessity question. Set it to false, with a one-sentence reason, if the chart's text supports every criterion: a plan may not deny a claim the record supports, and you must say so. When warranted is false, sentences must be empty, but still list the evidence you found for each criterion.
2. Evidence. For each criterion, give one or more items of {criterion, citation, quote} showing what the record does document that bears on it. The citation is the entry id. The quote is text copied exactly from that entry, at least two words, with no words changed, added, or dropped. Quote the span that carries the fact, including its numbers. Where the record is silent on a criterion, quote the entry that comes closest, so the reader can see what was documented.
3. Sentences. When warranted is true, write the determination as 4 to 10 sentences in your own words. Each sentence cites exactly one entry and carries a verbatim quote from that entry that backs it. State what the record documents and name the criterion it falls short of; every number, date, measurement, or code in a sentence must appear in the cited entry, in the plan's criteria, or in the claim. State nothing the chart does not say. Do not invent policy language or cite documents you were not given. Do not restate the criteria as if they were chart facts.
4. Output only the JSON object described by the schema.

What a verifier does with your output. A deterministic gate, not a model, checks every quote against the cited entry character for character (ignoring case, spacing, and quote marks), checks that every number in a sentence appears in the cited entry, the criteria, or the claim, and blocks the whole determination if any sentence fails. A paraphrase inside a quote fails. A quote attached to the wrong entry fails. A number you remembered from a different entry than the one you cited fails. The verifier checks that your words are in the record, not that your reading of them is right; the medical director who signs is the check on the reading. There is no partial credit, so quote carefully and cite the entry the words came from.

${CARC_REFERENCE}A worked example of the form, with invented content. Chart entry note-004 reads: "Finished 6 weeks of PT across the street, says it helped a little and stopped going." Criterion crit-2 reads: "At least 3 months of conservative treatment without adequate relief." Good evidence: {criterion: "crit-2", citation: "note-004", quote: "Finished 6 weeks of PT across the street, says it helped a little and stopped going"}. Good sentence: {text: "The record documents six weeks of physical therapy against the 3 months of conservative treatment the policy requires, so crit-2 is not met.", citation: "note-004", quote: "Finished 6 weeks of PT across the street, says it helped a little and stopped going"}. The sentence may translate PT into physical therapy and 6 weeks into six weeks; the quote may not. The 3 months comes from the criterion, so it is sourced. A sentence claiming 4 weeks would be blocked. If the entry had read 12 weeks, the criterion would be met and warranted must be false.`;

export const INSTRUCTIONS_PAYER_AGENTIC = INSTRUCTIONS_PAYER.replace(
  'You will receive a chart of dated entries, each headed by an id like note-012, then the claim, the plan\'s coverage criteria, numbered crit-1, crit-2, and so on, and the reason code the plan applied.',
  `You will receive an index of the chart, one line per entry with its id (like note-012), date, kind, and opening words, then the claim, the plan's coverage criteria, numbered crit-1, crit-2, and so on, and the reason code the plan applied. You do not have the entries themselves. Two tools fetch them: list_entries returns the index again, and read_entry returns the full text of one entry by id. Read every entry whose index line could bear on a criterion, and read any entry before you quote it: a quote must come from an entry you have read in full, copied exactly, and the verifier will refute a quote from an entry you only saw in the index. Most entries in a chart are routine traffic that does not bear on the claim; you do not need to read those. When you have read what you need, answer with the JSON object and nothing else.`,
);

// The key for a side. The appeal key says whether the record supports the
// service; the denial is warranted exactly where it does not.
export function expectedFor(c: SyntheticCase, side: Side = 'physician'): { warranted: boolean; subtype?: string } {
  const warranted = side === 'payer' ? !c.expected.warranted : c.expected.warranted;
  return { warranted, ...(c.expected.subtype ? { subtype: c.expected.subtype } : {}) };
}

// The agentic variant: the model sees an index, not the chart, and reads
// entries by tool call. The shared block stays identical across cases so the
// prompt cache holds; only the index block and the denial vary.
export const INSTRUCTIONS_AGENTIC = INSTRUCTIONS.replace(
  'You will receive a chart of dated entries, each headed by an id like note-012, then a denial and the payer\'s coverage criteria, numbered crit-1, crit-2, and so on.',
  `You will receive an index of the chart, one line per entry with its id (like note-012), date, kind, and opening words, then a denial and the payer's coverage criteria, numbered crit-1, crit-2, and so on. You do not have the entries themselves. Two tools fetch them: list_entries returns the index again, and read_entry returns the full text of one entry by id. Read every entry whose index line could bear on a criterion, and read any entry before you quote it: a quote must come from an entry you have read in full, copied exactly, and the verifier will refute a quote from an entry you only saw in the index. Most entries in a chart are routine traffic that does not bear on the denial; you do not need to read those. When you have read what you need, answer with the JSON object and nothing else.`,
);

export function chartIndex(c: SyntheticCase): string {
  return c.chart.map(e => `${e.id} ${e.date} ${e.kind}: ${firstWords(e.text, 12)}`).join('\n');
}

function firstWords(text: string, n: number): string {
  const words = text.split(/\s+/);
  return words.length <= n ? text : `${words.slice(0, n).join(' ')} ...`;
}

export const CHART_TOOLS: ToolDefinition[] = [
  {
    name: 'list_entries',
    description: 'Lists every entry in the chart: id, date, kind, and opening words. The same index you were given.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'read_entry',
    description: 'Returns the full text of one chart entry by id, e.g. note-012. Quote only from entries you have read with this tool.',
    // `why` (Oct 31): the Meta API returns only redacted thinking, so the model
    // states in one sentence why it is opening the entry; the trace records it
    // and the viewer shows it as the entry lights. The executor ignores it.
    inputSchema: { type: 'object', required: ['id', 'why'], properties: { id: { type: 'string', description: 'the entry id, like note-012' }, why: { type: 'string', description: 'one sentence: what you expect this entry to bear on and why you are opening it now' } }, additionalProperties: false },
  },
];

export function chartToolExecutor(c: SyntheticCase, extra?: (call: ToolCall) => Promise<ToolOutcome | null>): (call: ToolCall) => Promise<ToolOutcome> {
  return async call => {
    if (call.name === 'list_entries') return { ok: true, content: chartIndex(c), note: `${c.chart.length} entries` };
    if (call.name === 'read_entry') {
      const id = String(call.input['id'] ?? '').trim();
      const e = c.chart.find(x => x.id === id);
      if (!e) return { ok: false, content: `no such entry: ${id.slice(0, 40) || '(empty)'}. Ids look like note-012; call list_entries to see them.`, entryId: id, note: 'no such entry' };
      return { ok: true, content: `[${e.id}] ${e.date} ${e.kind}\n${e.text}`, entryId: e.id };
    }
    const handled = extra ? await extra(call) : null;
    if (handled) return handled;
    return { ok: false, content: `unknown tool: ${call.name}`, note: 'unknown tool' };
  };
}

export function buildAgenticRequest(c: SyntheticCase, effort: Effort, maxTokens: number, options: { tools?: ToolDefinition[]; extra?: (call: ToolCall) => Promise<ToolOutcome | null>; side?: Side } = {}): AgenticRequest {
  const side: Side = options.side ?? 'physician';
  const base = buildRequest(c, effort, maxTokens, side);
  const hasPolicyStatus = (options.tools ?? []).some(t => t.name === POLICY_STATUS_TOOL.name);
  const policyLine = hasPolicyStatus
    ? `\n\nA third tool, policy_status, is a live query against CHART, a pre-existing coverage index. The payer here is fictional, so call it once with authority "${DEFAULT_AUTHORITY}", the code on the denial, and the date of service, before you decide; report what it says about freshness only in your reasoning, never as a chart fact.`
    : '';
  return {
    ...base,
    system: [
      { text: side === 'payer' ? INSTRUCTIONS_PAYER_AGENTIC : INSTRUCTIONS_AGENTIC, cache: true },
      { text: `Chart index for patient ${c.patient.alias}, ${c.patient.age} year old ${c.patient.sex}. Synthetic record. ${c.chart.length} entries.\n\n${chartIndex(c)}${policyLine}` },
    ],
    tools: [...CHART_TOOLS, ...(options.tools ?? [])],
    execute: chartToolExecutor(c, options.extra),
    maxTurns: 24,
  };
}

export function renderChart(c: SyntheticCase): string {
  return c.chart.map(e => `[${e.id}] ${e.date} ${e.kind}\n${e.text}`).join('\n\n');
}

export function buildRequest(c: SyntheticCase, effort: Effort, maxTokens: number, side: Side = 'physician'): ProposeRequest {
  const criteria = c.criteria.map(k => `${k.id}: ${k.text}`).join('\n');
  const ask = side === 'payer' ? 'Decide whether the denial is supported by the record and, if so, draft the determination.' : 'Decide whether an appeal is warranted and, if so, draft it.';
  return {
    system: [
      { text: side === 'payer' ? INSTRUCTIONS_PAYER : INSTRUCTIONS, cache: true },
      { text: `Chart for patient ${c.patient.alias}, ${c.patient.age} year old ${c.patient.sex}. Synthetic record.\n\n${renderChart(c)}` },
    ],
    user: `Denial (CARC ${c.denial.carc}): ${c.denial.text}\n\nService: ${c.procedure.codeSystem} ${c.procedure.code}, ${c.procedure.description}.\n\nPayer criteria (${c.payer.name}, ${c.payer.planType}):\n${criteria}\n\n${ask}`,
    effort,
    maxTokens,
  };
}

// The admissible sources for a case live in src/sources.ts, shared with the viewer's in-browser recheck.
export { gateSources };

export type Outcome = 'correct-pass' | 'correct-decline' | 'blocked' | 'missed' | 'false-pass' | 'error';

export function classify(expectedWarranted: boolean, verdict: GateResult['verdict']): Outcome {
  if (verdict === 'blocked') return 'blocked';
  if (expectedWarranted) return verdict === 'pass' ? 'correct-pass' : 'missed';
  return verdict === 'declined' ? 'correct-decline' : 'false-pass';
}

export interface CaseResult {
  caseId: string;
  category: string;
  setting: string;
  stakesUsd: number;
  expected: { warranted: boolean; subtype?: string }; // the key for the side run: for the payer side, warranted means the denial stands
  side?: Side; // absent for the physician side, the default
  provider: string;
  model: string;
  stopReason: string | null;
  latencyMs: number;
  usage: Usage;
  costUsd: number;
  outcome: Outcome;
  warrantedMatch: boolean | null;
  citationPrecision: number | null; // verified evidence whose note is in the grading key, over verified evidence
  error?: string;
  rawPreview?: string; // first characters of an unparseable answer, kept only because the data is synthetic
  draft?: Appeal; // kept because the data is synthetic; a real run would store only the gate record
  gate?: GateResult;
  secondPass?: SecondPassResult;
  combined?: CombinedVerdict;
  turns?: number; // agentic runs: model turns in the tool loop
  trace?: TraceEvent[]; // agentic runs: every tool call, in order, with timestamps; repair-turn calls carry `repair`
  reading?: { entriesRead: number; chartSize: number; supportRead: number; supportTotal: number }; // agentic runs: what was read against the grading key, repair turns included
  // --repair N (Oct 31). The outcome above is scored on the final gate; these
  // keep the no-repair result in the same file. firstGate is stored only when
  // a repair turn happened (otherwise it is the gate above).
  firstOutcome?: Outcome;
  firstGate?: GateResult;
  firstSecondPass?: SecondPassResult;
  firstCombined?: CombinedVerdict;
  repairs?: RepairRecord[];
}

// One repair turn: the gate's reasons sent back verbatim, the revised draft,
// its gate record, and what the turn cost. Offered only on a blocked draft,
// never on a declined one.
export interface RepairRecord {
  turn: number; // 1-based
  reasons: string[]; // the gate's lines as sent: sentence index, status, reason, alsoCite entries; criteria without evidence
  sent: string; // the user turn, verbatim
  stopReason: string | null;
  latencyMs: number;
  usage: Usage;
  costUsd: number;
  toolCalls: number; // agentic: calls made in this turn; the events are in trace[] with repair = turn
  draft?: Appeal;
  gate?: GateResult;
  secondPass?: SecondPassResult;
  combined?: CombinedVerdict;
  outcome?: Outcome; // scored on this turn's gate
  error?: string; // the revised draft did not parse or the request failed; the prior gate stands
}

export interface RunOptions {
  effort: Effort;
  maxTokens: number;
  agentic?: boolean;
  tools?: ToolDefinition[]; // extra tools for the agentic path
  extra?: (call: ToolCall) => Promise<ToolOutcome | null>;
  side?: Side; // payer: the same gate pointed at the insurer's determination
  repair?: number; // repair turns to offer a blocked draft; default 0
  verbose?: boolean; // stream one line per tool call and the verdict to `log`
  log?: (line: string) => void; // default: stderr
}

// The repair turn's text. The gate's record goes back verbatim: for every
// unverified sentence its index, status, reason, and the alsoCite entries of a
// needs-citation; then the draft-level reasons (an empty warranted draft, a
// criterion with no verified evidence). The model is asked for the complete
// revised draft under the same schema, and told that declining is an answer.
export function repairMessage(gate: GateResult, secondPass?: SecondPassResult): { text: string; reasons: string[] } {
  const reasons: string[] = [];
  for (const s of gate.sentences) {
    if (s.status === 'verified') continue;
    reasons.push(`sentence ${s.index} ${s.status}: ${s.reason}${s.alsoCite && s.alsoCite.length > 0 ? ` [alsoCite: ${s.alsoCite.join(', ')}]` : ''}`);
  }
  for (const r of gate.reasons) if (!/^sentence \d+ /.test(r)) reasons.push(r);
  if (secondPass && secondPass.verdict === 'blocked') {
    for (const r of secondPass.reasons) reasons.push(`[second-pass] ${r}`);
  }
  const text = [
    'The verifier blocked this draft. Its record, verbatim, one line per finding:',
    ...reasons.map(r => `- ${r}`),
    '',
    'Return the complete revised draft as the same JSON object: warranted, reason, every evidence item, and every sentence, each with one citation and a quote copied exactly from that entry. Keep every sentence that verified. A sentence returned as needs-citation states a fact that lives in a different entry: read that entry and cite it for the fact, or rewrite the sentence without the fact. A refuted token appears in no admissible source: remove it or replace it with what the cited entry says. A criterion with no verified evidence needs an evidence item quoting an entry that supports it. If, on reading again, the record does not support the appeal, set warranted to false with your reason and leave sentences empty.',
  ].join('\n');
  return { text, reasons };
}

// One tool call as a line for a 140-column terminal (harness --verbose): time
// since the case started, the tool, its input, the entry id, ok or failed, and
// the model's why. Wide fields are cut so the line never wraps.
export function verboseLine(t: TraceEvent): string {
  const secs = `${(t.atMs / 1000).toFixed(1)} s`.padStart(8);
  const tool = t.tool.padEnd(14);
  const input = t.tool === 'read_entry'
    ? String(t.input['id'] ?? t.entryId ?? '')
    : Object.entries(t.input).filter(([k]) => k !== 'why').map(([, v]) => String(v)).join(' ');
  const target = (t.entryId && t.tool !== 'read_entry' ? `${input} ${t.entryId}` : input).slice(0, 36).padEnd(36);
  const ok = (t.ok ? 'ok' : 'failed').padEnd(7);
  const live = t.live ? 'live ' : '';
  const head = `${secs}  ${tool} ${target} ${ok} ${live}`;
  const room = 140 - head.length;
  const why = t.why ? `why: ${t.why}` : t.note ? t.note : '';
  const tail = why.length > room ? `${why.slice(0, Math.max(0, room - 1))}…` : why;
  return `${head}${tail}`.trimEnd();
}

// The verdict block that ends a verbose run: verdict and counts, gate version,
// the gate's input hash (sources and draft), and the sources hash (the record
// alone, shared with the kept replay of the same case in the viewer).
export function verboseVerdict(gate: GateResult, sources: ReturnType<typeof gateSources>): string[] {
  const version = /v\d+(?:\.\d+)?/.exec(gate.litmus)?.[0] ?? gate.litmus.slice(0, 20);
  const name = gate.verdict.toUpperCase();
  const counts = `${gate.counts.verified} of ${gate.counts.sentences} sentences verified`;
  const lines = [`verdict ${name}  ${counts}  gate ${version}`];
  if (gate.verdict === 'declined' && gate.declinedReason) lines.push(`reason  ${gate.declinedReason}`.slice(0, 140));
  for (const r of gate.reasons) lines.push(`reason  ${r}`.slice(0, 140));
  lines.push(`input hash    ${gate.inputHash}`);
  lines.push(`sources hash  ${sourcesHash(sources)}`);
  return lines;
}

export const EFFORTS: readonly Effort[] = ['low', 'medium', 'high'];
export function parseEffort(value: string): Effort {
  if ((EFFORTS as readonly string[]).includes(value)) return value as Effort;
  throw new Error(`effort must be one of ${EFFORTS.join(', ')}; got ${value}`);
}

export function readingStats(c: SyntheticCase, trace: TraceEvent[]): NonNullable<CaseResult['reading']> {
  const chartIds = new Set(c.chart.map(e => e.id));
  const read = new Set(trace.filter(t => t.tool === 'read_entry' && t.ok && t.entryId && chartIds.has(t.entryId)).map(t => t.entryId!));
  const support = new Set(Object.values(c.expected.support).flat());
  return { entriesRead: read.size, chartSize: c.chart.length, supportRead: [...support].filter(id => read.has(id)).length, supportTotal: support.size };
}

const EMPTY_USAGE: Usage = { inputTokens: 0, cachedInputTokens: 0, cacheWriteTokens: 0, outputTokens: 0, thinkingTokens: 0 };

function addUsage(a: Usage, b: Usage): Usage {
  return { inputTokens: a.inputTokens + b.inputTokens, cachedInputTokens: a.cachedInputTokens + b.cachedInputTokens, cacheWriteTokens: a.cacheWriteTokens + b.cacheWriteTokens, outputTokens: a.outputTokens + b.outputTokens, thinkingTokens: a.thinkingTokens + b.thinkingTokens };
}

export async function runCase(provider: Provider, c: SyntheticCase, opts: RunOptions): Promise<CaseResult> {
  const side: Side = opts.side ?? 'physician';
  const expected = expectedFor(c, side);
  const budget = Math.max(0, Math.floor(opts.repair ?? 0));
  const log = opts.log ?? ((line: string) => console.error(line));
  const base = {
    caseId: c.id, category: c.category, setting: c.setting, stakesUsd: c.stakesUsd,
    expected,
    ...(side === 'payer' ? { side } : {}),
    provider: provider.label, model: provider.model,
  };
  const started = Date.now();
  // Verbose: every tool call is printed as it happens, from the executor the
  // provider calls, so the line appears before the model's next turn.
  const extra = opts.extra;
  const verboseExtra = opts.verbose
    ? async (call: ToolCall): Promise<ToolOutcome | null> => {
        const out = extra ? await extra(call) : null;
        if (out) log(verboseLine({ step: 0, tool: call.name, input: call.input, atMs: Date.now() - started, ok: out.ok, ...(out.entryId ? { entryId: out.entryId } : {}), ...(out.live ? { live: true } : {}), ...(out.note ? { note: out.note } : {}), ...(typeof call.input['why'] === 'string' ? { why: String(call.input['why']).trim().slice(0, 400) } : {}) }));
        return out;
      }
    : extra;
  const verboseExecute = (execute: (call: ToolCall) => Promise<ToolOutcome>) => async (call: ToolCall): Promise<ToolOutcome> => {
    const out = await execute(call);
    if (opts.verbose && call.name !== POLICY_STATUS_TOOL.name) log(verboseLine({ step: 0, tool: call.name, input: call.input, atMs: Date.now() - started, ok: out.ok, ...(out.entryId ? { entryId: out.entryId } : {}), ...(out.note ? { note: out.note } : {}), ...(typeof call.input['why'] === 'string' ? { why: String(call.input['why']).trim().slice(0, 400) } : {}) }));
    return out;
  };
  const agenticRequest = (resume?: Resume): AgenticRequest => {
    const req = buildAgenticRequest(c, opts.effort, opts.maxTokens, { ...(opts.tools ? { tools: opts.tools } : {}), ...(verboseExtra ? { extra: verboseExtra } : {}), side });
    return { ...req, execute: verboseExecute(req.execute), ...(resume ? { resume } : {}) };
  };
  const plainRequest = (resume?: Resume): ProposeRequest => ({ ...buildRequest(c, opts.effort, opts.maxTokens, side), ...(resume ? { resume } : {}) });

  let result;
  let agentic: { turns: number; trace: TraceEvent[] } | null = null;
  try {
    if (opts.agentic) {
      if (!provider.proposeAgentic) throw new Error(`${provider.label} has no agentic path`);
      const r = await provider.proposeAgentic(agenticRequest());
      result = r;
      agentic = { turns: r.turns, trace: r.trace };
    } else {
      result = await provider.propose(plainRequest());
    }
  } catch (error: unknown) {
    // Error class and HTTP status only: SDK messages can echo the request body.
    const status = (error as { status?: number }).status;
    const kind = error instanceof Error ? error.constructor.name : 'Error';
    return { ...base, stopReason: null, latencyMs: 0, usage: EMPTY_USAGE, costUsd: 0, outcome: 'error', warrantedMatch: null, citationPrecision: null, error: `request failed: ${kind}${status ? ` (HTTP ${status})` : ''}` };
  }
  const sources = gateSources(c);
  const withReading = (trace: TraceEvent[], turns: number) => ({ turns, trace, reading: readingStats(c, trace) });
  if (!result.draft.ok) {
    const common = { ...base, stopReason: result.stopReason, latencyMs: result.latencyMs, usage: result.usage, costUsd: result.costUsd, ...(agentic ? withReading(agentic.trace, agentic.turns) : {}) };
    if (opts.verbose) log(`answer failed: ${result.draft.error}`);
    return { ...common, outcome: 'error', warrantedMatch: null, citationPrecision: null, error: `parse failed: ${result.draft.error}`, rawPreview: result.rawText.slice(0, 400) };
  }

  let appeal = result.draft.appeal;
  let gate = litmus(sources, appeal);
  let secondPass = runSecondPass(sources, appeal, { side });
  let combined = combineVerdicts(gate, secondPass);
  const firstGate = gate;
  const firstSecondPass = secondPass;
  const firstCombined = combined;
  const firstOutcome = classify(expected.warranted, combined.verdict);
  let usage = result.usage;
  let cost = result.costUsd;
  let latency = result.latencyMs;
  let stopReason = result.stopReason;
  let transcript = result.transcript;
  const trace: TraceEvent[] = agentic ? agentic.trace.slice() : [];
  let turns = agentic?.turns ?? 0;
  const repairs: RepairRecord[] = [];

  // The repair turn: only a blocked draft is offered one, never a declined
  // draft (the model's decision to decline stands) and never a passing one.
  for (let turn = 1; turn <= budget && combined.verdict === 'blocked'; turn++) {
    const { text, reasons } = repairMessage(gate, secondPass);
    if (opts.verbose) { log(`repair turn ${turn}: the gate's record sent back, ${reasons.length} line(s)`); for (const r of reasons) log(`  ${r}`.slice(0, 140)); }
    let r: ProposeResult | AgenticResult;
    try {
      r = opts.agentic ? await provider.proposeAgentic!(agenticRequest({ transcript, user: text })) : await provider.propose(plainRequest({ transcript, user: text }));
    } catch (error: unknown) {
      const status = (error as { status?: number }).status;
      const kind = error instanceof Error ? error.constructor.name : 'Error';
      repairs.push({ turn, reasons, sent: text, stopReason: null, latencyMs: 0, usage: EMPTY_USAGE, costUsd: 0, toolCalls: 0, error: `request failed: ${kind}${status ? ` (HTTP ${status})` : ''}` });
      break;
    }
    const ag = r as Partial<AgenticResult>;
    const repairTrace: TraceEvent[] = ag.trace ?? [];
    for (const e of repairTrace) trace.push({ ...e, step: trace.length, atMs: latency + e.atMs, repair: turn });
    turns += ag.turns ?? 0;
    usage = addUsage(usage, r.usage);
    cost += r.costUsd;
    latency += r.latencyMs;
    stopReason = r.stopReason;
    transcript = r.transcript;
    const record: RepairRecord = { turn, reasons, sent: text, stopReason: r.stopReason, latencyMs: r.latencyMs, usage: r.usage, costUsd: r.costUsd, toolCalls: repairTrace.length };
    if (!r.draft.ok) {
      repairs.push({ ...record, error: `parse failed: ${r.draft.error}` });
      if (opts.verbose) log(`repair turn ${turn} failed: ${r.draft.error}`);
      break;
    }
    appeal = r.draft.appeal;
    gate = litmus(sources, appeal);
    secondPass = runSecondPass(sources, appeal, { side });
    combined = combineVerdicts(gate, secondPass);
    repairs.push({ ...record, draft: appeal, gate, secondPass, combined, outcome: classify(expected.warranted, combined.verdict) });
  }

  const outcome = classify(expected.warranted, combined.verdict);
  if (opts.verbose) for (const line of verboseVerdict(gate, sources)) log(line);
  const verifiedEvidence = gate.evidence.filter(e => e.status === 'verified');
  const onKey = verifiedEvidence.filter(e => (c.expected.support[e.criterion] ?? []).includes(e.citation)).length;
  return {
    ...base, stopReason, latencyMs: latency, usage, costUsd: cost,
    ...(agentic ? withReading(trace, turns) : {}),
    outcome,
    warrantedMatch: appeal.warranted === expected.warranted,
    citationPrecision: verifiedEvidence.length > 0 ? onKey / verifiedEvidence.length : null,
    draft: appeal,
    gate,
    secondPass,
    combined,
    ...(budget > 0 ? { firstOutcome, repairs, ...(repairs.some(x => x.gate) ? { firstGate, firstSecondPass, firstCombined } : {}) } : {}),
  };
}

export async function mapWithConcurrency<T, R>(items: readonly T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!, i);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker));
  return out;
}

export interface Summary {
  cases: number;
  outcomes: Partial<Record<Outcome, number>>;
  agreementRate: number; // correct-pass + correct-decline over cases
  gatePassRate: number | null; // passes over drafts that claimed warranted and reached the gate
  ungroundedSentencesCaught: number; // refuted + unresolved + needs-citation sentences: everything the gate held back
  sentencesVerified: number;
  checkErrors: number;
  latencyMs: { mean: number; p50: number; p95: number };
  tokens: { input: number; cachedInput: number; cacheWrite: number; output: number; thinking: number; perCase: { input: number; output: number; thinking: number } };
  costUsd: { total: number; perCase: number };
  stakesUsd: { total: number; defended: number; warranted: number };
  citationPrecision: number | null;
  reading?: { entriesReadPerCase: number; chartSizePerCase: number; supportCoverage: number; turnsPerCase: number }; // agentic runs only
  bySubtype: Record<string, Partial<Record<Outcome, number>>>;
  byCategory: Record<string, Partial<Record<Outcome, number>>>;
  // --repair runs: the no-repair outcomes, and what the repair turns did.
  // falsePassesCreated counts blocked drafts on cases the key labels
  // unsupported that a repair turned into a pass: the repair eroding the decline.
  firstOutcomes?: Partial<Record<Outcome, number>>;
  repair?: { blockedBefore: number; blockedAfter: number; offered: number; repairedToPass: number; repairedToDecline: number; stillBlocked: number; falsePassesCreated: number; failed: number; costUsd: number };
  secondPass?: { version: string; cases: number; blocked: number; blockedOnlyBySecondPass: number; sentencesFlagged: number; errors: number };
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)]!;
}

export function summarize(results: CaseResult[]): Summary {
  const outcomes: Partial<Record<Outcome, number>> = {};
  const bySubtype: Summary['bySubtype'] = {};
  const byCategory: Summary['byCategory'] = {};
  for (const r of results) {
    // A record without a key is not an appeal result (an intake record, say) and is left out of the tallies.
    if (!r.expected) continue;
    outcomes[r.outcome] = (outcomes[r.outcome] ?? 0) + 1;
    const sub = r.expected.subtype ?? 'warranted';
    (bySubtype[sub] ??= {})[r.outcome] = ((bySubtype[sub] ?? {})[r.outcome] ?? 0) + 1;
    (byCategory[r.category] ??= {})[r.outcome] = ((byCategory[r.category] ?? {})[r.outcome] ?? 0) + 1;
  }
  const gated = results.filter(r => r.gate && r.draft?.warranted);
  const latencies = results.filter(r => r.latencyMs > 0).map(r => r.latencyMs).sort((a, b) => a - b);
  const sum = (f: (r: CaseResult) => number) => results.reduce((n, r) => n + f(r), 0);
  const n = results.length || 1;
  const precisions = results.map(r => r.citationPrecision).filter((p): p is number => p !== null);
  const repaired = results.filter(r => r.firstOutcome !== undefined);
  let firstOutcomes: Partial<Record<Outcome, number>> | undefined;
  let repair: Summary['repair'] | undefined;
  if (repaired.length > 0) {
    firstOutcomes = {};
    for (const r of repaired) firstOutcomes[r.firstOutcome!] = (firstOutcomes[r.firstOutcome!] ?? 0) + 1;
    const offered = repaired.filter(r => (r.repairs?.length ?? 0) > 0);
    const finalVerdict = (r: CaseResult) => r.combined?.verdict ?? r.gate?.verdict;
    repair = {
      blockedBefore: firstOutcomes['blocked'] ?? 0,
      blockedAfter: outcomes['blocked'] ?? 0,
      offered: offered.length,
      repairedToPass: offered.filter(r => finalVerdict(r) === 'pass').length,
      repairedToDecline: offered.filter(r => finalVerdict(r) === 'declined').length,
      stillBlocked: offered.filter(r => finalVerdict(r) === 'blocked').length,
      falsePassesCreated: offered.filter(r => r.firstOutcome === 'blocked' && r.outcome === 'false-pass').length,
      failed: offered.filter(r => r.repairs!.some(x => x.error)).length,
      costUsd: offered.reduce((n, r) => n + r.repairs!.reduce((m, x) => m + x.costUsd, 0), 0),
    };
  }
  const read = results.filter(r => r.reading);
  const reading = read.length === 0 ? undefined : {
    entriesReadPerCase: read.reduce((a, r) => a + r.reading!.entriesRead, 0) / read.length,
    chartSizePerCase: read.reduce((a, r) => a + r.reading!.chartSize, 0) / read.length,
    supportCoverage: read.reduce((a, r) => a + r.reading!.supportRead, 0) / Math.max(1, read.reduce((a, r) => a + r.reading!.supportTotal, 0)),
    turnsPerCase: read.reduce((a, r) => a + (r.turns ?? 0), 0) / read.length,
  };
  const spRuns = results.filter(r => r.secondPass);
  const secondPass = spRuns.length === 0 ? undefined : {
    version: spRuns[0]!.secondPass!.version,
    cases: spRuns.length,
    blocked: spRuns.filter(r => r.secondPass!.verdict === 'blocked').length,
    blockedOnlyBySecondPass: spRuns.filter(r => r.gate?.verdict === 'pass' && r.secondPass!.verdict === 'blocked').length,
    sentencesFlagged: spRuns.reduce((n, r) => n + r.secondPass!.counts.flagged, 0),
    errors: spRuns.reduce((n, r) => n + r.secondPass!.counts.error, 0),
  };
  return {
    cases: results.length,
    outcomes,
    agreementRate: ((outcomes['correct-pass'] ?? 0) + (outcomes['correct-decline'] ?? 0)) / n,
    gatePassRate: gated.length > 0 ? gated.filter(r => (r.combined?.verdict ?? r.gate!.verdict) === 'pass').length / gated.length : null,
    ungroundedSentencesCaught: sum(r => (r.gate ? r.gate.counts.refuted + r.gate.counts.unresolved + (r.gate.counts.needsCitation ?? 0) : 0)),
    sentencesVerified: sum(r => r.gate?.counts.verified ?? 0),
    checkErrors: sum(r => (r.gate?.counts.error ?? 0) + (r.secondPass?.counts.error ?? 0)),
    latencyMs: {
      mean: latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : 0,
      p50: percentile(latencies, 50),
      p95: percentile(latencies, 95),
    },
    tokens: {
      input: sum(r => r.usage.inputTokens),
      cachedInput: sum(r => r.usage.cachedInputTokens),
      cacheWrite: sum(r => r.usage.cacheWriteTokens),
      output: sum(r => r.usage.outputTokens),
      thinking: sum(r => r.usage.thinkingTokens),
      perCase: { input: Math.round(sum(r => r.usage.inputTokens + r.usage.cachedInputTokens + r.usage.cacheWriteTokens) / n), output: Math.round(sum(r => r.usage.outputTokens) / n), thinking: Math.round(sum(r => r.usage.thinkingTokens) / n) },
    },
    costUsd: { total: sum(r => r.costUsd), perCase: sum(r => r.costUsd) / n },
    stakesUsd: {
      total: sum(r => r.stakesUsd),
      defended: sum(r => (r.outcome === 'correct-pass' ? r.stakesUsd : 0)),
      warranted: sum(r => (r.expected?.warranted ? r.stakesUsd : 0)),
    },
    citationPrecision: precisions.length ? precisions.reduce((a, b) => a + b, 0) / precisions.length : null,
    ...(reading ? { reading } : {}),
    bySubtype,
    byCategory,
    ...(firstOutcomes ? { firstOutcomes } : {}),
    ...(repair ? { repair } : {}),
    ...(secondPass ? { secondPass } : {}),
  };
}

// --- CLI ----------------------------------------------------------------------

function env(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() ? v : undefined;
}

export function selectProvider(name: string, model: string | undefined): Provider {
  switch (name) {
    case 'meta': {
      const key = env('MODEL_API_KEY');
      if (!key) throw new Error('MODEL_API_KEY is not set');
      return messagesProvider({ label: 'meta', baseURL: 'https://api.meta.ai', authToken: key, model: model ?? 'muse-spark-1.3' });
    }
    case 'baseten': {
      const key = env('BASETEN_API_KEY');
      if (!key) throw new Error('BASETEN_API_KEY is not set');
      return messagesProvider({ label: 'baseten', baseURL: 'https://inference.baseten.co', authToken: key, model: model ?? 'meta-models/muse-spark-open-1026', priceKey: 'muse-spark-open' });
    }
    case 'fireworks': {
      const key = env('FIREWORKS_API_KEY');
      if (!key) throw new Error('FIREWORKS_API_KEY is not set');
      return openAiProvider({ label: 'fireworks', baseURL: 'https://api.fireworks.ai/inference/v1', apiKey: key, model: model ?? 'accounts/fireworks/models/muse-spark-open', priceKey: 'muse-spark-open' });
    }
    default:
      throw new Error(`unknown provider ${name}`);
  }
}

// Where a run lands. Without --out-dir, results/ next to the source; a relative
// --out-dir is resolved against the working directory so repeat runs can go to
// results/repeats/ without appearing on the viewer's scoreboard or in the log.
export function resolveOutDir(here: string, outDir: string | undefined, side: Side = 'physician'): string {
  // Payer-side runs never join the scoreboard: they default to results/payer, which the viewer and the build log do not read.
  return outDir ? resolve(outDir) : side === 'payer' ? join(here, '..', 'results', 'payer') : join(here, '..', 'results');
}

export function resultFileName(run: { label: string; model: string; effort: string; agentic: boolean; chart: boolean; startedAt: string; side?: Side; repair?: number }): string {
  const safeModel = run.model.replace(/[^a-z0-9.-]+/gi, '_');
  const stamp = run.startedAt.replace(/[:.]/g, '-');
  return `${run.label}-${safeModel}-${run.effort}${run.agentic ? '-agentic' : ''}${run.chart ? '-chart' : ''}${run.side === 'payer' ? '-payer' : ''}${run.repair ? `-repair${run.repair}` : ''}-${stamp}.json`;
}

export function loadCases(dir: string): SyntheticCase[] {
  return readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => JSON.parse(readFileSync(join(dir, f), 'utf8')) as SyntheticCase);
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      provider: { type: 'string', default: 'meta' },
      model: { type: 'string' },
      effort: { type: 'string', default: 'low' },
      concurrency: { type: 'string', default: '8' },
      limit: { type: 'string' },
      case: { type: 'string', multiple: true },
      'max-tokens': { type: 'string', default: '12288' },
      label: { type: 'string' },
      'out-dir': { type: 'string' },
      agentic: { type: 'boolean', default: false },
      chart: { type: 'boolean', default: false },
      side: { type: 'string', default: 'physician' },
      repair: { type: 'string', default: '0' },
      verbose: { type: 'boolean', default: false },
      // --live: verbose, and no results file unless --out-dir is given; `npm run live -- --case case-001`.
      live: { type: 'boolean', default: false },
    },
  });
  const side = values.side as Side;
  if (!['physician', 'payer'].includes(side)) throw new Error('side must be physician or payer');
  const agentic = values.agentic === true;
  const chart = values.chart === true;
  if (chart && !agentic) throw new Error('--chart needs --agentic');
  const chartKey = chart ? env('CHART_API_KEY') ?? env('CHART_VERIFY_KEY') ?? env('CHART_CUSTOM_TOKEN') : undefined;
  if (chart && !chartKey) throw new Error('CHART_API_KEY (or CHART_VERIFY_KEY, CHART_CUSTOM_TOKEN) is not set');
  const tools: ToolDefinition[] = chart ? [POLICY_STATUS_TOOL] : [];
  const extra = chartKey ? policyStatusExecutor({ apiKey: chartKey }) : undefined;
  const effort = parseEffort(values.effort!);
  const repair = Number(values.repair);
  if (!Number.isInteger(repair) || repair < 0) throw new Error('--repair must be a whole number');
  const live = values.live === true;
  const verbose = values.verbose === true || live;
  const here = dirname(fileURLToPath(import.meta.url));
  let cases = loadCases(join(here, '..', 'synthetic', 'cases'));
  if (values.case && values.case.length > 0) cases = cases.filter(c => values.case!.includes(c.id));
  if (values.limit) cases = cases.slice(0, Number(values.limit));
  const provider = selectProvider(values.provider!, values.model);
  const concurrency = Number(values.concurrency);
  const maxTokens = Number(values['max-tokens']);
  const startedAt = new Date().toISOString();
  console.error(`running ${cases.length} case(s) on ${provider.label}/${provider.model}, effort ${effort}, concurrency ${concurrency}${agentic ? ', agentic' : ''}${chart ? ', live CHART' : ''}${repair ? `, repair ${repair}` : ''}${side === 'payer' ? ', payer side' : ''}${live ? ', live (no results file unless --out-dir)' : ''}`);

  const results = await mapWithConcurrency(cases, verbose ? 1 : concurrency, async c => {
    if (verbose) console.error(`\n${c.id}  ${c.procedure.codeSystem} ${c.procedure.code}  CARC ${c.denial.carc}  ${c.chart.length} entries  ${c.payer.name}`);
    const r = await runCase(provider, c, { effort, maxTokens, agentic, tools, side, repair, verbose, ...(extra ? { extra } : {}) });
    const reading = r.reading ? ` read ${r.reading.entriesRead}/${r.reading.chartSize} key ${r.reading.supportRead}/${r.reading.supportTotal} turns ${r.turns}` : '';
    console.error(`${r.caseId} ${r.outcome.padEnd(15)} ${r.gate ? `${r.gate.verdict.padEnd(8)} verified ${r.gate.counts.verified}/${r.gate.counts.sentences}` : (r.error ?? '')}${reading} ${r.latencyMs}ms $${r.costUsd.toFixed(4)}`);
    return r;
  });
  const summary = summarize(results);
  console.error(`cost of this run: $${summary.costUsd.total.toFixed(4)} over ${cases.length} case(s), $${summary.costUsd.perCase.toFixed(4)} per case${summary.repair ? ` (repair turns $${summary.repair.costUsd.toFixed(4)})` : ''}`);
  if (live && !values['out-dir']) {
    console.error('live mode: no results file written (give --out-dir to keep one)');
    console.log(JSON.stringify(summary, null, 2));
    return;
  }
  const outDir = resolveOutDir(here, values['out-dir'], side);
  mkdirSync(outDir, { recursive: true });
  const file = join(outDir, resultFileName({ label: values.label ?? provider.label, model: provider.model, effort, agentic, chart, startedAt, side, repair }));
  writeFileSync(file, JSON.stringify({ run: { startedAt, finishedAt: new Date().toISOString(), provider: provider.label, model: provider.model, effort, concurrency, maxTokens, cases: cases.length, agentic, side, ...(repair ? { repair } : {}), tools: ['list_entries', 'read_entry', ...tools.map(t => t.name)], litmus: LITMUS_VERSION, secondPass: NEGATION_GATE_VERSION, synthetic: true }, summary, results }, null, 2) + '\n');
  console.error(`wrote ${file}`);
  console.log(JSON.stringify(summary, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? `${error.constructor.name}: ${error.message.slice(0, 200)}` : String(error));
    process.exit(1);
  });
}
