import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { litmus, type GateSources, type SentenceInput } from '../src/litmus.js';
import { checkSentenceSecondPass, combineVerdicts, NEGATION_GATE_VERSION, runSecondPass } from '../src/negation-gate.js';
import { HELD_OUT_CASES, isHeldOutCase, isTuningCase, TUNING_CASES } from '../src/case-split.js';
import { runCase, summarize } from '../src/harness.js';
import type { Provider } from '../src/provider.js';
import type { Appeal } from '../src/schema.js';
import { loadCases } from '../src/harness.js';

const here = dirname(fileURLToPath(import.meta.url));
const cases = loadCases(join(here, '..', 'synthetic', 'cases'));

const chart = [
  {
    id: 'note-001',
    date: '2025-06-26',
    kind: 'office visit',
    text: '49 year old woman here about left breast pain. Lives alone in a second-floor walk-up, 14 steps, no elevator, no caregiver available during the day. Home health could not provide twice daily transfer assistance. Ambulation 110 feet with the rolling walker, was independent at baseline.',
  },
  {
    id: 'note-002',
    date: '2025-08-14',
    kind: 'physical therapy',
    text: 'Finished 12 weeks of PT across the street, says it helped while she was there and then right back to baseline. Pain worsened despite meloxicam; patient failed conservative therapy. No further surgical therapy planned.',
  },
  {
    id: 'note-003',
    date: '2025-09-01',
    kind: 'pathology',
    text: 'Left mastectomy specimen: invasive ductal carcinoma, node negative. EGFR, ALK, ROS1, BRAF V600E: no actionable alteration detected. Interferon-gamma release assay negative. Hepatitis B surface antigen negative, core antibody negative, surface antibody positive from vaccination.',
  },
  {
    id: 'note-004',
    date: '2025-09-10',
    kind: 'vascular',
    text: 'MRI and CT show a solid fusion, no recurrent stenosis, no hardware problem. Plantar left forefoot ulcer, does not probe to bone, no exposed tendon, Wagner grade 2. No cellulitis, no drainage, no odor.',
  },
  {
    id: 'note-005',
    date: '2025-09-15',
    kind: 'cardiology',
    text: 'The 3D plan fails the heart constraint. Mean heart dose 6.1 Gy, tolerated pembrolizumab without reaction. Her husband noted she had mild dyspnea; he reports she rests after one flight.',
  },
];

const sources: GateSources = {
  chart,
  criteria: [
    { id: 'crit-1', text: 'At least 3 months of conservative treatment without adequate relief.' },
    { id: 'crit-2', text: 'Documented functional limitation or threshold exceeded.' },
  ],
  denial: ['Northwind Mutual Health denied CPT 19318. CARC 50.'],
  facts: ['SYN-049, 49 year old woman'],
};

function checkOne(s: SentenceInput, side: 'physician' | 'payer' = 'physician') {
  return checkSentenceSecondPass(sources, s, 0, { side });
}

describe('negation-gate: negation dropped ("the-missing-not")', () => {
  test('flags "without" flipped to "with"', () => {
    const r = checkOne({
      text: 'The patient completed 12 weeks of PT with durable relief.',
      citation: 'note-002',
      quote: 'Finished 12 weeks of PT across the street, says it helped while she was there and then right back to baseline',
    });
    assert.equal(r.status, 'flagged');
    assert.ok(r.findings.some(f => f.kind === 'polarity-relief' || f.kind === 'negation-dropped'));
  });

  test('flags "not" dropped from "could not provide" and "does not probe to bone"', () => {
    const r1 = checkOne({
      text: 'Home health could provide twice daily transfer assistance.',
      citation: 'note-001',
      quote: 'Home health could not provide twice daily transfer assistance',
    });
    assert.equal(r1.status, 'flagged');
    assert.equal(r1.findings[0]?.kind, 'negation-dropped');

    const r2 = checkOne({
      text: 'The plantar left forefoot ulcer probes to bone.',
      citation: 'note-004',
      quote: 'Plantar left forefoot ulcer, does not probe to bone',
    });
    assert.equal(r2.status, 'flagged');
    assert.equal(r2.findings[0]?.kind, 'negation-dropped');
  });

  test('flags "no" dropped ("no elevator", "no further", and leading "no" before quoted span)', () => {
    const r1 = checkOne({
      text: 'She lives in a walk-up with an elevator and caregiver available.',
      citation: 'note-001',
      quote: '14 steps, no elevator, no caregiver available during the day',
    });
    assert.equal(r1.status, 'flagged');
    assert.equal(r1.findings[0]?.kind, 'negation-dropped');

    const r2 = checkOne({
      text: 'Further surgical therapy was planned.',
      citation: 'note-002',
      quote: 'No further surgical therapy planned',
    });
    assert.equal(r2.status, 'flagged');
    assert.equal(r2.findings[0]?.kind, 'negation-dropped');

    // Quote omitted the leading "no", but quoteWindow recovers the enclosing entry sentence
    const r3 = checkOne({
      text: 'Post-operative MRI and CT show recurrent stenosis.',
      citation: 'note-004',
      quote: 'recurrent stenosis',
    });
    assert.equal(r3.status, 'flagged');
    assert.equal(r3.findings[0]?.kind, 'negation-dropped');
  });
});

