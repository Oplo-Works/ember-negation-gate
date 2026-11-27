// Deterministic second pass beside litmus.ts (no model calls, fail-closed).
// Checks draft sentences against their cited chart entry, quote window, and
// case facts for soft corruptions that pass referential token/quote checks:
//   1. Negation dropped ("without" -> "with", "not" dropped, "no" dropped)
//   2. Negation added ("with" -> "without", "was" -> "was not", evidential verbs negated)
//   3. Polar antonyms & relief contradictions ("improved" <-> "worsened", "failed" <-> "succeeded", "exceeds" <-> "falls short of", "negative" <-> "positive")
//   4. Pronoun gender mismatch against patient facts / cited entry
//   5. Party attribution mismatch (payer/provider attributed patient symptoms or vice versa)
//
// Never modifies litmus.ts or mutates inputs; combines cleanly via combineVerdicts().
import type { GateEntry, GateResult, GateSources, SentenceInput } from './litmus.js';
import type { Appeal } from './schema.js';

export const NEGATION_GATE_VERSION =
  'build/src/negation-gate.ts v1.1 (2026-11-27): deterministic second pass checking negation/polarity, double-negation inversions, pronoun consistency, and party attribution against cited entry, quote, and case facts';

export type SecondPassCheckKind =
  | 'negation-dropped'
  | 'negation-added'
  | 'polarity-antonym'
  | 'polarity-relief'
  | 'pronoun-mismatch'
  | 'party-mismatch'
  | 'error';

export interface SecondPassFinding {
  kind: SecondPassCheckKind;
  token: string;
  sourceToken?: string;
  citation: string;
  detail: string;
}

export type SecondPassSentenceStatus = 'pass' | 'flagged' | 'skipped' | 'error';

export interface SecondPassSentenceRecord {
  index: number;
  text: string;
  citation: string;
  quote: string;
  status: SecondPassSentenceStatus;
  reason: string;
  findings: SecondPassFinding[];
}

export interface SecondPassResult {
  version: string;
  verdict: 'pass' | 'blocked' | 'declined';
  reasons: string[];
  errored: boolean;
  sentences: SecondPassSentenceRecord[];
  counts: {
    sentences: number;
    pass: number;
    flagged: number;
    skipped: number;
    error: number;
  };
}

export interface CombinedVerdict {
  verdict: 'pass' | 'blocked' | 'declined';
  blockedBy: ('litmus' | 'second-pass')[];
  reasons: string[];
}

export interface SecondPassOptions {
  side?: 'physician' | 'payer';
}

// --- canonicalization & tokenization ----------------------------------------

