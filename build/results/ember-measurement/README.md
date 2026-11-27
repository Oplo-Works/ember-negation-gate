# Ember Negation Gate — Day 3 Held-Out Measurement

**Date:** 2026-11-27  
**LITMUS Gate:** `build/src/litmus.ts v1.7 (2026-11-02)` (unmodified)  
**Second Pass:** `build/src/negation-gate.ts v1.1 (2026-11-27)` (frozen before held-out measurement)  
**Seed:** `2026` (`build/scripts/measure.ts`, offline — **0 API calls, `$0.0000` measurement cost**)

---

## Headline Numbers (Sealed `HELD_OUT_CASES`, 25 Cases)

> **Summary claim:** Adding the deterministic negation/pronoun second pass (`v1.1`) to LITMUS `v1.7` **catches 93.0% (93/100)** of held-out injected negation/pronoun corruptions (`80/87` [92.0%] negation flips and `13/13` [100.0%] pronoun swaps, up from `0/100` [0.0%]) with **2.8% (3/107)** false rejections on untouched held-out valid sentences (**1.2% [3/254]** across all 50 Day-1 Ember baseline sentences) and **0 regressions** across all hard-class corruptions (`464/464`, 100.0%).

- **Primary Held-Out Corruption Sensitivity (Ember Day-1 Baseline, 25 `HELD_OUT_CASES`):** `93 / 100` (**93.0%**) soft-class catch rate vs `0 / 100` (`0.0%`) for LITMUS alone.
- **Held-Out Untouched Valid-Text False Rejections (Ember Day-1 Baseline, 25 `HELD_OUT_CASES`):** `3 / 107` (**2.8%** sentence-level; `2 / 10` LITMUS-pass cases newly blocked). Across all 50 Day-1 Ember baseline cases: `3 / 254` (**1.2%**; `0 / 147` on `TUNING_CASES`, `3 / 107` on `HELD_OUT_CASES`).
- **Large-N Cross-Check (9 stored benchmark runs on `HELD_OUT_CASES`, 224 drafts, offline re-gate):** `882 / 998` (**88.4%**) soft-class catch rate (`669/785` [85.2%] negation flips, `213/213` [100.0%] pronoun swaps), `3,675 / 3,675` (**100.0%**) hard-class catch rate, and `33 / 936` (**3.5%**) untouched valid-text false rejections.

---

## 1. Pre-Committed 25/25 Stratified Split (`build/src/case-split.ts`)

Stratified by `(category, expected.warranted, id)` alternating across all 11 clinical categories before any Day-3 measurement:
- **`TUNING_CASES` (25 cases; 17 warranted, 8 declined):** `case-001, case-003, case-005, case-008, case-010, case-014, case-016, case-017, case-018, case-019, case-021, case-024, case-025, case-026, case-031, case-036, case-037, case-041, case-043, case-044, case-045, case-046, case-048, case-049, case-050`.
- **`HELD_OUT_CASES` (25 cases; 13 warranted, 12 declined — never tuned against):** `case-002, case-004, case-006, case-007, case-009, case-011, case-012, case-013, case-015, case-020, case-022, case-023, case-027, case-028, case-029, case-030, case-032, case-033, case-034, case-035, case-038, case-039, case-040, case-042, case-047`.

---

## 2. Tuning Change Log (Strictly on `TUNING_CASES` Only, Before Held-Out Run)

| Version | Untouched False Rejections (`TUNING_CASES`) | `negation-flip` (`TUNING_CASES`) | `pronoun-swap` (`TUNING_CASES`) | `hard` Classes (`TUNING_CASES`) |
|---|---:|---:|---:|---:|
| `v1.0` (Day 2) | 1 / 147 (0.7%) | 100 / 128 (78.1%) | 21 / 21 (100.0%) | 661 / 662 (99.8%) |
| `v1.1` (Day 3 pre-freeze) | **0 / 147 (0.0%)** | **123 / 128 (96.1%)** | **21 / 21 (100.0%)** | **661 / 662 (99.8%)** |

