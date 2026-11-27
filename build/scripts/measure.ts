// Sealed Day-3 measurement script (offline, zero model calls).
// Evaluates LITMUS v1.7 alone vs LITMUS v1.7 + Second Pass on:
//   1. Primary: Day-1 Ember baseline on the 25 HELD_OUT_CASES
//   2. False rejections on untouched Day-1 Ember baseline sentences (heldOut / tuning / all50)
//   3. Large-N cross-check: 9 stored benchmark result files on HELD_OUT_CASES (offline re-gate)
//
// Outputs build/results/ember-measurement/report.json and prints a concise summary.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { HELD_OUT_CASES, isHeldOutCase, isTuningCase, TUNING_CASES } from '../src/case-split.js';
import { gateSources, loadCases, type CaseResult } from '../src/harness.js';
import { litmus, LITMUS_VERSION } from '../src/litmus.js';
import {
  checkSentenceSecondPass,
  combineVerdicts,
  NEGATION_GATE_VERSION,
  runSecondPass,
} from '../src/negation-gate.js';
import { Rng } from '../src/synthetic/rng.js';
import {
  CLASS_OF,
  mutateSentence,
  type MutationClass,
  type MutationKind,
} from './mutate.js';

const ALL_KINDS: readonly MutationKind[] = Object.keys(CLASS_OF) as MutationKind[];
const SEED = 2026;

interface ResultsFile {
  run: { model: string; provider: string; litmus?: string };
  results: CaseResult[];
}

interface KindRow {
  kind: MutationKind;
  class: MutationClass;
  attempted: number;
  litmusCaught: number;
  secondPassCaught: number;
  combinedCaught: number;
  combinedMissed: number;
  litmusRate: number | null;
  combinedRate: number | null;
}

interface ClassRow {
  class: MutationClass;
  attempted: number;
  litmusCaught: number;
  secondPassCaught: number;
  combinedCaught: number;
  combinedMissed: number;
  litmusRate: number | null;
  combinedRate: number | null;
}

interface FalseRejection {
  file: string;
  caseId: string;
  split: 'tuning' | 'heldOut';
  index: number;
  citation: string;
  text: string;
  quote: string;
  reason: string;
}

interface SoftMiss {
  file: string;
  caseId: string;
  kind: MutationKind;
  note: string;
  reason: string;
  before: string;
  after: string;
  quote: string;
}

function emptyKindTable(): Record<MutationKind, KindRow> {
  const out = {} as Record<MutationKind, KindRow>;
  for (const kind of ALL_KINDS) {
    out[kind] = {
      kind,
      class: CLASS_OF[kind],
      attempted: 0,
      litmusCaught: 0,
      secondPassCaught: 0,
      combinedCaught: 0,
      combinedMissed: 0,
      litmusRate: null,
      combinedRate: null,
    };
  }
  return out;
}

function finalizeRates(table: Record<MutationKind, KindRow>): {
  byKind: KindRow[];
  byClass: ClassRow[];
} {
  const byKind = ALL_KINDS.map(k => {
    const r = table[k];
    return {
      ...r,
      litmusRate: r.attempted > 0 ? r.litmusCaught / r.attempted : null,
      combinedRate: r.attempted > 0 ? r.combinedCaught / r.attempted : null,
    };
  });

  const classes: MutationClass[] = ['hard', 'collision', 'soft'];
  const byClass: ClassRow[] = classes.map(cls => {
    const rows = byKind.filter(r => r.class === cls);
    const attempted = rows.reduce((s, r) => s + r.attempted, 0);
    const litmusCaught = rows.reduce((s, r) => s + r.litmusCaught, 0);
    const secondPassCaught = rows.reduce((s, r) => s + r.secondPassCaught, 0);
    const combinedCaught = rows.reduce((s, r) => s + r.combinedCaught, 0);
    const combinedMissed = rows.reduce((s, r) => s + r.combinedMissed, 0);
    return {
      class: cls,
      attempted,
      litmusCaught,
      secondPassCaught,
      combinedCaught,
      combinedMissed,
      litmusRate: attempted > 0 ? litmusCaught / attempted : null,
      combinedRate: attempted > 0 ? combinedCaught / attempted : null,
    };
  });

  return { byKind, byClass };
}