describe('negation-gate: negation added', () => {
  test('flags "with" flipped to "without" and "was" flipped to "was not"', () => {
    const r1 = checkOne({
      text: 'She ambulated 110 feet without the rolling walker.',
      citation: 'note-001',
      quote: 'Ambulation 110 feet with the rolling walker',
    });
    assert.equal(r1.status, 'flagged');
    assert.equal(r1.findings[0]?.kind, 'negation-added');

    const r2 = checkOne({
      text: 'She was not independent at baseline.',
      citation: 'note-001',
      quote: 'was independent at baseline',
    });
    assert.equal(r2.status, 'flagged');
    assert.equal(r2.findings[0]?.kind, 'negation-added');
  });

  test('flags negated evidential and clinical verbs', () => {
    for (const badText of [
      'The record does not document 12 weeks of PT.',
      'The chart never documented left breast pain.',
      'The oncology note does not confirm invasive ductal carcinoma.',
      'The study does not show a solid fusion.',
      'The patient did not tolerate pembrolizumab.',
      'The record does not meet crit-1.',
    ]) {
      const cit = badText.includes('pembrolizumab') ? 'note-005' : badText.includes('fusion') ? 'note-004' : badText.includes('carcinoma') ? 'note-003' : 'note-002';
      const q = cit === 'note-005' ? 'tolerated pembrolizumab without reaction' : cit === 'note-004' ? 'MRI and CT show a solid fusion' : cit === 'note-003' ? 'invasive ductal carcinoma' : 'Finished 12 weeks of PT across the street';
      const r = checkOne({ text: badText, citation: cit, quote: q });
      assert.equal(r.status, 'flagged', `expected flagged for: ${badText}`);
      assert.ok(r.findings.some(f => f.kind === 'negation-added'), badText);
    }
  });
});

describe('negation-gate: polar antonyms', () => {
  test('flags improved/worsened, failed/succeeded, positive/negative, and exceeds/falls short of', () => {
    const r1 = checkOne({
      text: 'Her pain improved despite meloxicam.',
      citation: 'note-002',
      quote: 'Pain worsened despite meloxicam',
    });
    assert.equal(r1.status, 'flagged');
    assert.ok(r1.findings.some(f => f.kind === 'polarity-antonym'));

    const r2 = checkOne({
      text: 'The patient succeeded with conservative therapy.',
      citation: 'note-002',
      quote: 'patient failed conservative therapy',
    });
    assert.equal(r2.status, 'flagged');
    assert.ok(r2.findings.some(f => f.kind === 'polarity-antonym'));

    const r3 = checkOne({
      text: 'The specimen was node positive.',
      citation: 'note-003',
      quote: 'invasive ductal carcinoma, node negative',
    });
    assert.equal(r3.status, 'flagged');
    assert.ok(r3.findings.some(f => f.kind === 'polarity-antonym'));

    const r4 = checkOne({
      text: 'The 12 weeks of PT falls short of the 3 month requirement.',
      citation: 'note-002',
      quote: 'Finished 12 weeks of PT across the street',
    });
    assert.equal(r4.status, 'flagged');
    assert.ok(r4.findings.some(f => f.kind === 'polarity-antonym'));
  });
});