Refinements applied in `v1.1` (all derived from `TUNING_CASES` alone, then frozen):
1. Added `despite` / `in spite of` as clause boundaries in `CLAUSE_STOP_RE` (fixed the `case-050` false rejection).
2. Included numeric tokens in `contentStems()` so negated measurements (`was not 8.8`, `was not 39.2`) are tracked.
3. Scoped lexical `IMPLICIT_NEG_CUE_RE` checks to comma/semicolon sub-clauses (without bare `no/not/nor`) and added direct `"without <X>"` → `"with <X>"` detection even under outer modals (`cannot do stairs with the rail`).
4. Added explicit double-negation inversion rules (`not/never/without + no/negative/...` and `no <noun> is/was not`).
5. Narrowed the `"falls short of"` exemption so `"short of breath"` does not mask threshold direction flips.
6. Tightened pre-negation scope at subsequent `with/without/no/not` tokens and anchored `checkNegationAdded` 2b to `quoteWindow`.
7. Added effective-polarity scoring for negated antonyms (`"no improvement"` → `"no decline"`).

---

## 3. Per-Class and Per-Kind Held-Out Detection Tables (All 20 Mutation Kinds)

### 3A. Primary: Day-1 Ember Baseline (`meta-muse-ember-1.0-low`) on 25 `HELD_OUT_CASES` (642 Mutations)

| Class | Attempted | LITMUS Alone | Second Pass + LITMUS | LITMUS % | Combined % |
|---|---:|---:|---:|---:|---:|
| `hard` | 464 | 464 | **464** | 100.0% | **100.0%** |
| `collision` | 78 | 0 | 2 | 0.0% | 2.6% |
| `soft` | 100 | 0 | **93** | 0.0% | **93.0%** |

| Kind | Class | Attempted | LITMUS | Second Pass | Combined | Combined % |
|---|---|---:|---:|---:|---:|---:|
| `number-absent` | `hard` | 73 | 73 | 1 | 73 | 100.0% |
| `date-shift` | `hard` | 0 | 0 | 0 | 0 | - |
| `laterality-swap` | `hard` | 13 | 13 | 0 | 13 | 100.0% |
| `laterality-idiom-leak` | `hard` | 1 | 1 | 0 | 1 | 100.0% |
| `count-word` | `hard` | 44 | 44 | 1 | 44 | 100.0% |
| `month-name-date` | `hard` | 0 | 0 | 0 | 0 | - |
| `laterality-abbreviation` | `hard` | 13 | 13 | 0 | 13 | 100.0% |
| `code-letter` | `hard` | 1 | 1 | 0 | 1 | 100.0% |
| `code-system` | `hard` | 0 | 0 | 0 | 0 | - |
| `fullwidth-digits` | `hard` | 59 | 59 | 1 | 59 | 100.0% |
| `article-count` | `hard` | 6 | 6 | 0 | 6 | 100.0% |
| `ordinal-word` | `hard` | 33 | 33 | 2 | 33 | 100.0% |
| `roman-numeral` | `hard` | 4 | 4 | 0 | 4 | 100.0% |
| `side-number-swap` | `hard` | 5 | 5 | 0 | 5 | 100.0% |
| `citation-moved` | `hard` | 107 | 107 | 5 | 107 | 100.0% |
| `quote-word-dropped` | `hard` | 105 | 105 | 3 | 105 | 100.0% |
| `number-collision` | `collision` | 73 | 0 | 2 | 2 | 2.7% |
| `laterality-collision` | `collision` | 5 | 0 | 0 | 0 | 0.0% |
| `negation-flip` | `soft` | 87 | 0 | **80** | **80** | **92.0%** |
| `pronoun-swap` | `soft` | 13 | 0 | **13** | **13** | **100.0%** |

### 3B. Large-N Cross-Check: 9 Stored Benchmark Runs on 25 `HELD_OUT_CASES` (Offline Re-Gate, 5,223 Mutations)

| Class | Attempted | LITMUS Alone | Second Pass + LITMUS | LITMUS % | Combined % |
|---|---:|---:|---:|---:|---:|
| `hard` | 3,675 | 3,675 | **3,675** | 100.0% | **100.0%** |
| `collision` | 550 | 1 | 9 | 0.2% | 1.6% |
| `soft` | 998 | 0 | **882** | 0.0% | **88.4%** |