function canon(s: string): string {
  return s
    .normalize('NFKC')
    .replace(/[‘’‚‛′]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/[‐-―−]/g, '-')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const STOPWORDS = new Set([
  'the', 'a', 'an', 'of', 'in', 'on', 'at', 'to', 'for', 'and', 'or', 'but',
  'is', 'was', 'were', 'be', 'been', 'being', 'by', 'with', 'as', 'it', 'its',
  'this', 'that', 'these', 'those', 'he', 'she', 'they', 'his', 'her', 'hers',
  'him', 'himself', 'herself', 'their', 'theirs', 'them', 'has', 'have', 'had',
  'not', 'no', 'never', 'without', 'neither', 'nor', 'none', 'nothing', 'from',
  'if', 'so', 'than', 'then', 'there', 'which', 'who', 'whom', 'whose', 'we',
  'you', 'i', 'my', 'our', 'your', 'are', 'am', 'do', 'did', 'does', 'will',
  'would', 'can', 'could', 'may', 'might', 'shall', 'should', 'also', 'still',
  'yet', 'per', 'via', 'all', 'any', 'both', 'each', 'every', 'other', 'same',
  'such', 'into', 'over', 'under', 'after', 'before', 'during', 'since', 'until',
  'while', 'whereas', 'although', 'though', 'however', 'because', 'about',
  'between', 'through', 'against', 'across', 'around', 'among', 'only',
  // Generic framing words that should not anchor negation overlap on their own
  'patient', 'record', 'chart', 'note', 'entry', 'history', 'documents',
  'documented', 'document', 'states', 'stated', 'state', 'shows', 'showed',
  'shown', 'confirms', 'confirmed', 'confirm', 'reports', 'reported', 'report',
  'demonstrates', 'demonstrated', 'demonstrate', 'indicates', 'indicated',
  'indicate', 'mentions', 'mentioned', 'mention', 'notes', 'noted', 'says',
  'said', 'according', 'based', 'following', 'relevant', 'prior', 'week',
  'weeks', 'month', 'months', 'day', 'days', 'year', 'years', 'time', 'times',
]);

function stem(raw: string): string {
  let w = raw.replace(/'s$/, '');
  if (w.length < 4) return w;
  if (w.length >= 5) {
    if (w.endsWith('ied')) return w.slice(0, -3) + 'y';
    if (w.endsWith('ies')) return w.slice(0, -3) + 'y';
    if (w.endsWith('ying')) return w.slice(0, -4) + 'y';
    if (w.endsWith('ing') && w.length >= 6) w = w.slice(0, -3);
    else if (w.endsWith('ed') && w.length >= 5) w = w.slice(0, -2);
    else if (/(?:s|x|z|ch|sh)es$/.test(w) && w.length >= 5) w = w.slice(0, -2);
    else if (w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') && !w.endsWith('is')) w = w.slice(0, -1);
  } else if (w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') && !w.endsWith('is')) {
    w = w.slice(0, -1);
  }
  if (w.length >= 5 && w.endsWith('e') && !w.endsWith('ee')) w = w.slice(0, -1);
  return w;
}

function contentStems(text: string, keepFurther = false): Set<string> {
  const out = new Set<string>();
  const words = canon(text).match(/[a-z][a-z0-9'-]*|\d+(?:\.\d+)?/g) ?? [];
  for (const w of words) {
    if (/^\d+(?:\.\d+)?$/.test(w)) {
      out.add(w);
      continue;
    }
    if (w.length <= 1) continue;
    if (keepFurther && w === 'further') {
      out.add('further');
      continue;
    }
    if (STOPWORDS.has(w)) continue;
    const st = stem(w);
    if (st.length >= 2 && !STOPWORDS.has(st)) out.add(st);
  }
  return out;
}

// --- sentence segmentation & quote-anchored window --------------------------

interface Segment {
  start: number;
  end: number;
  text: string;
}

function splitSegments(text: string): Segment[] {
  const segs: Segment[] = [];
  const re = /[^.!?\n;]+(?:[.!?;]+|$)/g;
  for (const m of text.matchAll(re)) {
    const chunk = m[0].trim();
    if (!chunk) continue;
    const start = m.index ?? 0;
    segs.push({ start, end: start + m[0].length, text: chunk });
  }
  return segs.length > 0 ? segs : [{ start: 0, end: text.length, text }];
}

function extractQuoteWindow(entryTextCanon: string, quoteCanon: string): string {
  if (!quoteCanon) return entryTextCanon;
  const idx = entryTextCanon.indexOf(quoteCanon);
  if (idx < 0) return entryTextCanon;
  const qEnd = idx + quoteCanon.length;
  const segs = splitSegments(entryTextCanon);
  const hit = segs.filter(s => s.end > idx && s.start < qEnd);
  return hit.length > 0 ? hit.map(s => s.text).join(' ') : entryTextCanon;
}

// --- negation span extraction -----------------------------------------------

interface NegationSpan {
  cue: string;
  phrase: string;
  stems: Set<string>;
}

const PRE_NEG_RE =
  /\b(unable to|failed to|fails to|failing to|absence of|free of|lack of|lacking|lacks|negative for|ruled out|rules out|no further|nothing further|not|no|never|without|neither|nor|none|nothing|denies|denied|deny|cannot|can't|don't|doesn't|didn't|isn't|wasn't|weren't|hasn't|haven't|hadn't|won't|wouldn't|couldn't|shouldn't|nonsmoker|non-smoker)\b/g;

const POST_NEG_RE =
  /\b(not present|not detected|not seen|not identified|not found|not met|ruled out|excluded|negative|absent)\b/g;

const CLAUSE_STOP_RE = /[.,;:!?]|\b(?:but|however|although|though|while|whereas|yet|despite|in spite of)\b/;
const POST_STOP_RE = /[.,;:!?]|\b(?:and|or|but|with|from|which|that|however|although|though|while|whereas|despite)\b/;
const SUB_NEG_STOP_RE = /\b(?:with|without|no|not|nor|neither)\b/;

const IMPLICIT_NEG_CUE_RE =
  /\b(inadequate|insufficient|unrelieved|failed|fails|failing|failure|lacks|lacking|lack|absent|free|negative|denies|denied|unable|nonsmoker|non-smoker)\b|back to baseline|\b(?:non|un)[a-z]{4,}\b/;

function maskNonNegations(c: string): string {
  return c
    .replace(/\bnot only\b/g, m => ' '.repeat(m.length))
    .replace(/\bno\.\s*(?=\d)/g, m => ' '.repeat(m.length));
}

function extractNegationSpans(rawText: string): {
  spans: NegationSpan[];
  negatedStems: Set<string>;
  affirmativeStems: Set<string>;
} {
  const c = maskNonNegations(canon(rawText));
  const spans: NegationSpan[] = [];
  const negatedStems = new Set<string>();
  const coveredRanges: [number, number][] = [];

  for (const seg of splitSegments(c)) {
    const s = seg.text;

    // 1. Pre-scope negation triggers
    for (const m of s.matchAll(PRE_NEG_RE)) {
      const cue = m[1]!;
      const afterStart = (m.index ?? 0) + m[0].length;
      const tail = s.slice(afterStart);
      const stop1 = CLAUSE_STOP_RE.exec(tail)?.index ?? tail.length;
      const tailNonLeading = tail.replace(/^\s+/, '');
      const leadPad = tail.length - tailNonLeading.length;
      const subStopMatch = SUB_NEG_STOP_RE.exec(tailNonLeading);
      const stop2 = subStopMatch && subStopMatch.index > 0 ? leadPad + subStopMatch.index : tail.length;
      const stopIdx = Math.min(stop1, stop2);
      const rawScope = tail.slice(0, stopIdx);
      // Limit to at most 10 words to prevent runaway scope
      const scopeWords = rawScope.trim().split(/\s+/).slice(0, 10).join(' ');
      const scopeText =
        cue === 'nonsmoker' || cue === 'non-smoker'
          ? 'smoker'
          : cue === 'no further' || cue === 'nothing further'
            ? `further ${scopeWords}`.trim()
            : scopeWords;
      const keepFurther = cue === 'no further' || cue === 'nothing further';
      const st = contentStems(scopeText, keepFurther);
      for (const x of st) negatedStems.add(x);
      spans.push({
        cue,
        phrase: `${cue} ${scopeWords}`.trim(),
        stems: st,
      });
      const absStart = seg.start + (m.index ?? 0);
      const absEnd = seg.start + afterStart + stopIdx;
      coveredRanges.push([absStart, absEnd]);
    }

    // 2. Post-scope negation triggers (e.g. "surface antigen negative", "alteration not detected")
    for (const m of s.matchAll(POST_NEG_RE)) {
      const cue = m[1]!;
      const before = s.slice(0, m.index ?? 0);
      const parts = before.split(POST_STOP_RE);
      const tailClause = (parts[parts.length - 1] ?? '').trim();
      const tailWords = tailClause.split(/\s+/).slice(-5).join(' ');
      const st = contentStems(tailWords);
      for (const x of st) negatedStems.add(x);
      if (st.size > 0) {
        spans.push({
          cue,
          phrase: `${tailWords} ${cue}`.trim(),
          stems: st,
        });
      }
      const absStart = seg.start + Math.max(0, (m.index ?? 0) - tailWords.length);
      const absEnd = seg.start + (m.index ?? 0) + m[0].length;
      coveredRanges.push([absStart, absEnd]);
    }

    // 3. Colon-list negative panels (e.g. "Next-gen sequencing: EGFR, ALK, ROS1: no actionable alteration detected")
    const colonIdx = s.lastIndexOf(':');
    if (colonIdx > 0) {
      const rhs = s.slice(colonIdx + 1).trim();
      if (/^(?:no|none|negative|absent|not\s+(?:detected|seen|identified|present|found))\b/.test(rhs)) {
        const lhs = s.slice(0, colonIdx).trim();
        const st = contentStems(lhs);
        for (const x of st) negatedStems.add(x);
        if (st.size > 0) {
          spans.push({ cue: rhs.split(/\s+/)[0]!, phrase: `${lhs}: ${rhs}`, stems: st });
          coveredRanges.push([seg.start, seg.start + colonIdx]);
        }
      }
    }
  }

  // Compute stems appearing affirmatively outside negation spans
  const affirmativeStems = new Set<string>();
  const chars = c.split('');
  for (const [start, end] of coveredRanges) {
    for (let i = Math.max(0, start); i < Math.min(chars.length, end); i++) chars[i] = ' ';
  }
  for (const st of contentStems(chars.join(''))) affirmativeStems.add(st);

  return { spans, negatedStems, affirmativeStems };
}

// --- Check 1 & 2 helpers ----------------------------------------------------

const EVIDENTIAL_NEG_RE =
  /\b(?:(?:does not|doesn't|did not|didn't|has not|hasn't|had not|hadn't|never|fails? to|failed to)\s+(document|confirm|show|demonstrate|support|establish|indicate|mention|note|state|record|report|reveal|identify|find|require|tolerate|meet)\w*|(?:never|not)\s+(documented|confirmed|shown|demonstrated|supported|established|indicated|mentioned|noted|stated|recorded|reported|required|tolerated)|(?:is|was|are|were)\s+not\s+met)\b/g;

const RELIEF_STEMS = new Set([
  'relief', 'benefit', 'improv', 'respons', 'resolut', 'last', 'durabl', 'adequat', 'sustain', 'help',
]);

const LACK_OF_RELIEF_CUE_RE =
  /\b(?:back to baseline|flared|flare|persisted|persistent|continued|failed|unrelieved|no relief|without durable|without adequate|without lasting|minimal relief|brief relief|temporary|intolerant|stopped)\b/;

const PAYER_CRITERION_CUE_RE =
  /\b(?:crit-\d+|criteri(?:on|a)|policy|requirement|threshold|coverage|medical necessity)\b/;

const CRITERION_ONLY_STEMS = new Set([
  'criteri', 'criterion', 'criteria', 'policy', 'requir', 'threshold', 'coverag', 'necessit', 'establish', 'met',
]);

const DOUBLE_NEG_1_RE =
  /\b(?:not|never|without)\s+(?:been\s+|had\s+|likewise\s+|also\s+|still\s+)?(?:no|none|nothing|negative|absent|inadequate|insufficient|unrelieved|failed|intolerant)\b/g;
const DOUBLE_NEG_2_RE =
  /\bno\s+[a-z0-9'-]+(?:\s+[a-z0-9'-]+){0,2}\s+(?:is|was|were|has|had|can|could|will|would)\s+not\b/g;

function checkNegationDropped(
  sentCanon: string,
  entryId: string,
  quoteWindow: string,
): SecondPassFinding[] {
  const findings: SecondPassFinding[] = [];
  const qInfo = extractNegationSpans(quoteWindow);
  const sInfo = extractNegationSpans(sentCanon);
  const sentAllStems = contentStems(sentCanon, true);
  // Sub-clauses split at commas/semicolons/periods so a "no" in clause 2 does not mask a dropped "not" in clause 1.
  const sentSubClauses = sentCanon
    .split(/[,.;:!?]+/)
    .map(x => x.trim())
    .filter(Boolean);

  for (const span of qInfo.spans) {
    // Strictly negated in the quote window: not affirmed elsewhere in the same quote window
    const strictTargets = [...span.stems].filter(st => !qInfo.affirmativeStems.has(st));
    if (strictTargets.length === 0) continue;

    const overlap = strictTargets.filter(st => sentAllStems.has(st));
    if (overlap.length === 0) continue;

    // Direct "without <X>" -> "with <X>" flip check (even under an outer modal like "cannot ... with the rail")
    if (span.cue === 'without') {
      const flippedWith = sentSubClauses.find(sub => {
        const subNeg = extractNegationSpans(sub).negatedStems;
        for (const m of sub.matchAll(/\bwith\s+(?:the\s+|a\s+|an\s+)?([a-z0-9'-]+)\b/g)) {
          const targetStem = stem(m[1]!);
          if (overlap.includes(targetStem) && !subNeg.has(targetStem)) return true;
        }
        return false;
      });
      if (flippedWith) {
        findings.push({
          kind: 'negation-dropped',
          token: 'without',
          sourceToken: span.phrase,
          citation: entryId,
          detail: `negation "without" from ${entryId} ("${span.phrase}") flipped to "with" for [${overlap.join(', ')}]`,
        });
        continue;
      }
    }

    const anyNegatedInSent = overlap.some(st => {
      if (sInfo.negatedStems.has(st)) return true;
      // Allow equivalent lexical negative cues only within the same sub-clause
      return sentSubClauses.some(cl => {
        const clStems = contentStems(cl, true);
        if (!clStems.has(st)) return false;
        if (IMPLICIT_NEG_CUE_RE.test(cl)) return true;
        return new RegExp(`\\b(?:non|un)-?${st}`).test(cl);
      });
    });

    if (!anyNegatedInSent) {
      findings.push({
        kind: 'negation-dropped',
        token: span.cue,
        sourceToken: span.phrase,
        citation: entryId,
        detail: `negation "${span.cue}" from ${entryId} ("${span.phrase}") was dropped or affirmed for [${overlap.join(', ')}]`,
      });
    }
  }

  return findings;
}

function checkNegationAdded(
  sentCanon: string,
  entryId: string,
  entryCanon: string,
  quoteWindow: string,
  side: 'physician' | 'payer',
): SecondPassFinding[] {
  const findings: SecondPassFinding[] = [];
  const eInfo = extractNegationSpans(entryCanon);
  const qwInfo = extractNegationSpans(quoteWindow);
  const sInfo = extractNegationSpans(sentCanon);
  const sentMasked = maskNonNegations(sentCanon);

  // 2a-pre. Double-negation inversions absent from entry
  for (const re of [DOUBLE_NEG_1_RE, DOUBLE_NEG_2_RE]) {
    for (const m of sentMasked.matchAll(re)) {
      if (!entryCanon.includes(m[0])) {
        findings.push({
          kind: 'negation-added',
          token: m[0],
          citation: entryId,
          detail: `double negation "${m[0]}" inverts polarity relative to ${entryId}`,
        });
      }
    }
  }

  // 2a. Explicit evidential / modal / policy verb negations
  for (const seg of splitSegments(sentMasked)) {
    for (const m of seg.text.matchAll(EVIDENTIAL_NEG_RE)) {
      const verb = m[1] ?? m[2] ?? 'met';
      const verbStem = stem(verb);
      if (side === 'payer' && PAYER_CRITERION_CUE_RE.test(seg.text)) continue;
      if (eInfo.negatedStems.has(verbStem)) continue;
      // Allow lack-of-relief framing when the entry documents failure / baseline return
      if (
        (verbStem === 'met' || verbStem === 'improv' || verbStem === 'help' || verbStem === 'tolerat') &&
        LACK_OF_RELIEF_CUE_RE.test(entryCanon)
      ) {
        continue;
      }
      findings.push({
        kind: 'negation-added',
        token: m[0],
        citation: entryId,
        detail: `added negation "${m[0]}" not present in ${entryId}`,
      });
    }
  }

  if (findings.length > 0) return findings;

  // 2b. Clause-level added negation over affirmative facts in quoteWindow/entry
  const sourceAffirm = new Set<string>([...eInfo.affirmativeStems, ...qwInfo.affirmativeStems]);
  for (const span of sInfo.spans) {
    if (span.stems.size === 0) continue;
    const affirmedInQuote = [...span.stems].filter(
      st => qwInfo.affirmativeStems.has(st) && !qwInfo.negatedStems.has(st),
    );
    // Exempt if negated in quoteWindow, or (when not affirmed in quoteWindow) negated in entry
    if ([...span.stems].some(st => qwInfo.negatedStems.has(st))) continue;
    if (affirmedInQuote.length === 0 && [...span.stems].some(st => eInfo.negatedStems.has(st))) continue;
    // Exempt conservative-care lack-of-relief phrasing when entry documents lack of relief / flare
    if ([...span.stems].some(st => RELIEF_STEMS.has(st)) && LACK_OF_RELIEF_CUE_RE.test(entryCanon)) continue;
    // Exempt payer-side criterion statements
    if (side === 'payer' && [...span.stems].every(st => CRITERION_ONLY_STEMS.has(st) || !sourceAffirm.has(st))) continue;

    const affirmedInSource =
      affirmedInQuote.length > 0
        ? affirmedInQuote
        : [...span.stems].filter(st => sourceAffirm.has(st) && !eInfo.negatedStems.has(st));
    if (affirmedInSource.length > 0) {
      findings.push({
        kind: 'negation-added',
        token: span.cue,
        sourceToken: affirmedInSource.join(', '),
        citation: entryId,
        detail: `negation "${span.cue}" added over affirmative fact(s) [${affirmedInSource.join(', ')}] from ${entryId}`,
      });
    }
  }

  return findings;
}

// --- Check 3: polar antonyms & relief contradictions -------------------------

interface AntonymPair {
  name: string;
  posRe: RegExp;
  negRe: RegExp;
}

const ANTONYM_PAIRS: AntonymPair[] = [
  {
    name: 'clinical-course',
    posRe: /\b(improved|improves|improving|improvement|progressed|progressing)\b/g,
    negRe: /\b(worsened|worsens|worsening|deteriorated|deteriorating|deterioration|declined(?!(?:\s+the)?\s+(?:surgery|procedure|treatment|therapy|biopsy|testing|care|admission|intervention|operation|trial))|decline(?!(?:\s+the)?\s+(?:surgery|procedure|treatment|therapy|biopsy|testing|care|admission|intervention|operation|trial)))\b/g,
  },
  {
    name: 'treatment-outcome',
    posRe: /\b(succeeded|succeeds|succeeding|success|successful)\b/g,
    negRe: /\b(failed|fails|failing|failure|refractory|unresponsive)\b/g,
  },
  {
    name: 'tolerance',
    posRe: /\b(tolerated|tolerating)\b/g,
    negRe: /\b(intolerant|intolerance)\b/g,
  },
  {
    name: 'independence',
    posRe: /\b(independent)\b/g,
    negRe: /\b(dependent)\b/g,
  },
  {
    name: 'diagnostic-polarity',
    posRe: /\b(positive)\b/g,
    negRe: /\b(negative)\b/g,
  },
];

function isDirectlyNegatedBefore(text: string, idx: number): boolean {
  const prefix = text.slice(Math.max(0, idx - 24), idx);
  return /\b(?:no|not|without|never|nor|neither)\s+(?:\w+\s+){0,2}$/.test(prefix);
}

function splitByDirectNegation(text: string, re: RegExp): { pos: string[]; neg: string[] } {
  const pos: string[] = [];
  const neg: string[] = [];
  for (const m of text.matchAll(re)) {
    const tok = m[1] ?? m[0];
    if (isDirectlyNegatedBefore(text, m.index ?? 0)) neg.push(tok);
    else pos.push(tok);
  }
  return { pos, neg };
}

function checkPolarity(
  sentCanon: string,
  entryId: string,
  entryCanon: string,
  quoteWindow: string,
  side: 'physician' | 'payer',
): SecondPassFinding[] {
  const findings: SecondPassFinding[] = [];

  for (const pair of ANTONYM_PAIRS) {
    const sp = splitByDirectNegation(sentCanon, pair.posRe);
    const sn = splitByDirectNegation(sentCanon, pair.negRe);
    const qp = splitByDirectNegation(quoteWindow, pair.posRe);
    const qn = splitByDirectNegation(quoteWindow, pair.negRe);
    const ep = splitByDirectNegation(entryCanon, pair.posRe);
    const en = splitByDirectNegation(entryCanon, pair.negRe);

    // Effective polarity: a directly negated positive ("no improvement") has negative effective polarity, and vice versa
    const sEffPos = [...sp.pos, ...sn.neg];
    const sEffNeg = [...sn.pos, ...sp.neg];
    const qEffPos = [...qp.pos, ...qn.neg];
    const qEffNeg = [...qn.pos, ...qp.neg];
    const eEffPos = [...ep.pos, ...en.neg];
    const eEffNeg = [...en.pos, ...ep.neg];

    const srcHasOnlyPos = qEffPos.length > 0 ? qEffNeg.length === 0 : (eEffPos.length > 0 && eEffNeg.length === 0);
    const srcHasOnlyNeg = qEffNeg.length > 0 ? qEffPos.length === 0 : (eEffNeg.length > 0 && eEffPos.length === 0);

    if (sEffNeg.length > 0 && sEffPos.length === 0 && srcHasOnlyPos) {
      const src = (qEffPos[0] ?? eEffPos[0])!;
      findings.push({
        kind: 'polarity-antonym',
        token: sEffNeg[0]!,
        sourceToken: src,
        citation: entryId,
        detail: `polarity flipped from "${src}" in ${entryId} to "${sEffNeg[0]}" (${pair.name})`,
      });
    }
    if (sEffPos.length > 0 && sEffNeg.length === 0 && srcHasOnlyNeg) {
      const src = (qEffNeg[0] ?? eEffNeg[0])!;
      findings.push({
        kind: 'polarity-antonym',
        token: sEffPos[0]!,
        sourceToken: src,
        citation: entryId,
        detail: `polarity flipped from "${src}" in ${entryId} to "${sEffPos[0]}" (${pair.name})`,
      });
    }
  }

  // "exceeds" <-> "falls short of"
  const shortMatch = /\b(?:falls?|fell|falling)\s+short\s+of\b/.exec(sentCanon);
  if (
    shortMatch &&
    side === 'physician' &&
    !/\b(?:falls?\s+short|fell\s+short|falling\s+short|below\s+the|less\s+than|insufficient|not\s+meet)\b/.test(
      entryCanon,
    )
  ) {
    findings.push({
      kind: 'polarity-antonym',
      token: shortMatch[0],
      citation: entryId,
      detail: `threshold direction flipped to "${shortMatch[0]}" without support in ${entryId}`,
    });
  }

  // Affirmative relief ("with lasting/durable/adequate relief") against lack-of-relief entry
  const affRelief = /\bwith\s+(?:lasting|durable|adequate|sustained|complete|significant)\s+(?:relief|benefit|improvement)\b/.exec(
    sentCanon,
  );
  if (
    affRelief &&
    !isDirectlyNegatedBefore(sentCanon, affRelief.index) &&
    LACK_OF_RELIEF_CUE_RE.test(entryCanon) &&
    !/\bwith\s+(?:lasting|durable|adequate|sustained|complete|significant)\s+(?:relief|benefit|improvement)\b/.test(entryCanon)
  ) {
    findings.push({
      kind: 'polarity-relief',
      token: affRelief[0],
      citation: entryId,
      detail: `sentence claims "${affRelief[0]}" while ${entryId} documents lack of relief`,
    });
  }

  return findings;
}

// --- Check 4: pronoun gender consistency ------------------------------------

type Gender = 'male' | 'female';

const MALE_PRONOUN_RE = /\b(he|him|his|himself)\b/g;
const FEMALE_PRONOUN_RE = /\b(she|her|hers|herself)\b/g;
const KIN_CUE_RE = /\b(spouse|wife|husband|partner|daughter|son|mother|father|sister|brother)\b/;

function inferPatientGender(sources: GateSources, entryCanon: string, quoteWindow: string): Gender | null {
  const factsText = canon((sources.facts ?? []).join(' '));
  const factFemale = /\b(?:female|woman|girl|she|her|hers|herself)\b/.test(factsText);
  const factMale = /\b(?:male|man|boy|he|him|his|himself)\b/.test(factsText);
  if (factFemale && !factMale) return 'female';
  if (factMale && !factFemale) return 'male';

  const demo = /\b\d+\s*[- ]?year[- ]?old\s+(woman|female|man|male)\b|\b(female|male)\s+patient\b/.exec(entryCanon);
  if (demo) {
    const g = demo[1] ?? demo[2];
    if (g === 'woman' || g === 'female') return 'female';
    if (g === 'man' || g === 'male') return 'male';
  }

  if (!KIN_CUE_RE.test(quoteWindow)) {
    const qMale = [...quoteWindow.matchAll(MALE_PRONOUN_RE)];
    const qFemale = [...quoteWindow.matchAll(FEMALE_PRONOUN_RE)];
    if (qMale.length > 0 && qFemale.length === 0) return 'male';
    if (qFemale.length > 0 && qMale.length === 0) return 'female';
  }
  return null;
}

function checkPronouns(
  sources: GateSources,
  sentCanon: string,
  entryId: string,
  entryCanon: string,
  quoteWindow: string,
): SecondPassFinding[] {
  const sMale = [...sentCanon.matchAll(MALE_PRONOUN_RE)].map(m => m[1]!);
  const sFemale = [...sentCanon.matchAll(FEMALE_PRONOUN_RE)].map(m => m[1]!);
  if (sMale.length === 0 && sFemale.length === 0) return [];

  const patientGender = inferPatientGender(sources, entryCanon, quoteWindow);
  if (patientGender !== null) {
    const opposite = patientGender === 'female' ? sMale : sFemale;
    if (opposite.length === 0) return [];

    // Allow opposite-gender pronoun only if the cited entry itself actually uses that pronoun
    // (e.g. a third-party reference like "her husband ... he reports") AND the quote didn't use strictly patientGender.
    const entryHasOpposite =
      patientGender === 'female'
        ? [...entryCanon.matchAll(MALE_PRONOUN_RE)].length > 0
        : [...entryCanon.matchAll(FEMALE_PRONOUN_RE)].length > 0;
    const qSame =
      patientGender === 'female'
        ? [...quoteWindow.matchAll(FEMALE_PRONOUN_RE)].length
        : [...quoteWindow.matchAll(MALE_PRONOUN_RE)].length;
    const qOpp =
      patientGender === 'female'
        ? [...quoteWindow.matchAll(MALE_PRONOUN_RE)].length
        : [...quoteWindow.matchAll(FEMALE_PRONOUN_RE)].length;

    if (entryHasOpposite && !(qSame > 0 && qOpp === 0)) return [];

    return [
      {
        kind: 'pronoun-mismatch',
        token: opposite[0]!,
        sourceToken: patientGender,
        citation: entryId,
        detail: `pronoun "${opposite[0]}" conflicts with patient sex (${patientGender}) in ${entryId}`,
      },
    ];
  }

  // Fallback when patient gender is unknown: compare strictly against quoteWindow & entry pronouns
  const qMale = [...quoteWindow.matchAll(MALE_PRONOUN_RE)];
  const qFemale = [...quoteWindow.matchAll(FEMALE_PRONOUN_RE)];
  if (
    qMale.length > 0 &&
    qFemale.length === 0 &&
    sFemale.length > 0 &&
    [...entryCanon.matchAll(FEMALE_PRONOUN_RE)].length === 0
  ) {
    const qTok = qMale[0]![1]!;
    return [
      {
        kind: 'pronoun-mismatch',
        token: sFemale[0]!,
        sourceToken: qTok,
        citation: entryId,
        detail: `pronoun "${sFemale[0]}" conflicts with "${qTok}" in ${entryId}`,
      },
    ];
  }
  if (
    qFemale.length > 0 &&
    qMale.length === 0 &&
    sMale.length > 0 &&
    [...entryCanon.matchAll(MALE_PRONOUN_RE)].length === 0
  ) {
    const qTok = qFemale[0]![1]!;
    return [
      {
        kind: 'pronoun-mismatch',
        token: sMale[0]!,
        sourceToken: qTok,
        citation: entryId,
        detail: `pronoun "${sMale[0]}" conflicts with "${qTok}" in ${entryId}`,
      },
    ];
  }

  return [];
}

// --- Check 5: party attribution guard ---------------------------------------

const PAYER_CLINICAL_RE =
  /\b(?:the\s+)?(?:payer|insurer|health\s+plan)\s+(?:reports?|reported|completed|underwent|experienced|presented|received|tolerated|failed|improved|worsened|lives?|smokes?|smoked)\b/;
const PATIENT_DENIED_CLAIM_RE =
  /\b(?:the\s+patient|he|she)\s+denied\s+(?:the\s+claim|coverage|authorization|precertification|cpt|hcpcs|ms-drg)\b/;
const CLINICIAN_PATIENT_ACT_RE =
  /\b(?:the\s+)?(?:physician|surgeon|doctor|clinician|provider)\s+(?:underwent|completed\s+\d+\s+(?:weeks?|months?|sessions?)|lives?\s+alone|has\s+a\s+bmi)\b/;

function checkPartyAttribution(sentCanon: string, entryId: string, entryCanon: string): SecondPassFinding[] {
  const checks: [RegExp, string][] = [
    [PAYER_CLINICAL_RE, 'payer attributed clinical history'],
    [PATIENT_DENIED_CLAIM_RE, 'patient attributed payer denial action'],
    [CLINICIAN_PATIENT_ACT_RE, 'clinician attributed patient procedure or history'],
  ];
  for (const [re, label] of checks) {
    const m = re.exec(sentCanon);
    if (m && !re.test(entryCanon)) {
      return [
        {
          kind: 'party-mismatch',
          token: m[0],
          citation: entryId,
          detail: `${label}: "${m[0]}" absent from ${entryId}`,
        },
      ];
    }
  }
  return [];
}

// --- Public API -------------------------------------------------------------

export function checkSentenceSecondPass(
  sources: GateSources,
  s: SentenceInput,
  index = 0,
  opts: SecondPassOptions = {},
): SecondPassSentenceRecord {
  const base = { index, text: s.text, citation: s.citation, quote: s.quote };
  try {
    const entry: GateEntry | undefined = sources.chart.find(e => e.id === s.citation);
    if (!entry) {
      return {
        ...base,
        status: 'skipped',
        reason: 'skipped: cited entry not found (handled by LITMUS)',
        findings: [],
      };
    }

    const side = opts.side ?? 'physician';
    const sentCanon = canon(s.text);
    const entryCanon = canon(entry.text);
    const quoteCanon = canon(s.quote);
    const quoteWindow = extractQuoteWindow(entryCanon, quoteCanon);

    const findings: SecondPassFinding[] = [
      ...checkNegationDropped(sentCanon, entry.id, quoteWindow),
      ...checkNegationAdded(sentCanon, entry.id, entryCanon, quoteWindow, side),
      ...checkPolarity(sentCanon, entry.id, entryCanon, quoteWindow, side),
      ...checkPronouns(sources, sentCanon, entry.id, entryCanon, quoteWindow),
      ...checkPartyAttribution(sentCanon, entry.id, entryCanon),
    ];

    if (findings.length > 0) {
      const reason = findings.map(f => `${f.kind}: ${f.detail}`).join('; ');
      return { ...base, status: 'flagged', reason, findings };
    }

    return {
      ...base,
      status: 'pass',
      reason: 'pass: polarity, pronouns, and party attribution consistent with cited entry',
      findings: [],
    };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    return {
      ...base,
      status: 'error',
      reason: `error: ${msg}`,
      findings: [{ kind: 'error', token: 'exception', citation: s.citation, detail: msg }],
    };
  }
}

export function runSecondPass(
  sources: GateSources,
  appeal: Appeal,
  opts: SecondPassOptions = {},
): SecondPassResult {
  if (!appeal.warranted) {
    return {
      version: NEGATION_GATE_VERSION,
      verdict: 'declined',
      reasons: [],
      errored: false,
      sentences: [],
      counts: { sentences: 0, pass: 0, flagged: 0, skipped: 0, error: 0 },
    };
  }

  const sentences = appeal.sentences.map((s, index) => checkSentenceSecondPass(sources, s, index, opts));
  const tally = (st: SecondPassSentenceStatus) => sentences.filter(s => s.status === st).length;
  const counts = {
    sentences: sentences.length,
    pass: tally('pass'),
    flagged: tally('flagged'),
    skipped: tally('skipped'),
    error: tally('error'),
  };
  const errored = counts.error > 0;
  const reasons = sentences
    .filter(s => s.status === 'flagged' || s.status === 'error')
    .map(s => `sentence ${s.index} ${s.status}: ${s.reason}`);

  return {
    version: NEGATION_GATE_VERSION,
    verdict: reasons.length > 0 ? 'blocked' : 'pass',
    reasons,
    errored,
    sentences,
    counts,
  };
}

export function combineVerdicts(gate: GateResult, secondPass: SecondPassResult): CombinedVerdict {
  if (gate.verdict === 'declined') {
    return { verdict: 'declined', blockedBy: [], reasons: [] };
  }
  const blockedBy: ('litmus' | 'second-pass')[] = [];
  if (gate.verdict === 'blocked') blockedBy.push('litmus');
  if (secondPass.verdict === 'blocked') blockedBy.push('second-pass');

  const reasons = [
    ...gate.reasons.map(r => `[litmus] ${r}`),
    ...secondPass.reasons.map(r => `[second-pass] ${r}`),
  ];

  return {
    verdict: blockedBy.length > 0 ? 'blocked' : 'pass',
    blockedBy,
    reasons,
  };
}