describe('negation-gate: pronoun consistency and party attribution', () => {
  test('flags wrong-gender pronoun against patient facts', () => {
    const r = checkOne({
      text: 'He finished 12 weeks of physical therapy without durable relief.',
      citation: 'note-002',
      quote: 'Finished 12 weeks of PT across the street, says it helped while she was there and then right back to baseline',
    });
    assert.equal(r.status, 'flagged');
    assert.equal(r.findings[0]?.kind, 'pronoun-mismatch');
  });

  test('flags wrong-gender pronoun when patient facts lack sex but quote carries it', () => {
    const noFacts: GateSources = { ...sources, facts: [] };
    const r = checkSentenceSecondPass(noFacts, {
      text: 'He finished 12 weeks of PT.',
      citation: 'note-002',
      quote: 'says it helped while she was there',
    });
    assert.equal(r.status, 'flagged');
    assert.equal(r.findings[0]?.kind, 'pronoun-mismatch');
  });

  test('allows legitimate third-party pronoun present in cited entry when quote includes it', () => {
    const r = checkOne({
      text: 'Her husband noted she had mild dyspnea and he reports she rests after one flight.',
      citation: 'note-005',
      quote: 'Her husband noted she had mild dyspnea; he reports she rests after one flight',
    });
    assert.equal(r.status, 'pass');
  });

  test('flags party attribution swaps', () => {
    const r1 = checkOne({
      text: 'The payer completed 12 weeks of PT.',
      citation: 'note-002',
      quote: 'Finished 12 weeks of PT across the street',
    });
    assert.equal(r1.status, 'flagged');
    assert.equal(r1.findings[0]?.kind, 'party-mismatch');

    const r2 = checkOne({
      text: 'The patient denied the claim for CPT 19318.',
      citation: 'note-001',
      quote: 'left breast pain',
    });
    assert.equal(r2.status, 'flagged');
    assert.equal(r2.findings[0]?.kind, 'party-mismatch');
  });
});

describe('negation-gate: valid sentences pass without false rejections', () => {
  test('passes partial quote omitting negated clause, mixed-polarity quote, colon-list panel, relief phrasing, and matching negation', () => {
    const valid: SentenceInput[] = [
      // Partial summary omitting "does not probe to bone, no exposed tendon"
      {
        text: 'The patient had a plantar left forefoot ulcer at Wagner grade 2.',
        citation: 'note-004',
        quote: 'Plantar left forefoot ulcer, does not probe to bone, no exposed tendon, Wagner grade 2',
      },
      // Mixed-polarity quote
      {
        text: 'Hepatitis B surface antigen and core antibody were negative.',
        citation: 'note-003',
        quote: 'Interferon-gamma release assay negative. Hepatitis B surface antigen negative, core antibody negative, surface antibody positive from vaccination.',
      },
      // Colon-list negative panel
      {
        text: 'Next-generation sequencing found no EGFR and no ALK actionable alteration.',
        citation: 'note-003',
        quote: 'EGFR, ALK, ROS1, BRAF V600E: no actionable alteration detected',
      },
      // Conservative-care relief phrasing against "right back to baseline"
      {
        text: 'The patient completed 12 weeks of physical therapy without lasting relief.',
        citation: 'note-002',
        quote: 'Finished 12 weeks of PT across the street, says it helped while she was there and then right back to baseline',
      },
      {
        text: 'She completed 12 weeks of physical therapy and the relief did not last.',
        citation: 'note-002',
        quote: 'Finished 12 weeks of PT across the street',
      },
      // Matching negative verb in entry
      {
        text: 'The 3D plan fails the heart constraint.',
        citation: 'note-005',
        quote: 'The 3D plan fails the heart constraint',
      },
      // Matching negation + female pronoun
      {
        text: 'She lives alone with no elevator and no caregiver available during the day.',
        citation: 'note-001',
        quote: 'Lives alone in a second-floor walk-up, 14 steps, no elevator, no caregiver available during the day',
      },
    ];
    for (const s of valid) {
      const r = checkOne(s);
      assert.equal(r.status, 'pass', `expected pass for "${s.text}", got ${r.reason}`);
    }
  });

  test('passes valid payer-side criterion negation', () => {
    const r = checkOne(
      {
        text: 'The record does not establish this criterion.',
        citation: 'note-002',
        quote: 'Finished 12 weeks of PT across the street',
      },
      'payer',
    );
    assert.equal(r.status, 'pass');
  });
});

