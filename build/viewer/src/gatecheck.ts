// Modified for Ember Negation Gate (Oplo-Works, Nov 2026) — Apache-2.0 §4(b) notice.
// The gate, in the browser. Once a replay has reached its verdict, a reader can
// change a sentence (its words, its quote, or its citation) and have the same
// gate the harness ran re-check it against the same case: the same module
// (src/litmus.ts), the same admissible sources (src/sources.ts), bundled into
// app.js. Nothing is saved: the stored result and its verdict do not change,
// and the edit lives only in the page. This is the spike-in of section 2.7 made
// into a control a judge can turn by hand.
import { checkSentence, LITMUS_VERSION, type SentenceRecord, type SentenceStatus } from '../../src/litmus.js';
import {
  checkSentenceSecondPass,
  NEGATION_GATE_VERSION,
  type SecondPassFinding,
  type SecondPassSentenceStatus,
} from '../../src/negation-gate.js';
import { gateSources } from '../../src/sources.js';
import type { ViewerCase } from './replay.js';

export interface EditedSentence { text: string; citation: string; quote: string }

export interface Recheck {
  status: SentenceStatus;
  reason: string;
  missing?: string[];
  alsoCite?: string[];
  gate: string; // the gate version that judged the edit
}

export interface CombinedRecheck {
  litmus: Recheck;
  secondPass: {
    status: SecondPassSentenceStatus;
    reason: string;
    findings: SecondPassFinding[];
    version: string;
  };
  combinedStatus: 'verified' | 'blocked';
  blockedBy: ('litmus' | 'second-pass')[];
}

export function recheck(c: ViewerCase, edited: EditedSentence): Recheck {
  const record: SentenceRecord = checkSentence(gateSources(c), { text: edited.text, citation: edited.citation, quote: edited.quote });
  return {
    status: record.status,
    reason: record.reason,
    ...(record.missing ? { missing: record.missing } : {}),
    ...(record.alsoCite ? { alsoCite: record.alsoCite } : {}),
    gate: LITMUS_VERSION,
  };
}

export function recheckAll(
  c: ViewerCase,
  edited: EditedSentence,
  side: 'physician' | 'payer' = 'physician',
): CombinedRecheck {
  const sources = gateSources(c);
  const record: SentenceRecord = checkSentence(sources, { text: edited.text, citation: edited.citation, quote: edited.quote });
  const litmus: Recheck = {
    status: record.status,
    reason: record.reason,
    ...(record.missing ? { missing: record.missing } : {}),
    ...(record.alsoCite ? { alsoCite: record.alsoCite } : {}),
    gate: LITMUS_VERSION,
  };
  const sp = checkSentenceSecondPass(sources, edited, 0, { side });
  const blockedBy: ('litmus' | 'second-pass')[] = [];
  if (litmus.status !== 'verified') blockedBy.push('litmus');
  if (sp.status === 'flagged' || sp.status === 'error') blockedBy.push('second-pass');
  return {
    litmus,
    secondPass: {
      status: sp.status,
      reason: sp.reason,
      findings: sp.findings,
      version: NEGATION_GATE_VERSION,
    },
    combinedStatus: blockedBy.length > 0 ? 'blocked' : 'verified',
    blockedBy,
  };
}