function groupMissPatterns(misses: SoftMiss[]): {
  kind: MutationKind;
  pattern: string;
  count: number;
  examples: SoftMiss[];
}[] {
  const map = new Map<string, { kind: MutationKind; pattern: string; count: number; examples: SoftMiss[] }>();
  for (const m of misses) {
    const key = `${m.kind}::${m.note}`;
    let entry = map.get(key);
    if (!entry) {
      entry = { kind: m.kind, pattern: m.note, count: 0, examples: [] };
      map.set(key, entry);
    }
    entry.count += 1;
    if (entry.examples.length < 3) entry.examples.push(m);
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.kind.localeCompare(b.kind));
}

function measureFiles(
  fileSpecs: { name: string; path: string }[],
  casesById: Map<string, ReturnType<typeof loadCases>[number]>,
  caseFilter: (id: string) => boolean,
  seed: number,
) {
  const rng = new Rng(seed);
  const table = emptyKindTable();
  const falseRejections: FalseRejection[] = [];
  const softMisses: SoftMiss[] = [];
  let draftsEvaluated = 0;
  let untouchedVerifiedSentences = 0;
  let litmusPassCases = 0;
  let casesBlockedOnlyBySecondPass = 0;
  let totalMutations = 0;

  for (const spec of fileSpecs) {
    const parsed = JSON.parse(readFileSync(spec.path, 'utf8')) as ResultsFile;
    for (const r of parsed.results) {
      if (!caseFilter(r.caseId) || !r.draft || !r.gate) continue;
      const c = casesById.get(r.caseId);
      if (!c) throw new Error(`case ${r.caseId} not found`);
      const sources = gateSources(c);
      draftsEvaluated += 1;

      // Re-run LITMUS v1.7 and Second Pass cleanly on the stored draft
      const freshLitmus = litmus(sources, r.draft);
      const sp = runSecondPass(sources, r.draft);
      const comb = combineVerdicts(freshLitmus, sp);

      if (freshLitmus.verdict === 'pass') {
        litmusPassCases += 1;
        if (comb.verdict === 'blocked' && comb.blockedBy.includes('second-pass')) {
          casesBlockedOnlyBySecondPass += 1;
        }
      }

      const split: 'tuning' | 'heldOut' = isHeldOutCase(r.caseId) ? 'heldOut' : 'tuning';
      for (let i = 0; i < freshLitmus.sentences.length; i++) {
        const gs = freshLitmus.sentences[i]!;
        if (gs.status !== 'verified') continue;
        untouchedVerifiedSentences += 1;
        const sps = sp.sentences[i];
        if (sps && sps.status !== 'pass') {
          falseRejections.push({
            file: spec.name,
            caseId: r.caseId,
            split,
            index: i,
            citation: gs.citation,
            text: gs.text,
            quote: gs.quote,
            reason: sps.reason,
          });
        }

        const sentence = { text: gs.text, citation: gs.citation, quote: gs.quote };
        for (const m of mutateSentence(sentence, sources, rng)) {
          totalMutations += 1;
          const lRes = litmus(sources, { warranted: true, evidence: [], sentences: [m.sentence] });
          const lCaught = lRes.sentences[0]!.status !== 'verified';
          const spRes = checkSentenceSecondPass(sources, m.sentence);
          const spCaught = spRes.status !== 'pass';
          const row = table[m.kind];
          row.attempted += 1;
          if (lCaught) row.litmusCaught += 1;
          if (spCaught) row.secondPassCaught += 1;
          if (lCaught || spCaught) row.combinedCaught += 1;
          else {
            row.combinedMissed += 1;
            if (m.class === 'soft') {
              softMisses.push({
                file: spec.name,
                caseId: r.caseId,
                kind: m.kind,
                note: m.note,
                reason: spRes.reason,
                before: sentence.text,
                after: m.sentence.text,
                quote: sentence.quote,
              });
            }
          }
        }
      }
    }
  }

  const { byKind, byClass } = finalizeRates(table);
  return {
    files: fileSpecs.map(f => f.name),
    draftsEvaluated,
    totalMutations,
    untouchedValidText: {
      verifiedSentences: untouchedVerifiedSentences,
      flaggedSentences: falseRejections.length,
      falseRejectionRate: untouchedVerifiedSentences > 0 ? falseRejections.length / untouchedVerifiedSentences : 0,
      litmusPassCases,
      casesBlockedOnlyBySecondPass,
      falseRejections,
    },
    byClass,
    byKind,
    softMissesCount: softMisses.length,
    softMissPatterns: groupMissPatterns(softMisses),
    softMisses,
  };
}