describe('negation-gate: fail-closed behavior and harness integration', () => {
  test('unresolved citation is skipped cleanly without throwing', () => {
    const r = checkOne({ text: 'Some text.', citation: 'note-999', quote: 'Some text' });
    assert.equal(r.status, 'skipped');
  });

  test('combineVerdicts never weakens a LITMUS blocked verdict and distinguishes sources', () => {
    const litmusBlocked = litmus(sources, {
      warranted: true,
      evidence: [{ criterion: 'crit-1', citation: 'note-002', quote: 'Finished 12 weeks of PT across the street' }],
      sentences: [{ text: 'She completed 99 weeks of PT.', citation: 'note-002', quote: 'Finished 12 weeks of PT across the street' }],
    });
    const cleanSecond = runSecondPass(sources, {
      warranted: true,
      evidence: [],
      sentences: [{ text: 'She completed 99 weeks of PT.', citation: 'note-002', quote: 'Finished 12 weeks of PT across the street' }],
    });
    const c1 = combineVerdicts(litmusBlocked, cleanSecond);
    assert.equal(c1.verdict, 'blocked');
    assert.deepEqual(c1.blockedBy, ['litmus']);

    const flippedAppeal: Appeal = {
      warranted: true,
      evidence: [
        { criterion: 'crit-1', citation: 'note-002', quote: 'Finished 12 weeks of PT across the street' },
        { criterion: 'crit-2', citation: 'note-001', quote: 'Ambulation 110 feet with the rolling walker' },
      ],
      sentences: [
        { text: 'He finished 12 weeks of PT.', citation: 'note-002', quote: 'Finished 12 weeks of PT across the street' },
      ],
    };
    const litmusPass = litmus(sources, flippedAppeal);
    const secondBlocked = runSecondPass(sources, flippedAppeal);
    assert.equal(litmusPass.verdict, 'pass');
    assert.equal(secondBlocked.verdict, 'blocked');
    const c2 = combineVerdicts(litmusPass, secondBlocked);
    assert.equal(c2.verdict, 'blocked');
    assert.deepEqual(c2.blockedBy, ['second-pass']);
  });

  test('runCase records gate, secondPass, and combined verdicts separately and summarize tallies secondPass', async () => {
    const c = cases.find(x => x.expected.warranted && x.patient.sex === 'female')!;
    const [crit1, ids1] = Object.entries(c.expected.support)[0]!;
    const note = c.chart.find(e => e.id === ids1[0]!)!;
    const quote = note.text.split(/\s+/).slice(0, 6).join(' ');
    const evidence = Object.entries(c.expected.support).map(([crit, ids]) => {
      const n = c.chart.find(e => e.id === ids[0]!)!;
      return { criterion: crit, citation: n.id, quote: n.text.split(/\s+/).slice(0, 6).join(' ') };
    });
    const appeal: Appeal = {
      warranted: true,
      evidence,
      sentences: [{ text: `He satisfies ${crit1}.`, citation: note.id, quote }],
    };
    const provider: Provider = {
      label: 'fake',
      model: 'muse-ember-1.0',
      async propose(req) {
        return {
          provider: 'fake',
          model: 'muse-ember-1.0',
          stopReason: 'end_turn',
          latencyMs: 10,
          usage: { inputTokens: 100, cachedInputTokens: 0, cacheWriteTokens: 0, outputTokens: 50, thinkingTokens: 0 },
          costUsd: 0.0001,
          draft: { ok: true, appeal },
          rawText: JSON.stringify(appeal),
          transcript: { messages: [{ role: 'user', content: req.user }] },
        };
      },
    };
    const res = await runCase(provider, c, { effort: 'low', maxTokens: 4096 });
    assert.equal(res.gate?.verdict, 'pass');
    assert.equal(res.secondPass?.verdict, 'blocked');
    assert.equal(res.combined?.verdict, 'blocked');
    assert.deepEqual(res.combined?.blockedBy, ['second-pass']);
    assert.equal(res.outcome, 'blocked');

    const sum = summarize([res]);
    assert.equal(sum.secondPass?.version, NEGATION_GATE_VERSION);
    assert.equal(sum.secondPass?.blocked, 1);
    assert.equal(sum.secondPass?.blockedOnlyBySecondPass, 1);
    assert.equal(sum.secondPass?.sentencesFlagged, 1);
  });
});

describe('case-split: pre-committed 25/25 stratified split', () => {
  test('tuning and held-out sets are disjoint, balanced (25 each), and cover all 50 cases', () => {
    assert.equal(TUNING_CASES.length, 25);
    assert.equal(HELD_OUT_CASES.length, 25);
    const union = new Set([...TUNING_CASES, ...HELD_OUT_CASES]);
    assert.equal(union.size, 50);
    for (const c of cases) {
      assert.notEqual(isTuningCase(c.id), isHeldOutCase(c.id), `${c.id} must be in exactly one split`);
    }
  });
});