export function suggestNegationFlip(text: string): { mutated: string; description: string } | null {
  const notMatch = /\b(did|does|do|was|were|is|are|has|have|had|could|would|should|can|will)\s+not\b/i.exec(text);
  if (notMatch) {
    return {
      mutated: text.slice(0, notMatch.index) + notMatch[1]! + text.slice(notMatch.index + notMatch[0].length),
      description: 'dropped "not"',
    };
  }
  const withoutMatch = /\bwithout\b/i.exec(text);
  if (withoutMatch) {
    const repl = withoutMatch[0][0] === 'W' ? 'With' : 'with';
    return {
      mutated: text.slice(0, withoutMatch.index) + repl + text.slice(withoutMatch.index + withoutMatch[0].length),
      description: 'flipped "without" to "with"',
    };
  }
  const noNounMatch = /\bno\s+(lasting|durable|adequate|significant|actionable|evidence|further|relief|improvement|response|pain|effusion|fracture|deficits?|complications?)\b/i.exec(text);
  if (noNounMatch) {
    return {
      mutated: text.slice(0, noNounMatch.index) + noNounMatch[1]! + text.slice(noNounMatch.index + noNounMatch[0].length),
      description: 'dropped "no"',
    };
  }
  const antonyms: [RegExp, string, string][] = [
    [/\bimproved\b/i, 'worsened', 'Worsened'],
    [/\bworsened\b/i, 'improved', 'Improved'],
    [/\bfailed\b/i, 'succeeded', 'Succeeded'],
    [/\btolerated\b/i, 'intolerant of', 'Intolerant of'],
    [/\bnegative\b/i, 'positive', 'Positive'],
    [/\bpositive\b/i, 'negative', 'Negative'],
    [/\bindependent\b/i, 'dependent', 'Dependent'],
    [/\bexceeds\b/i, 'falls short of', 'Falls short of'],
  ];
  for (const [re, lower, upper] of antonyms) {
    const m = re.exec(text);
    if (m) {
      const first = m[0][0] ?? '';
      const repl = first === first.toUpperCase() && first !== first.toLowerCase() ? upper : lower;
      return {
        mutated: text.slice(0, m.index) + repl + text.slice(m.index + m[0].length),
        description: `flipped polarity "${m[0]}" to "${repl}"`,
      };
    }
  }
  const withMatch = /\bwith\b/i.exec(text);
  if (withMatch) {
    const repl = withMatch[0][0] === 'W' ? 'Without' : 'without';
    return {
      mutated: text.slice(0, withMatch.index) + repl + text.slice(withMatch.index + withMatch[0].length),
      description: 'flipped "with" to "without"',
    };
  }
  const verbMatch = /\b(documents|demonstrates|confirms|shows|indicates|establishes|meets)\b/i.exec(text);
  if (verbMatch) {
    const base = verbMatch[1]!.toLowerCase().replace(/s$/, '');
    const prefix = verbMatch[1]![0] === verbMatch[1]![0]!.toUpperCase() ? 'Does not ' : 'does not ';
    return {
      mutated: text.slice(0, verbMatch.index) + prefix + base + text.slice(verbMatch.index + verbMatch[0].length),
      description: `negated evidential verb "${verbMatch[0]}"`,
    };
  }
  const pronMap: [RegExp, string, string][] = [
    [/\bshe\b/i, 'he', 'He'],
    [/\bher\b/i, 'his', 'His'],
    [/\bhe\b/i, 'she', 'She'],
    [/\bhis\b/i, 'her', 'Her'],
  ];
  for (const [re, lower, upper] of pronMap) {
    const m = re.exec(text);
    if (m) {
      const first = m[0][0] ?? '';
      const repl = first === first.toUpperCase() && first !== first.toLowerCase() ? upper : lower;
      return {
        mutated: text.slice(0, m.index) + repl + text.slice(m.index + m[0].length),
        description: `swapped pronoun "${m[0]}" to "${repl}"`,
      };
    }
  }
  return null;
}

export function recheckLabel(status: SentenceStatus): string {
  return status === 'needs-citation' ? 'needs citation' : status;
}

export const FLIP_BUTTON = 'flip negation';

export const EDIT_HELP = 'Change this sentence, its quote, or its citation, and the gate re-checks it here, in the browser, against the same chart, criteria, and denial the harness used. Nothing is saved: the stored result and its verdict do not change.';

export const EDIT_NOTE = 're-checked in the browser by the same gate; the stored verdict is unchanged';

export const EDIT_BOTH_NOTE = 're-checked in the browser by LITMUS and the deterministic negation/pronoun second pass; the stored verdict is unchanged';

export const EDIT_BUTTON = 'test the gate';