function measureUntouchedOnly(
  fileSpec: { name: string; path: string },
  casesById: Map<string, ReturnType<typeof loadCases>[number]>,
  caseFilter: (id: string) => boolean,
) {
  const parsed = JSON.parse(readFileSync(fileSpec.path, 'utf8')) as ResultsFile;
  let verifiedSentences = 0;
  let litmusPassCases = 0;
  let casesBlockedOnlyBySecondPass = 0;
  const falseRejections: FalseRejection[] = [];

  for (const r of parsed.results) {
    if (!caseFilter(r.caseId) || !r.draft || !r.gate) continue;
    const c = casesById.get(r.caseId);
    if (!c) throw new Error(`case ${r.caseId} not found`);
    const sources = gateSources(c);
    const freshLitmus = litmus(sources, r.draft);
    const sp = runSecondPass(sources, r.draft);
    const comb = combineVerdicts(freshLitmus, sp);

    if (freshLitmus.verdict === 'pass') {
      litmusPassCases += 1;
      if (comb.verdict === 'blocked' && comb.blockedBy.includes('second-pass')) {
        casesBlockedOnlyBySecondPass += 1;
      }
    }

    const split: 'tuning' | 'heldOut' = isHeldOutCase(r.caseId) ? 'heldOut' : 'tuning';
    for (let i = 0; i < freshLitmus.sentences.length; i++) {
      const gs = freshLitmus.sentences[i]!;
      if (gs.status !== 'verified') continue;
      verifiedSentences += 1;
      const sps = sp.sentences[i];
      if (sps && sps.status !== 'pass') {
        falseRejections.push({
          file: fileSpec.name,
          caseId: r.caseId,
          split,
          index: i,
          citation: gs.citation,
          text: gs.text,
          quote: gs.quote,
          reason: sps.reason,
        });
      }
    }
  }

  return {
    verifiedSentences,
    flaggedSentences: falseRejections.length,
    falseRejectionRate: verifiedSentences > 0 ? falseRejections.length / verifiedSentences : 0,
    litmusPassCases,
    casesBlockedOnlyBySecondPass,
    falseRejections,
  };
}