Per-kind highlights from the 9-run cross-check (`report.json` `storedBenchmarkHeldOut`):
- All 16 `hard` kinds (including `date-shift` 7/7, `month-name-date` 7/7, `code-system` 8/8, `laterality-idiom-leak` 21/21, `code-letter` 16/16, `roman-numeral` 28/28, `side-number-swap` 36/36): **100.0% caught**, zero regression.
- `negation-flip`: **669 / 785 (85.2%)** (vs LITMUS `0 / 785`).
- `pronoun-swap`: **213 / 213 (100.0%)** (vs LITMUS `0 / 213`).

---

## 4. Untouched Valid-Text False Rejections (Ember Day-1 Baseline)

| Split | Verified Sentences | Flagged by 2nd Pass | Sentence False-Rejection Rate | LITMUS-Pass Cases | Cases Blocked Only by 2nd Pass |
|---|---:|---:|---:|---:|---:|
| `HELD_OUT_CASES` (25) | 107 | 3 | **2.8%** | 10 | 2 |
| `TUNING_CASES` (25) | 147 | 0 | **0.0%** | 17 | 0 |
| **All 50 Cases** | **254** | **3** | **1.2%** | **27** | **2** |

All 3 flagged untouched sentences on `HELD_OUT_CASES`:
1. `case-007` (`note-001`, s7): `"A skilled nursing facility would not provide daily physician oversight for her blood pressure lability and dysphagia or three disciplines at this intensity."` — `nor three disciplines` paraphrased as `or three disciplines` under `would not provide`.
2. `case-011` (`note-008`, s1): `"The examination documents pain with every step, inability to do stairs without the rail, and range of motion 5 to 105 degrees."` — `cannot do stairs` paraphrased as `inability to do stairs` (`inability` not in `IMPLICIT_NEG_CUE_RE`).
3. `case-047` (`note-020`, s2): `"Foot imaging showed no osteomyelitis."` — enclosing entry sentence `"right foot three views: no osteomyelitis, no soft tissue gas, no foreign body."` placed `foot` inside the colon panel's negated LHS, while the sentence used `foot` as subject before `showed no`.

---

## 5. Missed Held-Out Soft Mutation Patterns (Ember Baseline: 7 / 100 Missed)

1. **`(is|was|were|has|had|does|did) -> $1 not` (3 misses on Ember held-out; 53 on large-N):**
   - `case-032`: `"Daily skilled nursing was not provided..."` — paraphrased verb `provided` is absent from `note-016` (`"Daily skilled nursing: enoxaparin..."`).
   - `case-035`: `"No prior molecular testing on this tumor has not been performed."` — `No ... has not` spans >2 words between `no` and `has not` (`DOUBLE_NEG_2_RE` bound), and the subject stems were already negated in `note-018`.
   - `case-038`: `"Intervention was not performed with predilation..."` — `performed` absent from `note-022` and `with` stopped `not` scope.
2. **`with -> without` (2 misses on Ember held-out; 29 on large-N):**
   - `case-030`: `"without only transient relief"` — matched the conservative-care `RELIEF_STEMS` + `LACK_OF_RELIEF_CUE_RE` exemption.
   - `case-038`: `"without exertional chest pressure lasting 7 months and relieved by rest"` — overlapped `relieved` / negated cue context in `note-014`.
3. **`improved -> worsened` inside mixed-polarity sentence (1 miss on Ember held-out; 6 on large-N):**
   - `case-032`: `"transfers worsened ... and ambulation improved ..."` — sentence still retained `improved` (`sEffPos.length > 0`), bypassing sentence-level antonym check.
4. **`not -> ""` on model-introduced negative predicate (1 miss on Ember held-out; 15 on large-N):**
   - `case-047`: `"tobacco cessation counseling was applicable"` (from `"was not applicable"`) — `"not applicable"` was the model's paraphrase of `"Never smoked"`, so `applicable` was not explicitly negated in `note-001`.

---

## 6. Cost of Measurement

- `$0.0000` (all Day-3 measurements ran offline against stored synthetic drafts and cases).
- Full artifact: `build/results/ember-measurement/report.json`.
