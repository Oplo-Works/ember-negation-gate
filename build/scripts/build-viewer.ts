// Modified for Ember Negation Gate (Oplo-Works, Nov 2026) — Apache-2.0 §4(b) notice.
// Builds the static viewer: copies every results file and the synthetic
// cases into viewer/data/, writes the manifest the page reads, and bundles
// viewer/src/main.ts into one app.js. No server, no framework. viewer/data
// and viewer/app.js are build output and are not committed.
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { paperIndex } from '../viewer/src/figures.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const viewer = join(root, 'viewer');
const data = join(viewer, 'data');

rmSync(data, { recursive: true, force: true });
mkdirSync(join(data, 'results'), { recursive: true });

// The kept physician-side runs (results/, group kept: Table 1, the scoreboard,
// the compare tab), then the post hoc directories the page lists last in the
// picker, labeled, and keeps off the scoreboard: the payer-side runs of Table 4
// (results/payer/), the repair-turn runs of Table 5 (results/repair/), and the
// effort sweep of Table 6 (results/effort/). Repeat runs (results/repeats/) and
// the intake run (results/intake/) are not shown.
const resultsDir = join(root, 'results');
type Group = 'kept' | 'ember' | 'payer' | 'repair' | 'effort';
interface EntrySpec { dir: string; f: string; group: Group; tag?: string }
interface ParsedResultsHeader {
  run?: { provider?: string; model?: string; effort?: string; startedAt?: string; cases?: number; agentic?: boolean; side?: 'payer'; repair?: number };
  summary?: { outcomes?: Record<string, number> };
  results?: { trace?: { live?: boolean }[] }[];
}

const isHarnessResults = (dir: string, f: string): ParsedResultsHeader | null => {
  try {
    const parsed = JSON.parse(readFileSync(join(dir, f), 'utf8')) as ParsedResultsHeader;
    if (!parsed.run?.model || !parsed.run?.startedAt || !parsed.summary?.outcomes || !Array.isArray(parsed.results)) return null;
    return parsed;
  } catch {
    return null;
  }
};

const sub = (dirName: string, group: Group, tag?: string): EntrySpec[] => {
  const dir = dirName === 'kept' ? resultsDir : join(resultsDir, dirName);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter(f => f.endsWith('.json') && isHarnessResults(dir, f) !== null)
    .sort()
    .map(f => ({ dir, f, group, ...(tag ? { tag } : {}) }));
};

const listed: EntrySpec[] = [
  ...sub('kept', 'kept'),
  ...sub('ember-dryrun', 'ember', 'dry run'),
  ...sub('ember-baseline', 'ember', 'baseline'),
  ...sub('ember-agentic-spot', 'ember', 'agentic spot'),
  ...sub('payer', 'payer'),
  ...sub('ember-payer', 'payer', 'ember payer'),
  ...sub('repair', 'repair'),
  ...sub('effort', 'effort'),
];

const results = listed.map(({ dir, f, group, tag }) => {
  cpSync(join(dir, f), join(data, 'results', f));
  const parsed = isHarnessResults(dir, f)!;
  const run = parsed.run!;
  const res = parsed.results!;
  return {
    file: f,
    provider: run.provider ?? 'meta',
    model: run.model!,
    effort: run.effort ?? 'low',
    startedAt: run.startedAt!,
    cases: run.cases ?? res.length,
    agentic: run.agentic === true || res.some(r => (r.trace?.length ?? 0) > 0),
    live: res.some(r => (r.trace ?? []).some(t => t.live === true)),
    group,
    ...(tag ? { tag } : {}),
    ...(run.side === 'payer' ? { side: 'payer' as const } : {}),
    ...(run.repair ? { repair: run.repair } : {}),
  };
});

const measureReport = join(resultsDir, 'ember-measurement', 'report.json');
if (existsSync(measureReport)) cpSync(measureReport, join(data, 'ember-measurement.json'));

const casesDir = join(root, 'synthetic', 'cases');
const cases = readdirSync(casesDir).filter(f => f.endsWith('.json')).sort().map(f => JSON.parse(readFileSync(join(casesDir, f), 'utf8')) as unknown);
writeFileSync(join(data, 'cases.json'), JSON.stringify(cases));
// The paper's figures and tables, for the Figures tab, read from README.md so they cannot drift.
const paper = paperIndex(readFileSync(join(root, '..', 'README.md'), 'utf8'));
writeFileSync(join(data, 'figures.json'), JSON.stringify(paper));
writeFileSync(join(data, 'index.json'), JSON.stringify({ results, cases: 'cases.json', figures: 'figures.json', builtAt: new Date().toISOString() }, null, 2));

await build({
  entryPoints: [join(viewer, 'src', 'main.ts')],
  bundle: true,
  format: 'iife',
  target: 'es2022',
  outfile: join(viewer, 'app.js'),
  sourcemap: false,
  minify: false,
  logLevel: 'warning',
});

console.error(`viewer built: ${results.length} results file(s), ${cases.length} cases, ${paper.figures.length} figures and ${paper.tables.length} tables, app.js`);