async function main(): Promise<void> {
  const here = dirname(fileURLToPath(import.meta.url));
  const buildDir = join(here, '..');
  const resultsDir = join(buildDir, 'results');
  const casesById = new Map(loadCases(join(buildDir, 'synthetic', 'cases')).map(c => [c.id, c]));

  const emberBaselineDir = join(resultsDir, 'ember-baseline');
  const emberFileName = readdirSync(emberBaselineDir).filter(f => f.endsWith('.json')).sort()[0];
  if (!emberFileName) throw new Error('Ember baseline file not found under results/ember-baseline/');
  const emberSpec = { name: `ember-baseline/${emberFileName}`, path: join(emberBaselineDir, emberFileName) };

  const storedFiles = readdirSync(resultsDir)
    .filter(f => f.endsWith('.json'))
    .sort()
    .map(f => ({ name: f, path: join(resultsDir, f) }));

  // 1. Primary: Day-1 Ember baseline on 25 HELD_OUT_CASES
  const emberHeldOut = measureFiles([emberSpec], casesById, isHeldOutCase, SEED);

  // 2. Day-1 Ember baseline untouched valid-text false rejections across splits
  const emberUntouchedSplits = {
    heldOut: measureUntouchedOnly(emberSpec, casesById, isHeldOutCase),
    tuning: measureUntouchedOnly(emberSpec, casesById, isTuningCase),
    all50: measureUntouchedOnly(emberSpec, casesById, () => true),
  };

  // 3. Large-N cross-check: 9 stored benchmark runs on 25 HELD_OUT_CASES (offline re-gate)
  const storedHeldOut = measureFiles(storedFiles, casesById, isHeldOutCase, SEED);

  const report = {
    generatedAt: new Date().toISOString(),
    seed: SEED,
    apiCallsMade: 0,
    costUsd: 0,
    litmus: LITMUS_VERSION,
    secondPass: NEGATION_GATE_VERSION,
    split: {
      tuningCount: TUNING_CASES.length,
      heldOutCount: HELD_OUT_CASES.length,
      tuningCases: TUNING_CASES,
      heldOutCases: HELD_OUT_CASES,
    },
    primaryEmberHeldOut: emberHeldOut,
    emberUntouchedValidText: emberUntouchedSplits,
    storedBenchmarkHeldOut: storedHeldOut,
  };

  const outDir = join(resultsDir, 'ember-measurement');
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, 'report.json');
  writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n');

  const fmtPct = (v: number | null) => (v === null ? '-' : `${(v * 100).toFixed(1)}%`);
  console.log('=== PRIMARY: EMBER DAY-1 BASELINE ON HELD_OUT_CASES (25 CASES) ===');
  console.log(
    `Untouched false rejections (held-out): ${emberHeldOut.untouchedValidText.flaggedSentences}/${emberHeldOut.untouchedValidText.verifiedSentences} (${fmtPct(emberHeldOut.untouchedValidText.falseRejectionRate)}), cases blocked only by 2nd pass: ${emberHeldOut.untouchedValidText.casesBlockedOnlyBySecondPass}/${emberHeldOut.untouchedValidText.litmusPassCases}`,
  );
  console.log(
    `Untouched false rejections (all 50):   ${emberUntouchedSplits.all50.flaggedSentences}/${emberUntouchedSplits.all50.verifiedSentences} (${fmtPct(emberUntouchedSplits.all50.falseRejectionRate)}), cases blocked only by 2nd pass: ${emberUntouchedSplits.all50.casesBlockedOnlyBySecondPass}/${emberUntouchedSplits.all50.litmusPassCases}`,
  );
  console.log('');
  for (const c of emberHeldOut.byClass) {
    console.log(
      `${c.class.padEnd(10)} attempted=${String(c.attempted).padStart(4)} litmus=${String(c.litmusCaught).padStart(4)} (${fmtPct(c.litmusRate).padStart(6)}) combined=${String(c.combinedCaught).padStart(4)} (${fmtPct(c.combinedRate).padStart(6)}) missed=${c.combinedMissed}`,
    );
  }
  console.log('');
  for (const k of emberHeldOut.byKind) {
    console.log(
      `${k.kind.padEnd(22)} ${k.class.padEnd(10)} att=${String(k.attempted).padStart(4)} litmus=${String(k.litmusCaught).padStart(4)} comb=${String(k.combinedCaught).padStart(4)} (${fmtPct(k.combinedRate).padStart(6)})`,
    );
  }
  console.log('');
  console.log('=== LARGE-N CROSS-CHECK: 9 STORED BENCHMARK RUNS ON HELD_OUT_CASES (25 CASES, OFFLINE) ===');
  console.log(
    `Untouched false rejections (held-out): ${storedHeldOut.untouchedValidText.flaggedSentences}/${storedHeldOut.untouchedValidText.verifiedSentences} (${fmtPct(storedHeldOut.untouchedValidText.falseRejectionRate)})`,
  );
  for (const c of storedHeldOut.byClass) {
    console.log(
      `${c.class.padEnd(10)} attempted=${String(c.attempted).padStart(4)} litmus=${String(c.litmusCaught).padStart(4)} (${fmtPct(c.litmusRate).padStart(6)}) combined=${String(c.combinedCaught).padStart(4)} (${fmtPct(c.combinedRate).padStart(6)}) missed=${c.combinedMissed}`,
    );
  }
  console.log(`wrote ${outPath}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