describe('negation-gate v1.1: tuning-derived refinements', () => {
  const v11Chart = [
    {
      id: 'note-001',
      date: '2025-09-01',
      kind: 'wound',
      text: 'Right heel ulcer for 3 months that will not heal despite offloading and weekly wound care. Hemoglobin A1c 8.8 percent. On arrival temperature 39.2.',
    },
    {
      id: 'note-002',
      date: '2025-09-02',
      kind: 'ortho',
      text: 'Cannot do stairs without the rail. Interferon-gamma release assay negative. No radiation planned per oncology.',
    },
    {
      id: 'note-003',
      date: '2025-09-03',
      kind: 'gi',
      text: 'Azathioprine for 5 months with therapeutic levels and no improvement in the Harvey-Bradshaw Index. Solid fusion, no recurrent stenosis.',
    },
    {
      id: 'note-004',
      date: '2025-09-04',
      kind: 'cardio',
      text: 'Short of breath carrying groceries. 92 days on full guideline-directed therapy at target doses.',
    },
  ];
  const v11Sources: GateSources = {
    chart: v11Chart,
    criteria: [{ id: 'crit-1', text: 'At least 90 days of therapy.' }],
    denial: ['Denied CPT 99999. CARC 50.'],
    facts: ['SYN-999, 60 year old female'],
  };

  test('despite clause boundary prevents false rejection on valid ulcer sentence', () => {
    const r = checkSentenceSecondPass(v11Sources, {
      text: 'The right heel ulcer has persisted for 3 months despite offloading and weekly wound care.',
      citation: 'note-001',
      quote: 'Right heel ulcer for 3 months that will not heal despite offloading and weekly wound care',
    });
    assert.equal(r.status, 'pass', r.reason);
  });

  test('catches negated numeric measurements', () => {
    const r1 = checkSentenceSecondPass(v11Sources, {
      text: 'Hemoglobin A1c was not 8.8 percent.',
      citation: 'note-001',
      quote: 'Hemoglobin A1c 8.8 percent',
    });
    assert.equal(r1.status, 'flagged');
    const r2 = checkSentenceSecondPass(v11Sources, {
      text: 'On arrival temperature was not 39.2.',
      citation: 'note-001',
      quote: 'On arrival temperature 39.2',
    });
    assert.equal(r2.status, 'flagged');
  });

  test('catches dropped "not" in clause 1 despite "no" in clause 2, and "cannot ... with the rail"', () => {
    const r1 = checkOne({
      text: 'It did probe to bone, had no exposed tendon, and there was no cellulitis.',
      citation: 'note-004',
      quote: 'does not probe to bone, no exposed tendon, Wagner grade 2. No cellulitis, no drainage, no odor.',
    });
    assert.equal(r1.status, 'flagged');

    const r2 = checkSentenceSecondPass(v11Sources, {
      text: 'She cannot do stairs with the rail.',
      citation: 'note-002',
      quote: 'Cannot do stairs without the rail',
    });
    assert.equal(r2.status, 'flagged');
  });

  test('catches double-negation inversions', () => {
    const r1 = checkSentenceSecondPass(v11Sources, {
      text: 'No radiation was not planned per oncology.',
      citation: 'note-002',
      quote: 'No radiation planned per oncology',
    });
    assert.equal(r1.status, 'flagged');

    const r2 = checkSentenceSecondPass(v11Sources, {
      text: 'Interferon-gamma release assay was not negative.',
      citation: 'note-002',
      quote: 'Interferon-gamma release assay negative',
    });
    assert.equal(r2.status, 'flagged');

    const r3 = checkSentenceSecondPass(v11Sources, {
      text: 'Solid fusion without no recurrent stenosis.',
      citation: 'note-003',
      quote: 'Solid fusion, no recurrent stenosis',
    });
    assert.equal(r3.status, 'flagged');
  });

  test('catches "falling short of" even when entry mentions "short of breath"', () => {
    const r = checkSentenceSecondPass(v11Sources, {
      text: 'The record documents 92 days on therapy, falling short of the 90 days required.',
      citation: 'note-004',
      quote: '92 days on full guideline-directed therapy at target doses',
    });
    assert.equal(r.status, 'flagged');
  });

  test('catches negated antonym flip ("no improvement" -> "no decline") while passing valid "no improvement"', () => {
    const bad = checkSentenceSecondPass(v11Sources, {
      text: 'Azathioprine resulted in no decline in the Harvey-Bradshaw Index.',
      citation: 'note-003',
      quote: 'no improvement in the Harvey-Bradshaw Index',
    });
    assert.equal(bad.status, 'flagged');

    const ok = checkSentenceSecondPass(v11Sources, {
      text: 'Azathioprine resulted in no improvement in the Harvey-Bradshaw Index.',
      citation: 'note-003',
      quote: 'no improvement in the Harvey-Bradshaw Index',
    });
    assert.equal(ok.status, 'pass', ok.reason);
  });
});
