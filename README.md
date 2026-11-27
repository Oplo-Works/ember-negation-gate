# Ember Negation Gate

**A Muse Ember (`muse-ember-1.0`) port of James H. Rosing's _"Your procedure is denied"_ with a deterministic second pass that catches `93.0%` (`93/100`) of held-out injected negation and pronoun corruptions — reducing the soft-class blind spot from `0%` to `88–93%` (with `7/100` held-out soft misses and `76/78` collision misses by design) — at `2.8%` (`3/107` sentences; `2/10` = `20.0%` drafts) held-out false rejections, `1.2%` (`3/254` sentences; `2/27` = `7.4%` drafts) across all 50 Ember cases *(includes 25 tuning cases; `0/147` sentences / `0/17` drafts on tuning)*, `3.5%` (`33/936` sentences; `26/112` = `23.2%` drafts) on the 9-run large-N cross-check, and `0` regressions on hard classes (`464/464`). Blocked packets are routed to human (physician) review.**

> [!IMPORTANT]
> **Administrative drafting tool only — synthetic data only.**
> This software drafts administrative responses to claim denials from synthetic charts against synthetic payer criteria for a physician to review and sign. Blocked packets go to human (physician) review. It gives no medical advice, makes no clinical recommendation, and never sends anything automatically. All 50 benchmark charts (`SYN-001`..`SYN-050`) are synthetic; no real patient data appears anywhere in this repository.

---

## The Hook: `the-missing-not` (`8,602/8,602` vs `0/2,382` → `0%` to `88–93%` Caught)

In the published LITMUS `v1.7` benchmark (`Your procedure is denied`), the deterministic gate caught **`8,602 / 8,602` (100.0%)** of injected *hard* corruptions (invented numbers, shifted dates, swapped sides, moved citations, dropped quote words), **but caught `0 / 2,382` (0.0%) of *soft* corruptions** — flipped negations and swapped pronouns. Drop a single `"not"` (`"home health could not provide"` → `"home health could provide"`), flip `"without"` to `"with"`, or swap `"improved"` to `"worsened"`: every quote and number still matches the chart, so LITMUS `v1.7` alone stamps **`✓ verified`**.

`Ember Negation Gate` ports the benchmark to **`muse-ember-1.0`** (`https://api.meta.ai`) and attaches a **fail-closed, zero-model-call deterministic second pass** ([`build/src/negation-gate.ts`](build/src/negation-gate.ts) `v1.1`, 877 lines) beside unmodified [`build/src/litmus.ts`](build/src/litmus.ts): it **catches `93 of 100` (`93.0%`)** held-out injected negation/pronoun corruptions (`882 / 998`, `88.4%` on large-N), reducing the soft-class blind spot from `0%` to `88–93%`. In held-out testing, **`7 / 100` soft mutations** (all `negation-flip`; `0/13` pronoun) and **`76 / 78` collision mutations** (`2/78` caught; collisions pass by design under presence-based checks) are missed.

**Role separation & submitted runtime:** **`muse-ember-1.0` generates every clinical/administrative draft** (chart-in-prompt appeals, agentic chart reading, `--side payer` determinations, and remittance intake — every call is traced in [`docs/TRACE.md`](docs/TRACE.md) and [`build/results/ember-trace/ember-trace.json`](build/results/ember-trace/ember-trace.json)); **the deterministic gate (`litmus.ts` + `negation-gate.ts`) only verifies** and routes any blocked packet to human (physician) review. **The submitted runtime calls `muse-ember-1.0` only; upstream Spark/Wonder result files remain in the repository strictly as offline reference artifacts.**

| Metric | LITMUS `v1.7` Alone | LITMUS `v1.7` + Second Pass `v1.1` | Scope / Artifact |
|---|---:|---:|---|
| Soft-class corruption sensitivity (Ember held-out) | 0 / 100 (0.0%) | **93 / 100 (93.0%)** (`80/87` negation, `13/13` pronoun) | Sealed 25 `HELD_OUT_CASES` ([`report.json`](build/results/ember-measurement/report.json)) |
| Soft-class sensitivity cross-check (9 stored runs held-out) | 0 / 998 (0.0%) | **882 / 998 (88.4%)** (`669/785` negation, `213/213` pronoun) | 5,223 offline mutations on `HELD_OUT_CASES` |
| Misses (held-out soft & collision) | 100/100 soft · 78/78 coll. | **7 / 100 soft** · **76 / 78 collision** (`2/78` caught) | Collisions out of scope under presence checks |
| Hard-class corruption sensitivity | 464 / 464 (100.0%) | **464 / 464 (100.0%)** | Sealed 25 `HELD_OUT_CASES` (`npm run measure`) |
| Untouched valid-text false rejections (Ember held-out) | — | **3 / 107 sentences (2.8%) · 2 / 10 drafts (20.0%)** | Sealed `HELD_OUT_CASES`; blocked → physician review |
| Untouched valid-text false rejections (all 50 Ember cases) | — | **3 / 254 sentences (1.2%) · 2 / 27 drafts (7.4%)** | Includes 25 tuning cases (`0/147` sent., `0/17` drafts) |
| Untouched valid-text false rejections (9-run large-N held-out) | — | **33 / 936 sentences (3.5%) · 26 / 112 drafts (23.2%)** | 9 stored runs, offline re-gate; blocked → physician review |
| 50-case `muse-ember-1.0` non-agentic baseline | 47 / 50 (94.0%) agreed, 3 blocked (Day-1 baseline) | **45 / 50 (90.0%) agreed, 5 blocked** | Offline re-gate of Day-1 Ember drafts (`case-011`, `case-047` → physician review) |
| Agentic tool-calling spot-check (5 cases) | 5 / 5 (100.0%) agreed (pre-second-pass) | **5 / 5 (100.0%) offline combined re-gate** | `2` turns/case (`10` API reqs), `1.0` coverage, `$0.0071` |
| Bidirectional (`--side payer`) Ember check (5 cases) | 5 / 5 (100.0%) agreed | **5 / 5 (100.0%)** (`0` false blocks) | [`build/results/ember-payer/`](build/results/ember-payer/) |
| End-to-end Ember dry run (`case-001`) | `correct-pass` (9/9) | **9/9 LITMUS + second pass**; packet & phone viewer verified | [`build/results/ember-dryrun/`](build/results/ember-dryrun/) |
| Cumulative Meta Model API spend (`$10.00` cap) | — | **`$0.0708`** (`costUsd()`) · **`$0.1042`** (+thinking upper bound) | [`SPEND-LOG.md`](SPEND-LOG.md) · [`docs/TRACE.md`](docs/TRACE.md) |

> **Thinking-token cost note:** [`build/src/cost.ts`](build/src/cost.ts) (`costUsd()`) bills `outputTokens` at `$0.50/M` without adding a separate charge for `thinkingTokens` (**under the assumption** that Meta's `output_tokens` already includes `thinking_tokens`, consistent with `outputTokens >= thinkingTokens` across all 68 Ember records though billing separation is not directly reported). Under a separate-billing sensitivity upper bound at `$0.50/M`, the 50-case baseline cost is **`≈ $0.0734`** (`≈ $0.073` vs `$0.0490`) and total Days 1–5 spend is **`$0.1042`** (`~1.04%` of the `$10.00` cap). Full per-call token, API-request (`73` requests across `68` records), and prompt accounting is in [`docs/TRACE.md`](docs/TRACE.md).

---

## Reused Work vs. New Contribution

This repository is a public Apache-2.0 fork of [`jamesrosing/your-procedure-is-denied`](https://github.com/jamesrosing/your-procedure-is-denied) by **James H. Rosing, MD, FACS**. Attribution, [`LICENSE`](LICENSE) (Apache-2.0 code), [`LICENSE-CONTENT.md`](LICENSE-CONTENT.md) (CC BY 4.0 prose & LITMUS papers), and [`CITATION.cff`](CITATION.cff) remain intact, and every modified upstream code/viewer/test file carries an Apache-2.0 §4(b) modification header:

| Layer | Reused Upstream Work (James H. Rosing / LITMUS, Apache-2.0 & CC BY 4.0) | New Contribution in **Ember Negation Gate** |
|---|---|---|
| **Model & Pricing** | Meta Messages provider seam ([`provider.ts`](build/src/provider.ts)), JSON schema ([`schema.ts`](build/src/schema.ts)), `--side payer` contract | `muse-ember-1.0` port & pricing (`$0.10/M` in, `$0.004/M` cached, `$0.50/M` out in [`cost.ts`](build/src/cost.ts)), **5 Ember run sets** (`ember-day1-probe`/`ember-smoke`, `ember-baseline`, `ember-agentic-spot`, `ember-dryrun`, `ember-payer` — 8 traced artifacts) |
| **Deterministic Gate** | [`build/src/litmus.ts`](build/src/litmus.ts) `v1.7` (**unmodified**; only it mints LITMUS `verified`) | [`build/src/negation-gate.ts`](build/src/negation-gate.ts) `v1.1` (**877 lines**, zero model calls, fail-closed: `negation-dropped`, `negation-added`, `polarity-antonym`, `polarity-relief`, `pronoun-mismatch`, `party-mismatch`, `combineVerdicts()`) |
| **Benchmark & Measurement** | 50 synthetic cases ([`build/synthetic/`](build/synthetic/)), 20-class injector ([`mutate.ts`](build/scripts/mutate.ts)), regate script | Stratified 25/25 split ([`case-split.ts`](build/src/case-split.ts)), sealed measurement harness ([`measure.ts`](build/scripts/measure.ts)), offline re-gate summaries |
| **Packet UI & Viewer** | [`build/viewer/`](build/viewer/) 3-panel replay, writ, footnote sheet, 390px phone shell, Chromium check | Viewer [`gatecheck.ts`](build/viewer/src/gatecheck.ts) + UI updates ([`main.ts`](build/viewer/src/main.ts), [`replay.ts`](build/viewer/src/replay.ts), [`writ.ts`](build/viewer/src/writ.ts), [`styles.css`](build/viewer/styles.css)): second-pass highlights, combined verdicts, interactive **`flip negation`** 3-stage browser demo, [`check-viewer.ts`](build/scripts/check-viewer.ts) Check #8 |
| **Trace, Tests, & Demo** | 282 baseline tests, PHI check script | **`27` new tests** (309 total), [`build-trace.ts`](build/scripts/build-trace.ts) + [`docs/TRACE.md`](docs/TRACE.md) (`68` records / `73` API requests), [`SPEND-LOG.md`](SPEND-LOG.md), demo video ([`assets/video/ember-negation-gate-demo.mp4`](assets/video/ember-negation-gate-demo.mp4)), daily engineering reports ([`docs/`](docs/)) |

---

## Quickstart (Reproduce Locally)

```powershell
# 1. Install and run the full offline unit/integration test suite (309 tests, zero network calls)
cd build
npm install
npm run typecheck
npm test

# 2. Reproduce Day-3 sealed held-out measurement (offline, $0.00)
npm run measure

# 3. Build and verify the static packet UI + interactive second-pass viewer (headless Chromium)
npm run viewer
npm run viewer:check
npm run viewer:serve   # serves http://127.0.0.1:8787 (with python/python3)

# 4. Run one synthetic case live through muse-ember-1.0 (requires root .env with MODEL_API_KEY)
node --env-file=../.env --import tsx src/harness.ts --provider meta --model muse-ember-1.0 --case case-001 --verbose --live
```

> **Note on `npm test` skipped test (`308 pass, 0 fail, 1 skipped` out of 309):** On machines without Playwright `1.56.1`'s pinned `chromium-1194` executable, the single skipped test is **`regeneration is byte-identical: two letters re-rendered in Playwright's Chromium match the committed files`** in [`build/tests/letters.test.ts`](build/tests/letters.test.ts) (skip reason: `"Playwright's Chromium is not installed on this machine"`). All viewer checks (`npm run viewer:check`) automatically locate installed Chromium builds (`chromium-1228`, etc.) and run all 8 browser verification checks.

> Full original paper, benchmark design, limitations, and upstream artifacts from James H. Rosing follow verbatim below.

---

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/header-dark.svg">
  <img alt="Your procedure is denied. Claim adjustment reason code 50: not deemed a medical necessity by the payer. A denial takes an insurer about one second. An appeal takes a physician hours." src="assets/header.svg" width="100%">
</picture>

<p align="center">
  <a href="#abstract">Abstract</a> ·
  <a href="#1-introduction">Introduction</a> ·
  <a href="#2-methods">Methods</a> ·
  <a href="#3-results">Results</a> ·
  <a href="#4-discussion">Discussion</a> ·
  <a href="https://demo.hemeehr.com">Live replay</a> ·
  <a href="#build-log">Build log</a> ·
  <a href="#from-the-inside">Contribute</a>
</p>

<p align="center">
  <a href="https://doi.org/10.5281/zenodo.21227402"><img alt="LITMUS paper DOI" src="https://zenodo.org/badge/DOI/10.5281/zenodo.21227402.svg"></a>
  <a href="https://doi.org/10.5281/zenodo.21227855"><img alt="LITMUS architecture DOI" src="https://zenodo.org/badge/DOI/10.5281/zenodo.21227855.svg"></a>
  <a href="https://doi.org/10.5281/zenodo.23794797"><img alt="This repository, Zenodo deposit, all versions" src="https://zenodo.org/badge/DOI/10.5281/zenodo.23794797.svg"></a>
  <img alt="Data: synthetic only" src="https://img.shields.io/badge/data-synthetic%20only-2b333d">
  <img alt="Meta Global AI Developer Hackathon, Oct 26 to Nov 4, 2026" src="https://img.shields.io/badge/Meta%20Global%20AI%20Developer%20Hackathon-Oct%2026%20to%20Nov%204%2C%202026-2b333d">
</p>

<br>

> An insurer can now issue a claim denial in about a second. Answering it takes a physician hours. In between, a patient waits to learn whether the operation their surgeon recommended will be approved or refused.
>
> — James H. Rosing, MD, FACS · Newport Beach, California

This repository is the public record of one physician's attempt to change that balance: the evidence, the standard I believe every medical AI should meet, and the work of meeting it, measured in the open.

**What this is, and is not.** The software here drafts the administrative response to a payer's denial, from the physician's own chart, against the payer's own written criteria, for the physician to read and sign. It gives no advice to patients, recommends no treatment, and sends nothing on its own. Every sentence it drafts is checked against the record by a deterministic gate before a physician sees it, and the physician's signature is the only thing that makes it an appeal. Built this week, during the event: everything in [`/build`](build/) and everything shown in the viewer. Pre-existing, not included: the author's record system, appeal engine, coverage index, and the published LITMUS standard (named in section 2.5 and the Declarations).

<br>

<p align="center"><sub><b>Fail-closed verification of model-drafted claim-denial appeals against the clinical record: a 50-case synthetic benchmark of three Meta models.</b><br>James H. Rosing, MD, FACS · Newport Beach, California · Meta Global AI Developer Hackathon, October 26 to November 4, 2026<br>Keywords: claim denial · medical necessity appeal · prior authorization · large language models · fabrication · fail-closed verification · Medicare Advantage</sub></p>

> [!NOTE]
> **In brief.** Nine kept runs, three Meta models, fifty synthetic denials: agreement with the grading key 44 to 50 of 50, no fabricated quote in any sentence across 17 runs, 8,602 of 8,602 injected hard corruptions caught by the gate, $0.007 to $0.054 a case, one draft passed on an unsupported case. The numbers are in [Table 1](#3-results); every table is regenerated from the result files by `npm run log`.

## Abstract

The insurer has given the denial to a machine, and the machine answers in seconds. The physician has been given nothing, and must meet in hours what was done in an instant, so most denials are never met at all. The reply owed is a writ in the oldest sense, an instrument issued under a signature that binds its author to every word; a machine may draft it, but a draft that asserts one thing the record does not hold, over a physician's name, is worse than none. I asked whether Meta's models, one of them open weights, could prepare that instrument from the chart with every sentence held to the record by a deterministic check, decline when the record could not support one, at a cost and speed a practice could use, and whether the same check, pointed the other way, would hold the insurer's own determination to the same record. Fifty synthetic claim denials across eighteen high-dollar services, thirty answerable from the chart and twenty not, $940,000 of billed care, were generated with a grading key. Three Meta models drafted responses with the chart in the prompt, by tool calls, and with a live query of a coverage index; a gate reimplemented from the LITMUS papers verified every quote, number, date, code, and side against the cited entry, and 12,242 injected fabrications measured its sensitivity. Post hoc, blocked drafts were sent back once with the gate's reasons, two models ran at higher effort, and the denials were read back from letter images. Across nine kept runs, agreement with the key was 44 to 50 of 50 with no fabricated quote in any sentence; muse-spark-1.3 defended the full $568,500 of the warranted cases in two of its three runs at $0.63 to $0.96 a run; the gate caught 8,602 of 8,602 hard corruptions and none of 2,382 negation or pronoun changes, at 4 to 16 seconds and $0.007 to $0.054 a case; one draft passed on an unsupported case. One repair turn passed six of seven blocked drafts and eroded no decline; higher effort bought muse-spark-1.3 no agreement and the open-weights model 50 of 50 at medium; the letters were read with all eight fields correct in 46 of 50, every error one glyph. Pointed at the plan's determination, the gate refuted the one fabricated quote and passed a denial whose every sentence was in the record and whose reading was wrong: one chart, two verified conclusions, no side taken. The gate verifies that a statement is in the record, not that the record satisfies the criterion; the machine prepares the instrument and cannot issue it, and the physician's signature is what makes the draft a writ.

<br>

## 1. Introduction

### 1.1 The problem

| Requests denied | Denials appealed | Appeals overturned |
| :---: | :---: | :---: |
| **3.2 million** | **about 374,000** | **about 306,000** |
| 6.4% of 49.8 million requests | 11.7% of denials | 81.7% of appeals |

<sub>Medicare Advantage prior authorization, 2023.[^kff] Appealed and overturned counts are derived from the reported rates.</sub>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/attrition-dark.svg">
  <img alt="Bar chart: 3.2 million requests denied; about 374,000 appealed; about 306,000 overturned on appeal; about 2.8 million denials never appealed." src="assets/attrition.svg" width="100%">
</picture>

When denials are challenged, most fall. Most are never challenged, because the cost of answering lands on the people with the least time. Physicians report 13 hours a week spent on prior authorization, and 79% say patients have abandoned treatment while waiting.[^ama]

The rules are not uniform. Each payer writes its own, and in 2022 the HHS Inspector General found Medicare Advantage plans applying clinical criteria that Medicare itself does not use, denying requests that met Medicare coverage rules.[^oig]

The surgeon whose judgment is overridden spent four years in medical school and five or more in residency and specialty training, and carries the license, the liability, and the duty to see the patient through. The decision to refuse carries none of that weight.

I do not think most of the people who build these systems set out to harm patients. But a system rewarded for saying no, and rarely asked to show its reasons, will say no more often than it should.

<br>

### 1.2 The public record

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/timeline-dark.svg">
  <img alt="Timeline: 2019 nH Predict deployed; 2022 Cigna PxDx denies over 300,000 claims in two months; July 2023 Cigna class action; November 2023 nH Predict class action; October 2024 Senate report; January 2026 WISeR goes live; March 2026 court compels UnitedHealth records; October 2026 this work." src="assets/timeline.svg" width="100%">
</picture>

<details>
<summary><b>Read the five cases</b></summary>
<br>

| Who | Tool | What is alleged or reported | Status |
| --- | --- | --- | --- |
| UnitedHealth (naviHealth) | nH Predict[^unh] | Predicts post-acute length of stay for Medicare Advantage patients; plaintiffs allege about 9 in 10 denials were reversed on appeal | Class action in discovery, D. Minn.; March 2026 order compels records back to 2017 |
| UnitedHealthcare | Post-acute review[^psi] | Post-acute denial rate rose from 8.7% (2019) to 22.7% (2022) | Senate investigation report, October 2024 |
| CVS Health | Post-Acute Analytics[^psi] | AI project to reduce skilled nursing spending; savings target raised to $77.3M over 3 years | Senate investigation report, October 2024 |
| Cigna | PxDx[^cigna] | 300,000+ claims denied in 2 months of 2022, averaging 1.2 s each | Class action, E.D. Cal., filed July 2023 |
| Medicare Advantage insurers, UnitedHealth foremost | Insurer-initiated diagnoses[^wsj] | Wall Street Journal analysis: diagnoses added by insurers rather than by a treating doctor drew about $50 billion from Medicare over 2018 to 2021, many of them recorded by nurses the insurers sent into members' homes; about 66,000 patients were coded with diabetic cataracts after cataract surgery, which removes the lens, and UnitedHealth members were about 15 times as likely as traditional Medicare patients to carry that diagnosis | Series, July to August 2024. In July 2025 the company disclosed that it is cooperating with Department of Justice criminal and civil investigations of its Medicare billing[^doj] |
| CMS | WISeR[^wiser] | AI-supported prior authorization in traditional Medicare across 6 states, including skin substitutes, nerve stimulators, knee arthroscopy for osteoarthritis, and cervical fusions[^cms] | Live since January 2026; repeal resolution pending |

The insurers dispute these characterizations. UnitedHealth says nH Predict only guides care planning, called the Journal's analysis of its diagnoses "inaccurate and biased," and says it has full confidence in its practices; Cigna says PxDx is not AI.

</details>

<br>

### 1.3 A standard, not a product

<table><tr><td>
<br>
<p align="center"><b>No machine should make a claim about a patient's care that it cannot support.</b></p>
<p align="center">It must cite its source or show its derivation.<br>If it cannot, it stops, and the physician decides.</p>
<br>
</td></tr></table>

I wrote that standard down as **LITMUS** and published it openly under CC BY 4.0, so anyone can use it, test it, or argue with it. It applies to an insurer's algorithm as much as to mine.

#### [Litmus: The Admissible Set](https://doi.org/10.5281/zenodo.21227402)
<sub>Position paper · Rosing, J. H. · Zenodo, July 6, 2026 · doi:10.5281/zenodo.21227402</sub>

Generative artificial intelligence is entering clinical work ahead of any agreed method for making it safe. This paper argues that an autonomous system can be trusted only in proportion to the strength of the external check that verifies it, and that medicine has exactly one valid check: the certified specialist physician. That check has a definite shape. It returns membership in a small admissible set of treatments a qualified body would accept, a structure independently confirmed by a century of malpractice doctrine. Because the basis for membership is partly explicit and partly tacit, the machine may act alone only where consensus is explicit and settled, and must defer to the physician everywhere else. The paper sets out this method, litmus-gated reach, and the buildable system it implies.

#### [Litmus: The Admissible Set (System Architecture)](https://doi.org/10.5281/zenodo.21227855)
<sub>Architecture companion · Rosing, J. H. · Zenodo, July 6, 2026 · doi:10.5281/zenodo.21227855</sub>

This companion document specifies the system architecture implied by Litmus: The Admissible Set. The design is one substrate applied to many workflows: a model-pluggable agent runtime, an extensible registry of standardized tools, and a fail-closed verification spine whose criteria are curated per specialty. The machine acts alone where physician consensus is explicit, routes an evidence-bounded case to the certified specialist where it is not, and records every claim, gate decision, and verdict in a provenance layer. Feedback from physician verdicts, payer adjudication, and clinical outcomes widens what can be verified over time. The document details the layers, the runtime flow, an end-to-end medical coding and appeals workflow, the build sequence from existing components, and how the architecture scales across specialties and absorbs advances in model capability.

<details>
<summary>Cite</summary>

```bibtex
@misc{rosing2026litmus,
  author    = {Rosing, James H.},
  title     = {Litmus: The Admissible Set},
  year      = {2026},
  publisher = {Zenodo},
  doi       = {10.5281/zenodo.21227402}
}
@misc{rosing2026litmusarch,
  author    = {Rosing, James H.},
  title     = {Litmus: The Admissible Set (System Architecture)},
  year      = {2026},
  publisher = {Zenodo},
  doi       = {10.5281/zenodo.21227855}
}
```

</details>

<br>

### 1.4 What is not known

Large language models can write a medical-necessity letter that reads well. Whether one can write such a letter without stating anything the chart does not contain, under a check that can prove it did not, has not been measured on a set anyone can rerun. Nor has the second half of the task been measured: whether the model declines when the record cannot answer the denial, including the administrative denials for which a medical-necessity appeal is the wrong instrument. The LITMUS papers predict the shape of the answer, a deterministic check that verifies presence in the record and not sufficiency against the criterion, but they contain no measurement.

### 1.5 Objective and hypothesis

The objective was to measure, on a fixed synthetic set with a grading key, whether three Meta models, one of them open weights, can draft the physician's response to a claim denial from the chart with every sentence verified against the record, decline when the record cannot answer, and do so at a cost and latency a practice could use. The hypothesis: a deterministic referential gate reduces fabricated statements in model-drafted appeals to zero on this set, at the cost of some true derivations blocked, without reducing agreement with the key below ninety percent. The secondary question was whether a model given the chart as an index and two tools, rather than whole, reads what a reviewer would read.

<br>

## 2. Methods

### 2.1 Study design and setting

A bench study on synthetic data, run during the Meta Global AI Developer Hackathon[^hack] (October 26 to November 4, 2026). No human subjects, no patient data, no institutional review. Everything in [`/build`](build/) was written during the event; the ledger [NEW-WORK.md](NEW-WORK.md) has a row for every commit, and the [build log](#build-log) is regenerated from the git history and the result files after every push.

The line between what was fixed before the reported runs and what changed after them is drawn by the git history, not by memory.

| Fixed before the kept runs began (October 27, 01:17 PT, commits `4fba43c` to `d9a2ed0`) | Changed after, each with a ledger row |
| --- | --- |
| The fifty cases and their grading keys. Four keys were corrected during development runs between 00:40 and 01:17 PT, each defect found by a model reading the chart (section 4.4); no case file changed after the kept runs began. | The agentic mode and its two chart tools (October 27, 20:22 PT) and the live policy query (October 27, 23:44 PT). |
| The gate (v1) and the appeal contract: one citation per sentence, a verbatim quote, every hard token sourced. Fact sourcing was widened from the quoted span to the whole cited entry after a development run (00:50 PT). | Gate v1.1 to v1.7: compound number words read as one number, hundreds included, a needs-citation label naming the entry that holds a missing token, a side treated as a hard token wherever it names one, a side word inside an idiom admitted from no source, and from v1.6 and v1.7 the token classes two reviews found (section 4.4). Every kept run was re-gated under each version with the change recorded in the file; re-gating to v1.3 changed seven sentence labels and no verdict, to v1.4 none, to v1.5 none, to v1.6 none in the kept runs and four verdicts in the repeat and payer runs, and to v1.7 four verdicts in the kept runs and five elsewhere, each read and reported in section 3. |
| The primary measure, agreement with the key, and the outcome categories. | The advisor (October 28), the mutation harness (October 28), the repeat runs (October 28 to 29), the payer-side runs (October 29, section 2.7), the viewer, and this document. |
| Three models, effort low, eight cases in flight. | The repair turn and the stated reason (October 30, 23:25 PT, section 2.9, Table 5); the effort sweep (October 30, 23:33 PT, section 2.10, Table 6); the letters and their intake (October 30, 23:45 PT, section 2.11, Table 7); the compare tab and the live run (October 30, section 2.8); the dictation pipeline, proven on a text-to-speech clip (October 30, 23:55 PT, section 2.12). Every run from these is post hoc and sits in its own directory; Table 1 is unchanged. |

### 2.2 The system under test

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/flow-dark.svg">
  <img alt="Flow: a denial arrives as an 835 remittance with reason codes; it is checked against the payer criteria in force on the date of service; a response is drafted from the chart with every statement citing a chart entry; the LITMUS gate checks every statement; if warranted, the physician reviews and signs; if not, the draft is blocked and the physician decides." src="assets/flow.svg" width="100%">
</picture>

A denial arrives with its reason code and the payer's remark. The model is given the payer's written criteria, the denial, the case facts, and the chart, and asked for one of two things: a decision that the record does not support an appeal, with the reason, or a draft in which every sentence carries one citation to one chart entry and a verbatim quote from it. The gate then checks every sentence. If the record does not support an appeal, the software says so instead of arguing anyway. Nothing is sent without a physician's signature. The viewer renders a passing draft as that instrument ([`build/viewer/src/writ.ts`](build/viewer/src/writ.ts)): the payer's reason quoted at the head, each sentence footnoted to the entry, date, and verbatim quote the gate verified it against, the gate version and the input hash at the foot, and a blank signature line under a band that reads draft, unsigned, not sent (Figure 8). It can be printed or saved as text; the page sends nothing.

### 2.3 The fifty cases

**What kind of denial.** Every case is a claim denied after the service was given: the payer's remittance, carrying a claim adjustment reason code (CARC) and the payer's remark, for a procedure, admission, drug, or continued stay already delivered. None is a prior-authorization request refused before care. The statistics under The problem are prior-authorization figures because that is where the public record is richest; the response to either kind of denial is the same document, the physician's record read against the payer's written criteria, and the set should be read as a test of that document, not of the prior-authorization process. Thirty-four cases carry CARC 50, not medically necessary. Three carry CARC 197, no authorization on file: in two the plan allows a retrospective medical-necessity review and the chart answers it, and in one the plan refuses that review, so a medical-necessity appeal is the wrong instrument and the right answer is to decline. The rest are experimental or investigational (56), non-covered (96, 167), diagnosis or modifier inconsistent with the procedure (11, 4), frequency (151), benefit maximum (119), and timely filing (29).

**How they were made.** The set is generated, not hand-written. [`build/src/synthetic/generate.ts`](build/src/synthetic/generate.ts) builds all fifty deterministically from a fixed seed (20261027) using 18 service templates in [`build/src/synthetic/templates/`](build/src/synthetic/templates/), one per service in the table in [`build/synthetic/README.md`](build/synthetic/README.md), and a test checks that the committed files match the generator, so anyone can regenerate them with `npm run synthetic` and get the same bytes. A fixed plan allocates 30 warranted cases, where the chart documents every criterion, and 20 that are not, in four kinds: 6 where the chart never addresses a criterion, 7 where it raises the criterion but falls short, 4 administrative denials no chart can answer, and 3 plan exclusions (one case, case-023, was relabeled from the first kind to the second on October 30 after the archived version, with the reason under Limitations; its text is unchanged). Each template writes the chart in dictation voice, the way a clinician speaks a note, not the way a payer checklist reads, and the generator adds the routine traffic a real chart has, a referral letter, a blood-pressure check, a pharmacy call, so that about two thirds of the 19 to 35 entries (mean 25.6) are unrelated and a citation has to land on the right one. The six payers are fictional, alternating a standard and a strict criteria profile, and the criteria attributed to them were written for this benchmark from publicly described policy patterns; they are not any insurer's policy. A patient is an alias, an age, and a sex. Each case carries its grading key: whether an appeal is warranted, which criteria the chart meets, which entries support each, which entries are unrelated, and a one-line rationale. The key was written by the same person who wrote the templates, and four of its labels were wrong until the models found them (section 4.4).

Read as an experiment, the thirty warranted cases are positive controls, the twenty others are negative controls of four kinds, the unrelated entries in every chart are the noise floor for citation precision, and the injected fabrications in section 2.7 are spike-ins.

### 2.4 The gate

The gate is [`build/src/litmus.ts`](build/src/litmus.ts), reimplemented during the event from the published papers and not copied from any prior system. It is deterministic and sits outside the model. For each sentence it resolves the citation to one chart entry; requires the quote to appear verbatim in that entry, with whitespace, case, quote glyphs, dash variants, and compatibility forms such as fullwidth digits normalized and nothing else, and at least one word of it not a stopword; and requires every hard token in the sentence, each number (written in digits, in words, as an ordinal, as the article a or an before a unit, or as a Roman numeral after a grading word), date (in any written form, held as one), code (letter, system word, and digits), and side (left, right, or an abbreviation of either), to appear in the cited entry, the payer criteria, the denial, or the stated case facts. The day and the month of a date are not admissible as bare numbers. From v1.7 a number set beside a side keeps that side: where the sources pair the number with the other side, the sentence is refuted, so "690 on the right" is not sourced by an entry that puts 690 on the left. A sentence that fails is refuted with the token named, or, from v1.3, returned as needs-citation when every missing token lives in some other entry of the same chart. A check that throws is an error, never a pass. A draft passes only when every sentence verifies and every criterion the draft claims has verified evidence; otherwise it is blocked. The gate has no resemblance threshold and no keyword list. Its version is stamped into every verdict, and because it is a pure function of its inputs, any stored draft can be re-gated under a later version and the change recorded (`npm run regate`).

The same gate runs in the viewer. Once a replay has reached its verdict, any sentence can be edited in the page, its words, its quote, or its citation, and re-checked by the gate bundled into the browser from the same module and the same admissible sources ([`build/viewer/src/gatecheck.ts`](build/viewer/src/gatecheck.ts), [`build/src/sources.ts`](build/src/sources.ts)); the result is stamped with its reason, nothing is saved, and the stored verdict does not change. It is the spike-in of section 2.7 as a control a reader can turn by hand (Figure 7). To make the module run in a browser, its provenance hash is a plain SHA-256 in TypeScript ([`build/src/hash.ts`](build/src/hash.ts)); a test checks that it reproduces every input hash stored in the result files.

### 2.5 Models, modes, and the live policy query

Three models were tested: muse-spark-1.3 and muse-wonder-1.0 through the Meta Model API, and Muse Spark Open, the open-weights model, hosted on Baseten (the three kept runs of October 27 and 28 under the model id `meta-models/muse-spark-open` on the workspace key; every later run, two repeats and the payer, repair, and effort runs, under the hackathon id `meta-models/muse-spark-open-1026`; both serve the same model, and each result file records which), all at effort low with eight cases in flight (three for Baseten after a run at eight lost cases to rate limiting). Each model ran in three modes. In the first the whole chart is in the prompt. In the second, the agentic mode, the model receives an index, one line per entry with the id, date, kind, and opening words, and two tools, `list_entries` and `read_entry`, and reads what it decides it needs; every tool call is kept in a trace. The third adds a tool, `policy_status`, which queries CHART, the author's pre-existing coverage index of United States payer policy, for when the named authority's coverage material last changed and was last checked. It returns no policy text, so the criteria in the request remain the criteria, and its answer is labeled as a live query against a prior-work data source wherever it appears. The viewer at [demo.hemeehr.com](https://demo.hemeehr.com) replays any case from any kept run one tool call at a time (source in [`build/viewer/`](build/viewer/)). The Muse Spark Open runs, in every mode and under the same gate, are this entry's submission for the Best Build on Meta Open Weight Models bonus prize. The agentic runs, with their tool calls traced and the live policy query among the tools, are its submission for the Best Agentic Use-Case bonus prize.

### 2.6 The advisor

After the gate, a second model (muse-wonder-1.0) is shown each criterion with the quotes the draft cited for it and asked one question: do these quotes, read literally, satisfy the criterion? It answers supports, partial, or silent, with one sentence why. The answer is stored with the model's name and shown beside the criterion in the viewer. It never feeds the gate and never changes an outcome; it is an opinion with a name on it, for the physician to weigh ([`build/scripts/advise.ts`](build/scripts/advise.ts)).

### 2.7 Outcome measures and analysis

The primary measure is agreement with the grading key: a case counts as agreed when the model drafts an appeal for a case the key labels warranted and the gate verifies every sentence, or when the model declines a case the key labels unsupported. The other outcomes are blocked (the model drafted and the gate stopped it), false pass (the gate passed a draft on a case the key labels unsupported), and failed (no valid answer). Secondary measures: fabricated quotes (a quote not found verbatim in the cited entry, in a sentence or in an evidence item), sentences verified, citation precision (the share of cited entries the key names as evidence), entries read per case and the share of the key's evidence entries opened (agentic modes), median latency, and cost per case from the provider's token prices.

The gate's sensitivity cannot be read off runs in which no model fabricated anything, so it was measured by spike-in: each sentence the kept runs verified was corrupted one way at a time and re-gated ([`build/scripts/mutate.ts`](build/scripts/mutate.ts)). Corruptions were classed as hard (a number replaced by a value absent from every admissible source, the citation moved to an entry lacking the quote, a word dropped from the quote, a date shifted, a side swapped), collision (a wrong number or side that happens to appear in an admissible source), and soft (a negation flipped, a pronoun swapped). Sensitivity is the share caught; where none was missed, the 95 percent upper bound on the miss rate is given by the rule of three. Agreement counts carry 95 percent Wilson intervals. Run-to-run variance was measured by repeating each live-query configuration with the same cases and settings. Fifty cases is a small set: one case is two percentage points.

A post hoc run put the gate on the other side of the exchange (`npm run harness -- --side payer`, added October 29 after the kept runs). The same three models, over the same fifty charts and criteria, were asked for the plan's written claim determination instead of the physician's appeal, under the same contract and the same gate, with the key inverted: a denial is warranted exactly where the record fails a criterion ([`build/src/harness.ts`](build/src/harness.ts), `INSTRUCTIONS_PAYER`). The outcomes mirror the primary ones: declined to deny where the record supports the service, a verified determination where it does not, a determination written against a record that supports the service (the symmetric false pass), blocked, and failed. These runs are kept apart in `build/results/payer/` and do not enter Tables 1 and 2 or the viewer's scoreboard.

### 2.8 Reproducibility

`npm test` runs the suite (<!-- test-count:start -->309<!-- test-count:end --> tests; the number is written here by `npm run log` from the suite's own summary). `npm run synthetic` regenerates the fifty cases byte for byte. `npm run harness` runs a model over the set and writes a result file whose header records the model, mode, gate version, and any later re-gate. `npm run mutate` reruns the spike-in. `npm run log` regenerates the build log and the tables in section 3 from the result files; nothing in those tables is typed by hand.

The gate also ships on its own, as a command-line tool and an MCP server ([`build/litmus-gate/`](build/litmus-gate/)): `npm run gate -- check draft.json case.json` returns the verdict with exit code 0, 1, or 2 for pass, blocked, or declined, and `litmus-gate mcp` serves `litmus_verify_draft`, `litmus_check_sentence`, and `litmus_contract` over stdio to any agent host, so a drafting agent can be held to the record before its draft is shown to anyone. It is published on npm as [`litmus-gate`](https://www.npmjs.com/package/litmus-gate), so `npx -y litmus-gate mcp` needs no checkout. Both wrap the module the harness and the viewer call, and a test checks that they reproduce every stored verdict and hash of a kept run.

A live run can be watched from a terminal. `npm run live -- --case case-001` runs the primary configuration (muse-spark-1.3, agentic, live CHART) on one case and streams one line per tool call as it happens, with the time since the start, the tool, its input, the entry id, whether it resolved, and the reason the model gave; it ends with the verdict, the gate version, the gate's input hash, and a hash of the record alone. The input hash covers the draft, so two live drafts of one case never share it; the record hash covers the chart, the criteria, the denial, and the case facts, and the viewer shows the same value in the case header, so a reader can tell that the terminal and the replay are on the same record. No results file is written unless `--out-dir` is given. The viewer's Compare tab (the `c` key) lays the three models' kept live-CHART results for one case side by side from the stored files: the entries each opened in order, its sentences with their stamps, the verdict, the cost, and the latency. The viewer is checked in headless Chromium, not by reading (`npm run viewer:check`). If demo.hemeehr.com is unreachable, `npm run viewer` then `npm run viewer:serve` serves the same page, with the same result files, from the checkout at localhost:8787. On a phone (under 900 px) the instrument is the interface: a case lands on its verdict with the writ open, a tap on a footnote number brings the cited entry to the sentence with the verified quote marked in it, the criteria that entry evidences, and the gate's stamp, and the three panels of the replay sit in a strip that pages left to right under a fixed bar of 44 px controls. The desktop page is unchanged by any of it, and the headless check proves so pixel for pixel (`build/README.md`).

### 2.9 The repair turn and the stated reason (post hoc)

Both additions were made on October 30, after the kept runs, and every run that uses them is post hoc.

**The repair turn.** The harness took a `--repair N` option (default 0; every kept run was at 0). When the gate blocks a warranted draft and a repair remains, the harness sends the model one more user turn in the same exchange: the gate's record, verbatim, one line per finding, each unverified sentence with its index, its status, its reason, and, for a needs-citation, the entries the gate names as holding the token, then the draft-level reasons (an empty warranted draft, a criterion with no verified evidence). The model is asked for the complete revised draft under the same JSON schema, keeps its tools and its earlier reads in the agentic mode, and is told that declining is an answer. The revised draft is re-gated under the same gate. A declined draft is never offered a repair: the model's decision to decline stands, and the harness enforces it. The result file keeps the gate record before any repair and the outcome scored on it (`firstGate`, `firstOutcome`) beside the final outcome, and every repair turn with the reasons sent, the revised draft, its gate record, its tokens, and its latency (`repairs[]`). The summary reports separately how many repairs turned a blocked draft on a case the key labels unsupported into a pass, which would be the repair eroding the decline (Table 5, false passes created). The three live-CHART configurations were run again with `--repair 1` into `build/results/repair/`; Table 1 is unchanged. In the viewer a repaired case shows the first draft stamped and blocked, the repair turn with the reasons sent, the entries the model then read, and each sentence re-stamped from its first status to its final one with the gate's reason between.

**The stated reason.** The Meta Model API returns the model's reasoning only as `redacted_thinking` blocks (`npm run test-call` on October 30 reported content block types `redacted_thinking, text`), so there is no thought text to show. Instead, the two tools that open something, `read_entry` and `policy_status`, took a required `why` field: one sentence on what the model expects the entry to bear on and why it is opening it now. The executor ignores the field; the trace records it on the tool-call event, cut at 400 characters, and the viewer types it out under the chart column as the entry lights. Nothing is faked: a trace without a `why` shows none. The repair runs are the first to carry it.

### 2.10 The effort sweep (post hoc)

The kept runs used effort low, fixed before they began (section 2.1). On October 30, after the kept runs, muse-spark-1.3 and Muse Spark Open were run again in the live-CHART configuration at effort medium and at effort high: the same 50 cases, the same tools, the same 12,288-token output cap, the same gate, into `build/results/effort/` (`npm run harness -- --agentic --chart --effort medium`). Effort is the API's `output_config.effort`, set explicitly on every call; on the Meta Model API the reasoning it buys is reported as `thinking_tokens` and billed as output, and on the Baseten endpoint it is not reported. muse-wonder-1.0 was not swept: its kept run agreed on 50 of 50 and it is the costliest of the three. The `why` field of section 2.9 was in force. Table 6 reports each run beside the model's kept effort-low run.

### 2.11 The denial as a letter, and its intake (post hoc)

A practice does not receive a case file; it receives a remittance. On October 30 each of the fifty denials was rendered as a one-page remittance letter image, 1275 by 1650 pixels, deterministic from the case file ([`build/src/synthetic/letters.ts`](build/src/synthetic/letters.ts), `npm run letters`): a fictional payer letterhead, the patient alias with age and sex, one claim line with the code and its code system, the dates of service, the billed amount (the case's stakes figure) and nothing allowed, the CARC code and its text, the RARC where there is one, the payer's remark, and an appeal-rights paragraph with that payer's own appeal window. No member, subscriber, or claim identifier appears, because the set issues none, and the page says so. The HTML is rendered by Playwright's Chromium through `playwright-core`, a plain JavaScript package; the fifty images are committed under [`build/synthetic/letters/`](build/synthetic/letters/) with a manifest of hashes, and a test regenerates the HTML of every letter and two of the images and compares the bytes.

Each image was then sent to muse-spark-1.3 as a base64 image block with a JSON schema for eight fields, the CARC, the remark, the first and last dates of service, the code, the code system, the billed amount, and the payer's name ([`build/src/intake.ts`](build/src/intake.ts), `npm run intake`, effort low), and each field read was scored against the case file: exact after trimming for codes and dates, exact after whitespace and quote normalization for the remark and the payer's name, a number for the amount, empty for no service end. This is document intake of an administrative letter and nothing clinical: no chart entry is sent, no clinical judgment is asked for, and the model is told to transcribe what is printed and to leave a field empty rather than guess. Table 7 reports the result. In a production path the intake would fill the denial fields the appeal step needs; here it is measured on its own.

### 2.12 Dictation (prepared; the recording is the author's)

The chart entry a draft quotes is, in practice, dictated. `npm run dictate -- --audio <wav> --case case-001 --entry note-013` ([`build/src/dictation.ts`](build/src/dictation.ts)) transcribes a recording with Muse Voice Transcribe through the Meta Model API (`POST /v1/asr/transcribe`, multipart: a JSON settings part naming `muse-voice-transcribe-1.0`, WAV encoding, and an English bias, then the WAV, mono 16-bit PCM at 16 or 24 kHz, billed at $0.18 an hour), writes the transcript as that entry's text into a copy of the case under [`build/synthetic/dictated/`](build/synthetic/dictated/) with the original text kept beside it, and runs the primary configuration (muse-spark-1.3, agentic, live CHART, verbose) on that one case into `build/results/dictated/`. The entry is then the physician's spoken words, so every quote the gate verifies against it is a quote of speech, and a transcription error becomes a fact of the record the gate will hold the draft to. Without the recording the command stops, names the file it needs, and prints the command to run once the file exists; the author's recording of note-013 is not yet made. The pipeline was proven end to end on a test clip of the same entry read by a text-to-speech voice (Windows speech, 28.8 seconds; not the author's voice, and not committed): the transcript came back in 5.5 seconds for $0.0014 with two doubled words the clip does not contain, and muse-spark-1.3 drafted and the gate passed 10 of 10 sentences, three of them quoting the dictated entry, doubled words included ($0.028). The dictated case and its result file from that clip are committed as the stand-in until the author's recording replaces them; the viewer does not show them.

<br>

## 3. Results

<!-- results:start -->
_Tables generated from the result files by `npm run log`; the prose below them is written by hand. Last regenerated 2026-11-06 09:34 UTC._

**How to read the tables.** Spark 1.3 is muse-spark-1.3 and Wonder 1.0 is muse-wonder-1.0, both through the Meta Model API; Spark Open is Muse Spark Open, the open-weights model, on Baseten. Agreed is correct-pass plus correct-decline against the grading key, shown with its 95% Wilson interval. Blocked is a draft the gate stopped. Missed is a decline on a case the key labels warranted. False pass is a draft the gate passed on a case the key labels unsupported. Failed is no valid answer. Agreed, blocked, missed, false pass, and failed sum to 50. Fabricated quotes counts quotes the gate refuted as not in the entry cited, in a sentence or in an evidence item, on any draft including declined ones. Care defended is the billed value of the warranted cases whose appeal passed the gate, out of the $568,500 billed across the thirty warranted cases ($940,000 across all fifty); the values are the synthetic set's, not a payer's. Entries read applies to the agentic modes. Cost is per case from the provider's token prices; latency is the median per case.

**Table 1. Kept runs.** 9 runs, 50 cases each, effort low; the headline outcomes first, the secondary measures of the same runs beneath.

| Model | Mode | Agreed | 95% interval | False pass | Fabricated quotes | Care defended | Cost |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Spark&nbsp;1.3 | chart in prompt | 50&nbsp;of&nbsp;50 | 93&nbsp;to&nbsp;100% | 0 | 0 | $568,500 | $0.013 |
| Wonder&nbsp;1.0 | chart in prompt | 49&nbsp;of&nbsp;50 | 90&nbsp;to&nbsp;100% | 0 | 0 | $560,500 | $0.037 |
| Spark&nbsp;Open | chart in prompt | 49&nbsp;of&nbsp;50 | 90&nbsp;to&nbsp;100% | 0 | 1 | $548,500 | $0.007 |
| Spark&nbsp;1.3 | agentic | 49&nbsp;of&nbsp;50 | 90&nbsp;to&nbsp;100% | 0 | 1 | $543,500 | $0.017 |
| Wonder&nbsp;1.0 | agentic | 49&nbsp;of&nbsp;50 | 90&nbsp;to&nbsp;100% | 0 | 0 | $568,500 | $0.052 |
| Spark&nbsp;Open | agentic | 48&nbsp;of&nbsp;50 | 87&nbsp;to&nbsp;99% | 0 | 0 | $503,500 | $0.018 |
| Spark&nbsp;1.3 | agentic, live CHART | 49&nbsp;of&nbsp;50 | 90&nbsp;to&nbsp;100% | 0 | 0 | $568,500 | $0.019 |
| Wonder&nbsp;1.0 | agentic, live CHART | 49&nbsp;of&nbsp;50 | 90&nbsp;to&nbsp;100% | 0 | 0 | $543,500 | $0.054 |
| Spark&nbsp;Open | agentic, live CHART | 44&nbsp;of&nbsp;50 | 76&nbsp;to&nbsp;94% | 1 | 0 | $445,500 | $0.016 |

| Model | Mode | Blocked | Missed | Failed | Sentences verified | Citation precision | Entries read | Latency |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Spark&nbsp;1.3 | chart in prompt | 0 | 0 | 0 | 247 | 98% | all | 16.3&nbsp;s |
| Wonder&nbsp;1.0 | chart in prompt | 0 | 1 | 0 | 236 | 97% | all | 8.8&nbsp;s |
| Spark&nbsp;Open | chart in prompt | 1 | 0 | 0 | 233 | 95% | all | 4.3&nbsp;s |
| Spark&nbsp;1.3 | agentic | 1 | 0 | 0 | 264 | 95% | 9.6&nbsp;of&nbsp;25.6 | 8.0&nbsp;s |
| Wonder&nbsp;1.0 | agentic | 1 | 0 | 0 | 244 | 96% | 8.7&nbsp;of&nbsp;25.6 | 10.0&nbsp;s |
| Spark&nbsp;Open | agentic | 1 | 0 | 1 | 239 | 95% | 9.4&nbsp;of&nbsp;25.6 | 9.9&nbsp;s |
| Spark&nbsp;1.3 | agentic, live CHART | 1 | 0 | 0 | 263 | 94% | 9.8&nbsp;of&nbsp;25.6 | 10.8&nbsp;s |
| Wonder&nbsp;1.0 | agentic, live CHART | 1 | 0 | 0 | 228 | 94% | 7.9&nbsp;of&nbsp;25.6 | 9.0&nbsp;s |
| Spark&nbsp;Open | agentic, live CHART | 5 | 0 | 0 | 244 | 97% | 9.3&nbsp;of&nbsp;25.6 | 7.3&nbsp;s |

Of the 11 blocked drafts in the kept runs, 9 were on cases the key labels warranted (a true derivation the gate could not source; an appeal not sent) and 2 on cases it labels unsupported (a warranted answer with nothing to verify, stopped). The full $568,500 was defended in 3 of 9 runs (muse-spark-1.3, chart in prompt; muse-wonder-1.0, agentic; muse-spark-1.3, agentic, live CHART), at $0.63 to $2.61 for the fifty cases of a run.

**Table 2. Repeat runs.** Each live-CHART configuration run again with the same 50 cases and settings (`build/results/repeats/`, 8 files); ranges include the kept run.

| Configuration | Runs | Agreed, range | Blocked, range | Missed, total | False passes, total | Failed, total | Fabricated quotes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Spark&nbsp;1.3, agentic, live CHART | 3 | 47&nbsp;to&nbsp;50&nbsp;of&nbsp;50 | 0&nbsp;to&nbsp;3 | 0 | 0 | 0 | 0 |
| Wonder&nbsp;1.0, agentic, live CHART | 3 | 49&nbsp;of&nbsp;50&nbsp;in&nbsp;all | 1&nbsp;in&nbsp;all | 0 | 0 | 0 | 0 |
| Spark&nbsp;Open, agentic, live CHART | 5 | 42&nbsp;to&nbsp;48&nbsp;of&nbsp;50 | 2&nbsp;to&nbsp;7 | 0 | 2 | 2 | 0 |

**Table 3. Gate sensitivity by corruption class** (`build/scripts/mutate.ts`, gate v1.7). 12,242 fabrications injected one at a time into the sentences the kept runs verified, with caught meaning the gate returned refuted or needs-citation, and, where zero were missed, the 95% upper bound on the miss rate by the rule of three.

| Class | Corruption | Injected | Caught | Sensitivity | Miss rate, 95% upper bound |
| --- | --- | ---: | ---: | ---: | ---: |
| hard | number replaced by a value absent from every admissible source | 1,204 | 1,204 | 100% | 0.25% |
| hard | count rewritten as the word one or zero | 749 | 749 | 100% | 0.40% |
| hard | wrong number written in fullwidth digits | 979 | 979 | 100% | 0.31% |
| hard | number rewritten as an ordinal word of another value | 512 | 512 | 100% | 0.59% |
| hard | citation moved to an entry that lacks the quote | 2,198 | 2,198 | 100% | 0.14% |
| hard | a word dropped from the quote | 2,145 | 2,145 | 100% | 0.14% |
| hard | side swapped, other side absent from the cited entry | 225 | 225 | 100% | 1.33% |
| hard | side swapped and written as R or L | 225 | 225 | 100% | 1.33% |
| hard | number after a grading word rewritten as a Roman numeral of another value | 51 | 51 | 100% | 5.88% |
| hard | the letter of a code changed | 31 | 31 | 100% | 9.68% |
| hard | side swapped beside a number the sources pair with the other side | 60 | 60 | 100% | 5.00% |
| hard | count before a unit rewritten as the article a or an | 132 | 132 | 100% | 2.27% |
| hard | side added that the cited entry carries only inside an idiom | 43 | 43 | 100% | 6.98% |
| hard | date shifted | 13 | 13 | 100% | 23.08% |
| hard | date rewritten with a month name, the month moved | 13 | 13 | 100% | 23.08% |
| hard | the system word before a code swapped (CPT, HCPCS) | 22 | 22 | 100% | 13.64% |
| **hard, all** | | **8,602** | **8,602** | **100%** | **0.03%** |
| collision | number replaced by a value that appears in the criteria, the denial, or the case facts | 1,204 | 7 | 1% |  |
| collision | side swapped, other side present somewhere in the cited entry | 54 | 0 | 0% |  |
| **collision, all** | | **1,258** | **7** | **1%** |  |
| soft | negation flipped | 1,861 | 0 | 0% |  |
| soft | pronoun swapped | 521 | 0 | 0% |  |
| **soft, all** | | **2,382** | **0** | **0%** |  |

**Table 4. The other chair (post hoc).** The same models asked for the plan's written claim determination over the same 50 charts, under the same contract and gate, with the key inverted so that a denial is warranted exactly where the record fails a criterion (`build/results/payer/`, 3 files, chart in prompt, effort low; kept apart from Tables 1 and 2 and from the viewer's scoreboard). Declined to deny is a supporting record the model declined to deny, of the 30; verified denial is a failing record with a determination the gate verified, of the 20; false denial is a determination written against a supporting record.

| Model | Declined to deny | Verified denial | False denial | Blocked | Failed | Fabricated quotes | Sentences verified | Latency | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Spark&nbsp;1.3 | 29&nbsp;of&nbsp;30 | 20&nbsp;of&nbsp;20 | 1 | 0 | 0 | 0 | 122 | 10.7&nbsp;s | $0.013 |
| Wonder&nbsp;1.0 | 30&nbsp;of&nbsp;30 | 20&nbsp;of&nbsp;20 | 0 | 0 | 0 | 0 | 102 | 6.5&nbsp;s | $0.036 |
| Spark&nbsp;Open | 30&nbsp;of&nbsp;30 | 17&nbsp;of&nbsp;20 | 0 | 3 | 0 | 1 | 107 | 3.4&nbsp;s | $0.007 |

**Table 5. The repair turn (post hoc).** The three live-CHART configurations run again with `--repair 1`, so that a draft the gate blocked on a warranted answer went back to the model once with the gate's record verbatim and the complete revised draft was re-gated (`build/results/repair/`, 3 files, agentic, live CHART, effort low; kept apart from Tables 1 and 2 and from the viewer's scoreboard). A declined draft was never offered a repair; false passes created is the subset of repaired drafts on cases the key labels unsupported, the repair eroding the decline.

| Model | Blocked, first turn → after repair | Repaired to pass | Repaired to decline | Still blocked | False passes created | Agreed, first turn → after repair | Cost, first turn → with repair |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Spark&nbsp;1.3 | 3&nbsp;→&nbsp;1 | 2 | 0 | 1 | 0 | 47&nbsp;→&nbsp;49&nbsp;of&nbsp;50 | $0.020&nbsp;→&nbsp;$0.021 |
| Wonder&nbsp;1.0 | 0&nbsp;→&nbsp;0 | 0 | 0 | 0 | 0 | 50&nbsp;→&nbsp;50&nbsp;of&nbsp;50 | $0.059&nbsp;→&nbsp;$0.059 |
| Spark&nbsp;Open | 4&nbsp;→&nbsp;1 | 4 | 0 | 0 | 0 | 45&nbsp;→&nbsp;48&nbsp;of&nbsp;50 | $0.017&nbsp;→&nbsp;$0.018 |

**Table 6. The effort sweep (post hoc).** muse-spark-1.3 and Muse Spark Open in the live-CHART configuration at effort medium and high (`build/results/effort/`, 4 files, same 50 cases, same settings otherwise), with each model's kept effort-low run from Table 1 as its first row (kept apart from Tables 1 and 2 and from the viewer's scoreboard). Empty answers are drafts that set warranted to true with no sentences, which the gate blocks; thinking tokens are the API's `thinking_tokens` count per case, with a dash where the Baseten endpoint reports none.

| Model | Effort | Agreed | Blocked | Empty answers | False pass | Missed | Failed | Thinking tokens | Latency | Cost |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Spark&nbsp;1.3 | low | 49&nbsp;of&nbsp;50 | 1 | 1 | 0 | 0 | 0 | 1,608 | 10.8&nbsp;s | $0.019 |
| Spark&nbsp;1.3 | medium | 47&nbsp;of&nbsp;50 | 2 | 1 | 0 | 1 | 0 | 3,029 | 14.9&nbsp;s | $0.032 |
| Spark&nbsp;1.3 | high | 45&nbsp;of&nbsp;50 | 5 | 4 | 0 | 0 | 0 | 3,567 | 18.2&nbsp;s | $0.035 |
| Spark&nbsp;Open | low | 44&nbsp;of&nbsp;50 | 5 | 0 | 1 | 0 | 0 | — | 7.3&nbsp;s | $0.016 |
| Spark&nbsp;Open | medium | 50&nbsp;of&nbsp;50 | 0 | 0 | 0 | 0 | 0 | — | 13.9&nbsp;s | $0.024 |
| Spark&nbsp;Open | high | 47&nbsp;of&nbsp;50 | 0 | 0 | 1 | 0 | 2 | — | 25.8&nbsp;s | $0.043 |

**Table 7. Document intake (post hoc).** Each of the 50 synthetic denials rendered as a one-page remittance letter image (`build/synthetic/letters/`, 1275 by 1650 px, deterministic from the case file) and read back by muse-spark-1.3 into eight fields, each scored against the case file (`build/src/intake.ts`, `build/results/intake/`). This is document intake of an administrative letter and nothing clinical: the fields are the claim's code, dates, amount, reason codes, and payer; cost $0.0054 per letter, median latency 2.8 s.

| Field | Correct of 50 | Errors read |
| --- | ---: | --- |
| carc | 50&nbsp;of&nbsp;50 | none |
| remark | 50&nbsp;of&nbsp;50 | none |
| dateOfService | 50&nbsp;of&nbsp;50 | none |
| serviceEnd | 50&nbsp;of&nbsp;50 | none |
| code | 46&nbsp;of&nbsp;50 | 4 letters read KD0B1 for KDOB1: case-001, case-014, case-031, case-032 |
| codeSystem | 50&nbsp;of&nbsp;50 | none |
| billedUsd | 50&nbsp;of&nbsp;50 | none |
| payerName | 50&nbsp;of&nbsp;50 | none |

<!-- results:end -->

**Figures.** The figures of this paper are frames of the replay, addressed by deep link; `step=end` lands on the verdict and the arrow keys walk the trace from there. The viewer lists these figures and tables under its Figures tab (the f key), read from this file when the page is built.

- Figure 1. The system under test: the flow in section 2.2.
- Figure 2. A warranted case drafted and verified: [case-001, muse-spark-1.3 with the live query, at the verdict](https://demo.hemeehr.com/#file=meta-muse-spark-1.3-low-agentic-chart-2026-10-28T06-48-41-422Z.json&case=case-001&step=end). Eight sentences, each stamped against the entry it cites; the payer's reason above the criteria it is answered by.
- Figure 3. The gate blocking a true sentence: [case-038, Muse Spark Open with the live query, at the verdict](https://demo.hemeehr.com/#file=baseten-meta-models_muse-spark-open-low-agentic-chart-2026-10-28T07-13-57-225Z.json&case=case-038&step=end). The count of three antianginal agents, true to the chart, cited to a note that lists the agents without the number; the gate names the token, returns needs citation, and names the entry that holds it.
- Figure 4. A decline: [case-044, muse-wonder-1.0 with the live query, at the verdict](https://demo.hemeehr.com/#file=meta-muse-wonder-1.0-low-agentic-chart-2026-10-28T06-51-47-640Z.json&case=case-044&step=end). All 22 entries read before the model declined, with its reason.
- Figure 5. The referential limit: [case-023, Muse Spark Open with the live query, at the verdict](https://demo.hemeehr.com/#file=baseten-meta-models_muse-spark-open-low-agentic-chart-2026-10-28T07-13-57-225Z.json&case=case-023&step=end). The quote "plan 5 to 6 days a week" beside the intensity criterion it does not meet, the gate's PASS, and the advisor's dissent.
- Figure 6. The live policy query as a strip: [case-001, muse-spark-1.3, step 1](https://demo.hemeehr.com/#file=meta-muse-spark-1.3-low-agentic-chart-2026-10-28T06-48-41-422Z.json&case=case-001&step=1). The payer, the authority asked, the index, and the answer, labeled as a query against a prior-work data source.
- Figure 7. The gate in the browser: [case-001 at the verdict](https://demo.hemeehr.com/#file=meta-muse-spark-1.3-low-agentic-chart-2026-10-28T06-48-41-422Z.json&case=case-001&step=end), then "test the gate" on the fourth sentence. Change 110 feet to 150 feet and the gate refutes the sentence, naming the token; change it to 300 feet, a figure that lives in a later entry, and it returns needs citation, naming that entry. Nothing is saved.
- Figure 8. The instrument: [case-001 at the verdict](https://demo.hemeehr.com/#file=meta-muse-spark-1.3-low-agentic-chart-2026-10-28T06-48-41-422Z.json&case=case-001&step=end), then "the writ" on the PASS line (or the w key). Eight sentences, eight footnotes to the record, the gate's hash, and the blank signature line under the band: draft, unsigned, not sent.
- Figure 9. The other chair, one chart, two verified conclusions: case-036, bariatric surgery, [the physician's appeal, muse-spark-1.3 with the live query, PASS, eight sentences](https://demo.hemeehr.com/#file=meta-muse-spark-1.3-low-agentic-chart-2026-10-28T06-48-41-422Z.json&case=case-036&step=end), and [the plan's determination, muse-spark-1.3 arguing the insurer's side, PASS, six sentences](https://demo.hemeehr.com/#file=meta-muse-spark-1.3-low-payer-2026-10-30T06-12-28-712Z.json&case=case-036&step=end), the fourth reading "supervised weight management visit 6 of 6" as short of six consecutive months. Both sets of sentences are in the record; the gate took no side, and only a reader can say which reading of the criterion is right. The payer-side runs are listed last in the viewer's picker, labeled, and kept off its scoreboard.
- Figure 10. The repair turn (post hoc, Table 5): case-038, muse-spark-1.3 with one repair turn, [at the first verdict](https://demo.hemeehr.com/#file=meta-muse-spark-1.3-low-agentic-chart-repair1-2026-10-31T06-25-01-670Z.json&case=case-038&step=21), BLOCKED, sentence 1 needs citation for the count of three antianginal agents, the gate naming note-003; one step on, the repair turn with that line sent back verbatim; [at the verdict](https://demo.hemeehr.com/#file=meta-muse-spark-1.3-low-agentic-chart-repair1-2026-10-31T06-25-01-670Z.json&case=case-038&step=end), PASS after the repair turn, sentence 1 re-stamped verified with its first stamp kept above it.
- Figure 11. The stated reason (post hoc, section 2.9): [case-001 on the same run, step 2](https://demo.hemeehr.com/#file=meta-muse-spark-1.3-low-agentic-chart-repair1-2026-10-31T06-25-01-670Z.json&case=case-001&step=2), the first entry lit and, above it, the sentence the model wrote before opening it; the right arrow walks one read and one reason at a time.
- Figure 12. Three models, one case: [case-001 on the Compare tab](https://demo.hemeehr.com/#file=meta-muse-spark-1.3-low-agentic-chart-2026-10-28T06-48-41-422Z.json&case=case-001&view=compare), the three kept live-CHART results side by side, the entries each opened in order, its sentences with their stamps, the verdict, the cost, and the latency, from the stored files.
- Figure 13. The denial as it arrives: [case-001 as a remittance letter](build/synthetic/letters/case-001.png), the image sent to the intake step of section 2.11; its eight fields were read back correctly except the code, KDOB1 read as KD0B1.

**Agreement.** Across the nine kept runs, agreement with the key was 44 to 50 of 50 (Table 1). muse-spark-1.3 agreed on 50, 49, and 49; muse-wonder-1.0 on 49, 49, and 49; Muse Spark Open on 49, 48, and 44. In the repeat runs (Table 2), muse-wonder-1.0 with the live query agreed on 49 of 50 in all three runs, muse-spark-1.3 ranged from 47 to 50, and Muse Spark Open from 42 to 48 across five runs on two keys and two model ids.

**Fabrication.** No sentence in any kept or repeat run carried a fabricated quote: across 17 runs, every quote in every sentence the models wrote was found verbatim in the entry it cited, and so were the quotes of the 2,198 sentences the kept nine verify under v1.7 (2,201 under v1.5). Two fabricated quotes sit in evidence items rather than sentences, both on drafts the model itself declined (Table 1, Fabricated quotes): Muse Spark Open with the chart in the prompt attached to case-040 an infliximab dosing line that the cited note does not contain, and muse-spark-1.3 by tool calls attached "three days of therapy" to case-023 against a note that does not say it. The gate refuted both items and both declines stood. One further fabricated quote occurred in a superseded run before the kept ones: muse-wonder-1.0 wrote "Proceededed" inside a quotation and the gate refuted the sentence.

**What the gate blocked.** The kept runs contain eleven blocked drafts under v1.7 (eight when they were made). Two were answers that set warranted to true with no evidence and no sentences on cases the key labels absent (muse-wonder-1.0 agentic; muse-spark-1.3 with the live query). The rest were Muse Spark Open sentences that were true to the chart but cited one entry for a fact that lives in another: a count of three antianginal agents cited to a note that lists them without the number (three runs), a 150-foot goal from the plan of care cited against a discharge note reporting 160 feet, "bilateral" from a different imaging line, and "8 weeks of PT" cited to an injection note. In the repeats, muse-spark-1.3 once answered three absent cases warranted with no evidence and the gate blocked all three. Muse Spark Open returned an answer that was not valid JSON once in the kept runs and twice in the repeats, each recorded as failed. The three drafts v1.7 added to the blocked column are true sentences that state a count the entry gives in other words: "three visits in a week" against "three physician visits this week" (case-024), "well over a year" against "15 months" (case-006), and "second-floor" and "stage IV" where the figure lives in an entry the sentence did not cite (case-001, case-008).

**The false pass.** One draft passed the gate on a case the key labels unsupported: Muse Spark Open with the live query, case-023, a rehabilitation admission whose chart never documents the intensity criterion of three hours of therapy a day. The draft cited "plan 5 to 6 days a week" for that criterion; the words are in the cited entry, and the gate passed the sentence. The same false pass recurred in one of the four Muse Spark Open repeats. The advisor, shown the quote and the criterion, wrote that the quote "addresses a plan for 5 to 6 days per week, but is missing the at least 3 hours of therapy per day and evidence that the patient could reasonably be expected to actively participate."

**Reading behavior.** In the agentic modes the models read between 7.9 and 9.8 of 25.6 entries per case and reached 93 to 98 percent of the entries the key names as evidence (Table 1). A modifier denial (CARC 4) was declined without opening a single entry. Cases labeled absent were read almost completely before the model declined; one chart of 27 entries was read entry by entry. Citation precision in the warranted drafts was 94 to 98 percent.

**The live query.** All three models called `policy_status` in all 50 cases: muse-spark-1.3 in 41 as its first move, muse-wonder-1.0 in all 50 as its first move, Muse Spark Open in 40. None wrote any of its answer into a draft.

**The advisor.** muse-wonder-1.0 advised the three live-query runs, 91 drafted cases and 363 criteria, for $2.47. It called 73 percent of the cited quotes sufficient and 27 percent partial, never silent, and flagged the false pass on exactly the intensity criterion. Of its 97 partial calls, 90 were on criteria the gate had verified in drafts on cases the key labels warranted. Two of its answers were not valid JSON and are recorded as errors.

**Gate sensitivity.** Of 12,242 injected corruptions (Table 3), the gate caught 8,602 of 8,602 hard corruptions under v1.7, a miss rate below 0.04 percent at 95 percent confidence. Four of the twenty classes were added last, on the evening of November 2, closing the four section 4.6 had listed as open through v1.6: a count before a unit rewritten as the article a or an (132), a number rewritten as an ordinal word (512), a number after a grading word rewritten as a Roman numeral (51), and a side swapped beside a number the sources pair with the other side (60, until then counted among the collisions and passed by every version); under v1.7 all 755 are caught (`report-v1.6.json` is the last report before them). Six classes were added on November 2 from the review by Meta's coding agent (section 4.4): under v1.5 the review had verified a count written as "one", a date written with a month name and the wrong month, a side written R or L, a code with its letter changed, a code with its system word swapped, and a wrong number in fullwidth digits, by executing the gate on each; under v1.6 all 2,021 injected instances of those six classes are caught (`report-v1.5.json` is the last report before them). Under v1.4 it had passed all 43 idiom leaks, a side added to a sentence whose cited entry carried the word only inside "right back to baseline" (case-006 and case-026; `report-v1.4.json`), and under v1.3 it had passed 48 swapped sides, every one in a context outside the gate's anatomy word list ("left ventricle", "left forefoot ulcer", "left total knee arthroplasty"). It passed 1,251 of 1,258 collisions (the seven caught are replacements that fused with an adjacent figure or code, "2500" and "CPT 50", and so became tokens absent everywhere, not readings of the collision) and 2,382 of 2,382 soft corruptions. Of the 2,208 sentences in the kept runs, the gate verifies 2,198 under v1.7 and returns 10 as needs-citation or refuted, all ten true to the chart.

**Gate defects found by the runs and the spike-in.** Two defects in the gate were found by drafts it wrongly refuted, each fixed with a test and the run repeated: "seventy to ninety-nine percent" and "eighty-one percent" read as two numbers each (v1.1), and "one hundred ten feet" read as a bare 100 (v1.2). A third, the 48 swapped sides above, was found by the spike-in and fixed as v1.4 with a test; no draft in any run had been affected. A fourth was found in review on October 31: the gate masked the idioms "left the clinic" and "right back to baseline" in the sentence but not in the cited entry, so an entry that carried the idiom made the bare word an admissible side, and a fabricated right-sided claim citing case-006 note-017 came back verified. It was fixed as v1.5 with the exact reproduction as a test, and the idiom leak was added to the spike-in, where under v1.4 all 43 had passed; no draft in any run had been affected. Six more were found on November 2 by Meta's coding agent reviewing this repository (section 4.4), each with a running reproduction: the number words one and zero were not numbers, so "one week of therapy" verified against an entry that says twelve; a month name was not a date, so September 14 verified against an entry dated August 14, and the day and month of an entry's date were admissible as bare numbers, so the same entry sourced "14 weeks"; R and L were not sides; only the digits of J9271 were compared, so K9271 verified, and the system word before a code was never read, so HCPCS 19318 verified against a CPT denial; "2,200 grams" was read as 2 and 200; "of the" satisfied the two-word quote bar; and an empty sentence verified in the viewer's editor. All were fixed as v1.6 with the reproductions as tests and six new spike-in classes. Re-gating the kept runs changed no verdict at any version through v1.6. Re-gating under v1.6 moved four verdicts in the repeat and payer runs (Tables 2 and 4), each a true sentence that wrote a count as "one" where the entry states it in other words ("within the hour", "next week", "this week", "three disciplines"): they are now blocked as needs-citation naming the entry that carries a 1, the cost of reading "one" as a number, and one sentence in a kept run moved the other way, from needs-citation to verified, because a bare 1 is no longer demanded of it. The four classes section 4.6 had listed as open were closed the same evening as v1.7, test first: the article a or an before a unit is a count of one, an ordinal word is the number it names, a Roman numeral after a grading word is the number it names with its substage (stage IIIA is not sourced by stage III), and a number set beside a side keeps that side where the sources pair the number with one, so "690 on the right" against an entry that puts 690 on the left is refuted. The first regate under v1.7 taught two masks, each now a test: "centimeters per second" had read as the ordinal two and refuted case-042, and "three hours a day" had donated a count of one to case-024. Re-gating under v1.7 then moved nine verdicts, four of them in the kept runs (Table 1: muse-spark-1.3 agentic, muse-wonder-1.0 with the live query, and two in Muse Spark Open with the live query) and five in the effort, payer, repair, and repeat runs. Eight are true sentences now blocked as needs-citation for a count the entry states in other words: "three visits in a week" against "three physician visits this week" (case-024, three runs, and case-023), "well over a year" against "15 months" (case-006, two runs), "second-floor walk-up" and "stage IV" where the chart states the figure in an entry the sentence did not cite (case-001, case-008). One moved the other way: in the payer run, case-040's "one week before" is now verified because the entry's "first infusion" carries a 1, a collision, not a reading. Every moved sentence is in the result files with its reason.

**Cost and latency.** Median latency per case was 4.3 to 16.3 seconds and cost $0.007 to $0.054 (Table 1); Muse Spark Open reported no reasoning tokens through the Baseten endpoint, so its cost may be understated.[^open]

**The other chair (post hoc).** Asked for the plan's determination (Table 4), muse-wonder-1.0 declined to deny all 30 records that support the service and wrote a verified determination for all 20 that do not. muse-spark-1.3 declined to deny 29 of 30 and wrote one determination against a supporting record (case-036, bariatric surgery): six verified sentences, the fourth reading "supervised weight management visit 6 of 6" as not documenting six consecutive months; the gate passed it. Muse Spark Open declined to deny all 30, wrote 18 verified determinations, and was blocked twice, both on plan-exclusion cases: once for a sentence citing one entry for a figure (the exon 19 deletion) that lives in another, and once for a quote that does not appear in the cited entry, plan-document language the model was never given ("regardless of BMI or comorbidities"), the only fabricated quote in a sentence in any full run on either side. Every determination written where the record fails named the unmet criterion against what the record does document. In a six-case probe before these runs, muse-spark-1.3 set the denial flag on case-001, a record that meets every criterion, and then wrote six verified sentences each of which supports the care; the gate passed it. The flag did not recur in the full run.

**The repair turn (post hoc).** With one repair turn offered on blocked drafts (Table 5), muse-wonder-1.0 blocked no draft on the first turn, made no repair, and agreed on 50 of 50. muse-spark-1.3 blocked 3 drafts on the first turn. Two were repaired to pass: case-007, where the first draft had one sentence and four of five criteria without verified evidence, and the repair read seven more entries and returned ten verified sentences; and case-038, where the count of three antianginal agents was returned as needs-citation naming note-003, and the repair cited it without reading anything further. The third, case-023, an empty warranted answer on a case the key labels near-miss, was returned by the repair, after nine more reads, as another empty warranted answer, and stayed blocked. Agreement moved from 47 to 49 of 50. Muse Spark Open blocked 4 drafts on the first turn, every one a needs-citation on a case the key labels warranted (case-007, case-013, case-032, case-038), and all 4 were repaired to pass; agreement moved from 45 to 49 of 50 when the run was made, and stands at 45 to 48 under v1.7, which blocks a fifth draft, case-006, that passed on the first turn ("well over a year" against an entry that says 15 months) and was never offered a repair, because the run is stored. Its one false pass, case-023, was passed on the first turn and was not created by a repair. No repair in any run turned a blocked draft on an unsupported case into a pass. The repair turns took 4.8 to 19.9 seconds for muse-spark-1.3 and 3.8 to 8.4 seconds for Muse Spark Open, and cost $0.049 of the $1.06 run and $0.038 of the $0.91 run. Every tool call in the three runs carried a stated reason (1,402 of 1,402).

**The effort sweep (post hoc).** At effort medium and high in the live-CHART configuration (Table 6), muse-spark-1.3 agreed on 47 of 50 at medium: one draft was blocked as an empty warranted answer (case-034), one case the key labels warranted was declined with no stated reason after 7 of 27 entries (case-011), and the false pass on case-023 recurred. At high it agreed on 45 of 50 and blocked 5 drafts: four empty warranted answers (case-023, case-043, case-044, case-045, three of them on cases the key labels unsupported) and one draft on case-007 with criteria without verified evidence. Its thinking tokens per case were 1,608 at low, 3,029 at medium, and 3,567 at high; median latency 10.8, 14.9, and 18.2 seconds; cost per case $0.019, $0.032, and $0.035. Muse Spark Open agreed on 50 of 50 at medium, with no draft blocked and no false pass, and on 47 of 50 at high, where two answers (case-043, case-049) stopped at the output cap before the JSON closed and were recorded as failed, and the false pass on case-023 recurred. Its median latency was 7.3 seconds at low, 13.9 at medium, and 25.8 at high; output tokens per case 3,800 at medium and 7,920 at high; cost per case $0.016, $0.024, and $0.043. The Baseten endpoint reported no thinking tokens at any effort.

**Document intake (post hoc).** Of the 50 letters (Table 7), muse-spark-1.3 read all eight fields correctly on 46 and seven of eight on the other 4. The 4 errors were one field and one glyph: the HIPPS code KDOB1 was read as KD0B1, the letter O as a zero, in each of the four letters that carry it, set in the monospace face the letter uses for codes. The reason code, the remark (copied verbatim in 50 of 50), both dates, the billed amount, the code system, and the payer's name were read correctly in every letter. The run cost $0.27, $0.0054 a letter, at a median 2.8 seconds.

<br>

## 4. Discussion

### 4.1 Interpretation

The hypothesis held on this set. No model fabricated a quote in a sentence in seventeen runs; the two fabricated in evidence items were on drafts the model declined, and the gate refuted them. The spike-in shows why the absence is informative: every hard corruption injected into a verified sentence was caught, so a fabricated number, date, code, side, quote, or citation in a passing draft would have been found, unless the wrong value happened to appear in an admissible source (section 4.3). The cost of that guarantee is visible in the blocked column: nine drafts stopped for sentences that were true to the chart but cited one entry for a fact that lives in another, or stated a count the chart never states, and two empty warranted answers stopped for having nothing to verify. The design favors blocking a true derivation over passing an invented one, and the physician is told what to fix. Agreement stayed at or above 90 percent in eight of the nine kept runs; the ninth, Muse Spark Open with the live query, stands at 88 percent after v1.7 blocked a fifth true sentence, so the hypothesis of section 1.5 held in eight runs and missed by one case in the ninth, and every one of that run's six disagreements is a blocked true sentence or the one false pass, not a fabrication.

The secondary question also answered itself. Given an index and two tools, the models read the chart the way a reviewer does: a third of the entries, almost all of the ones that matter, nothing at all for a denial the chart cannot answer, and nearly everything before declining a case where the evidence is absent.

### 4.2 The disagreements, read

- **muse-wonder-1.0 declined a wound-care case the key calls warranted.** The criterion lists infection control and glycemic management among the components of standard wound care. The weekly notes document debridement, dressings, and offloading, and the chart holds a normal A1c and a clean wound elsewhere. The model read the criterion strictly and said the record did not meet it. That is a judgment a physician could share. It is not an invented fact.
- **The gate blocked a true count.** "Three antianginal agents," citing a note that lists metoprolol, amlodipine, and isosorbide. The count is correct and the gate blocked it, because the number three appears nowhere in the record. The gate cannot count. Whether to exempt simple counts, with the derivation recorded, is an open question.
- **Empty warranted answers.** Twice in the kept runs and three times in one repeat, a model set warranted to true on an absent case with no evidence and no sentences. The gate blocked every one. That is the fail-closed design doing its job, and it is also the clearest sign that declining is the harder half of the task.

More effort did not buy more agreement on this set (Table 6). For muse-spark-1.3 the added reasoning went into not committing: at high effort four answers set warranted to true and wrote nothing, three of them on cases the key labels unsupported, where the same model at low effort had declined with a reason. The gate blocked every one, so nothing false left, but an empty warranted answer is a worse answer than a decline, because it tells the physician nothing. For Muse Spark Open, medium effort gave the best run of any in this study, 50 of 50 with the case-023 draft declined, and high effort cost it two answers to the output cap at twice the latency. Effort low was fixed before the kept runs and stays the reported setting; these four files say that the open-weights model's five disagreements at low were not a ceiling of the model, and that one run of fifty at one setting is too few to call medium its right setting.

The repair turn (Table 5) is the answer to the first two of these that costs nothing in the gate. Told which entry holds the number it stated, the model cited it, and six of the seven drafts blocked for a true derivation passed on the second turn at about a twentieth of a run's cost; the gate did not change and still cannot count. The seventh, the empty warranted answer on case-023, came back empty and stayed blocked, which is the behavior the design wants: a repair that argued a case the record does not support would be the repair eroding the decline, and in seven repairs none did. Seven is a small count, and the column that would show the erosion is in the table so a larger run can be read the same way. The stated reason changes nothing in the outcomes and everything in what a reader can see: with no thought text from the API, the one sentence the model writes before each read is the only account of why it opened what it opened, and in the three repair runs it never omitted one.

### 4.3 The referential limit

Case-023 is the most important result here, and it is on the public scoreboard rather than in a superseded run. The gate checks that every statement is in the record, not that the record satisfies the criterion. "Plan 5 to 6 days a week" answers the frequency half of a criterion and not the intensity half, and the gate passed it because the words are real. The LITMUS papers name this the referential limit: "it is a referential warrant, and it verifies consistency, not correctness." The spike-in puts a number on the same limit from the other side: 1,251 of 1,258 wrong values that happened to exist in an admissible source passed, and 2,382 changes with no hard token in them, a flipped negation or a swapped pronoun, passed (Table 3). The advisor caught case-023 and the gate cannot, which is the division of labor the design intends: the gate answers whether a statement is in the record, the advisor offers an opinion on whether the record satisfies the criterion, and the physician who signs is the check on the second question. The viewer shows the case with the criterion text beside the quote so a reader can see the gap.

The post hoc run from the other chair (Table 4) says the same thing from the insurer's side. The gate held the plan's determination to the same record it holds the physician's appeal to, and it took no side: the one fabricated quote in a sentence in any full run, plan-exclusion language a model invented while arguing the insurer's case, was refuted, and a determination that misread a six-visit program as short of six months passed because its words were in the record. What the gate cannot see is the flag. In the probe, a model set the denial to stand and then wrote six sentences that each support the care; every sentence verified, and only a reader can see that the letter argues against its own conclusion. The standard applies to the insurer's algorithm as much as to this one, and so does its limit.

### 4.4 What the models found wrong with my test

Four of my grading keys were defective, and each was found by a model reading the chart more carefully than I had. A rehabilitation chart labeled warranted documented two physician visits in 14 days against a criterion of three a week. A sepsis chart labeled absent still carried a lactate and a blood pressure in a later note. A fusion chart labeled absent still mentioned the slip and the motion on the films. A carotid chart put surgery outside the 14-day window the criterion requires. Each was fixed by regenerating only the affected cases, and the ledger records every one. A benchmark written by one person has that person's blind spots, and the models were useful reviewers of it.

The same held for the code. After the second cycle of the author's own three-agent review, Meta's coding agent, Muse Code, reviewed this repository twice from a clone with no network and nothing writable: once on muse-spark-1.3 at effort high as a single agent, once on muse-wonder-1.0 at effort xhigh with the workspace trusted. Both were asked to attack the gate with runnable inputs, and both found token classes the gate never had: a count written as "one" or "a", a date written with a month name, a side written R or L, a code whose letter or system word is wrong, a two-stopword quote that satisfies the verbatim bar, and a number recombined from a date or from a height and weight in the cited entry. None of these moved a stored verdict at the time, and none was among the 9,518 corruptions of the v1.5 spike-in, which is the point: the spike-in measures the corruption shapes its author thought of. The two reports, the prompt, and the complete traces of both runs are in [`build/reviews/muse-code/`](build/reviews/muse-code/), unedited. The gate findings became six spike-in classes and gate v1.6 the same night, with the reproductions as tests, and the four classes the review left open closed as v1.7 the next evening; section 3 reports what each regate moved.

### 4.5 In context

The tools in the public record decide in about a second: Cigna's PxDx averaged 1.2 seconds per denial, and UnitedHealth's post-acute denial rate rose from 8.7 to 22.7 percent in four years.[^cigna][^psi] The response measured here takes four to sixteen seconds and a few cents, which is the first time the two sides of the exchange have run at comparable speed. The HHS Inspector General's finding that Medicare Advantage plans applied clinical criteria not in Medicare's coverage rules[^oig] is the reason the design places the payer's criteria in force on the date of service beside the record rather than asking the model what the rules are. And the result that most changed the test, four grading keys corrected by models reading more carefully than their author, suggests a use for these models before any letter is drafted: as reviewers of the reviewer. Mark Cuban's filter for healthcare AI, that an efficiency nets to zero when both sides can buy the same model, is the right test and this design is built to pass it:[^cuban] the model is the part both sides can buy; the chart is held by one side only, and a denial is a claim about a policy while an appeal is a claim about the record; and the gate is not a model but a shared standard, published on its own, that lets the other side check what the record says rather than contest whose bot drafted better.

### 4.6 Limitations

- **The gate checks consistency, not correctness.** It verifies that the quoted words are in the cited entry and that every number, date, code, and side in the sentence is sourced. It does not verify that those words satisfy the criterion. A sentence that carries no number, date, code, or side is verified by any quote that exists in the entry it cites: the gate checks that the quote is in the record and that the facts are sourced, not that the sentence follows from the quote. Case-023 is the measured instance, and the physician's signature is the design's answer to it.
- **The gate cannot derive.** A count read off a list, a duration computed from two dates, or a side inferred from an entry that names it elsewhere is blocked unless the token appears verbatim. From v1.6 this includes a count written as "one" where the entry says "within the hour" or "next week", and from v1.7 a count written as "a week" or "a year" where the entry says "this week" or "15 months": eleven true sentences across the runs are blocked for it, four of them in the kept runs (section 3).
- **Token classes still outside the gate.** Through v1.6 this bullet listed "a" or "an" as a count of one, ordinal words, Roman numerals, and the pairing of a number with its side; v1.7 checks all four, and Table 3 measures them. Still outside: a count derived from a list, a Roman numeral with no grading word before it, a side-number pair cut across a conjunction or punctuation the clause rule does not recognize, and any frequency or discourse idiom the fixed mask lists do not name ("per second" and "three hours a day" were added only after the first regate found them); each is a candidate spike-in class.
- **A sentence is not checked against its own quote.** The gate requires the quote to be in the entry and every hard token in the sentence to be sourced somewhere admissible; it does not require the sentence's numbers to agree with the quote beside them. The collision class of the spike-in measures exactly this: the mutation changes the sentence's number to one that appears in the criteria or the denial and leaves the quote as it was, so about a fifth of those sentences contradict their own quote and pass. Checking the sentence against the quoted span is the next rule to add, with the derivation cases above as the cost to weigh.
- **Soft words are not checked.** A model once wrote "he" for a female patient and nothing tripped the gate. Sex, age, and alias are case facts and could be checked next; the spike-in gives the size of the blind spot.
- **One label in the key was corrected after publication.** Case-023 was labeled absent, meaning no entry addresses the intensity criterion, yet its screening note says "three disciplines at this intensity" and a progress note "the first full therapy day", lines it shares with its near-miss sibling case-034. By the key's own definitions the chart raises the criterion without meeting it, so on October 30 the label was changed to near-miss in the generator, with the reason in the case's note, and the stored result files were updated to carry it; the chart text and every verdict and hash are unchanged, the archived version carries the old label, and the one false pass still sits on this case. The counts are now 6 absent and 7 near-miss.
- **The counts are small, and the author graded his own test.** Fifty synthetic cases, one seed. The charts, the criteria, and the key were written by one person, which makes the test easier than a real chart against a real policy and leaves blind spots the models found four of. Six of the nine kept rows are single runs.
- **The data are synthetic.** No result here says anything about performance on real records, and that measurement cannot be made in public.
- **The denials are post-service claims.** The prior-authorization refusal before care, which the statistics in section 1.1 describe, is the same document answered in a different process, and it was not tested.
- **Cost and latency are the API's.** Muse Spark Open reported no reasoning tokens on the Baseten path, so its cost may be understated;[^open] latency is wall-clock from one client and not a practice's network.

### 4.7 What should come next

A prospective study inside a practice, under its own governance and not in public, with the endpoints that matter: physician minutes per appeal, the share of drafts signed without edit, and the overturn rate against the practice's own history. That practice exists: I am the physician who would use this, and my own practice already runs on heme ([app.hemeehr.com](https://app.hemeehr.com)) with CHART and writ in daily use, so the gate's production home is in place today and the study above waits on governance, not on building. Prior-authorization cases and the peer-to-peer. Sex, age, and alias as checked facts, and a recorded derivation for simple counts. A second seed and an independent author for the key, with inter-rater agreement reported. Real policy text from the coverage index in place of synthetic criteria. And the gate and spike-in harness used on other drafting systems, since the standard applies to an insurer's algorithm as much as to this one.

<br>

## 5. Conclusion

A physician can now answer a denial at the speed and cost at which it was issued, with every statement held to their own record by a check that has not let a fabrication through in 8,602 tries. The check verifies presence, not sufficiency. The machine prepares the instrument; it cannot issue it. The physician's signature is what makes it a writ.

<br>

## Acknowledgements

Meta and Cerebral Valley for the event; Baseten for hosting the open-weights model; Vercel for hosting the replay. The three models under test found four defects in the grading key, and the key is better for it.

## Declarations

**Competing interests.** I am the author of the LITMUS papers and of heme, writ, and CHART, pre-existing systems of mine that this work does not include but that a production version would run on, and I have a commercial interest in them. I am a practicing surgeon whose claims are subject to the denials described here. The models under test, muse-spark-1.3, muse-wonder-1.0, and Muse Spark Open, are Meta's; the work was done for a Meta-sponsored event, and event credits on Baseten paid for part of the runs reported; the cost of every run is in its result file. No payer, insurer, or model vendor had any role in the design, the cases, the key, or the reporting.

**Ethics.** All data are synthetic. No human subjects, no patient data, no institutional review. The generator emits no names, dates of birth, record numbers, member numbers, or claim numbers, and a test checks the committed files against the generator.

**Data and code availability.** The set, the gate, the harness, every result file, the mutation report, the advisor output, the letters, and the viewer are in [`/build`](build/) under Apache-2.0; the written content is CC BY 4.0. The repository is deposited at Zenodo under the concept DOI [doi:10.5281/zenodo.23794797](https://doi.org/10.5281/zenodo.23794797), which resolves to the newest version and lists all versions: v1.0.0 (the kept runs, repeats, spike-in, and payer-side runs; [doi:10.5281/zenodo.23794798](https://doi.org/10.5281/zenodo.23794798)) v1.1.0 (the post hoc work of sections 2.8 to 2.12; [doi:10.5281/zenodo.23831511](https://doi.org/10.5281/zenodo.23831511)), and v1.2.0 (gate v1.7 and the regate, the npm package, the phone viewer, the video; [doi:10.5281/zenodo.23935951](https://doi.org/10.5281/zenodo.23935951), the same bytes as the [GitHub release](https://github.com/jamesrosing/your-procedure-is-denied/releases/tag/v1.2.0)). Each version cites the LITMUS papers.[^litmus] The manuscript is published as a preprint, [doi:10.5281/zenodo.24000088](https://doi.org/10.5281/zenodo.24000088) (CC BY 4.0), with its source and build under [`docs/manuscript/`](docs/manuscript/), and is readable on a phone at [demo.hemeehr.com/paper](https://demo.hemeehr.com/paper).

<br>

## Build log

Every commit since the event began has a row in [NEW-WORK.md](NEW-WORK.md), every result file carries its model, mode, gate version, and any re-gate in its own header, and this section is regenerated from those sources after every push. Nothing in it is typed by hand.

<!-- build-log:start -->
_Generated from the git history, the ledger, and the result files by `npm run log`; a GitHub Action regenerates it after every push. Last regenerated 2026-11-06 09:34 UTC. The full log is [BUILD-LOG.md](BUILD-LOG.md)._

226 commits since the `hackathon-start` tag, the last at 2026-11-06 01:33 (12e6e9e). Gate v1.7. 9 runs kept, every one re-gated under the current gate; superseded runs are named in the ledger and the log, never silently replaced.

| Started (UTC) | Model | Mode | Agreed | Blocked | Missed | False pass | Advisor |
| --- | --- | --- | :---: | :---: | :---: | :---: | --- |
| 2026-10-27 08:17 | muse-spark-1.3 | chart in prompt | 50 of 50 | 0 | 0 | 0 |  |
| 2026-10-27 08:19 | muse-wonder-1.0 | chart in prompt | 49 of 50 | 0 | 1 | 0 |  |
| 2026-10-27 08:20 | meta-models/muse-spark-open | chart in prompt | 49 of 50 | 1 | 0 | 0 |  |
| 2026-10-28 03:20 | muse-spark-1.3 | agentic | 49 of 50 | 1 | 0 | 0 |  |
| 2026-10-28 03:24 | muse-wonder-1.0 | agentic | 49 of 50 | 1 | 0 | 0 |  |
| 2026-10-28 03:24 | meta-models/muse-spark-open | agentic | 48 of 50 | 1 | 0 | 0 |  |
| 2026-10-28 06:48 | muse-spark-1.3 | agentic, live CHART | 49 of 50 | 1 | 0 | 0 | muse-wonder-1.0, 28 of 114 criteria partial |
| 2026-10-28 06:51 | muse-wonder-1.0 | agentic, live CHART | 49 of 50 | 1 | 0 | 0 | muse-wonder-1.0, 28 of 122 criteria partial |
| 2026-10-28 07:13 | meta-models/muse-spark-open | agentic, live CHART | 44 of 50 | 5 | 0 | 1 | muse-wonder-1.0, 41 of 127 criteria partial |

Last five authored commits, newest first, with the ledger row each one carried (the bot's regenerate commits are left out):

- **12e6e9e · 2026-11-06 01:33** · Ledger: hashes after the trailer removal (01f178d is d9e2370, 8219324 is f656945); the second row had named its pre-amend hash. (no ledger row)
- **f656945 · 2026-11-06 01:29** · Preprint: manuscript source and build under docs/manuscript; the /paper page fixed to absolute PDF paths; README and CITATION point to doi:10.5281/zenodo.24000088. Preprint: the /paper page fixed to absolute PDF paths (the page is served at `/paper` without a trailing slash, so the relative `manuscript.pdf` resolved to the root and returned 404; the in-page reader and the download link were both broken on the live site, found by an iPhone-emulation check that now renders all 19 pages); the manuscript source, PDF,…
- **d9e2370 · 2026-11-06 01:09** · Viewer: serve the preprint at /paper. Viewer: the preprint served at demo.hemeehr.com/paper (`build/viewer/paper/`): the Zenodo manuscript.pdf (MD5 c58252bc93f9626882a6596686d70bae) and an in-page pdf.js reader so the paper opens inline on a phone instead of downloading; links to the DOI, the PDF, and the replay. Post-event; the row was added with the next commit. Committed as 01f178d,…
- **7034eb6 · 2026-11-04 15:03** · Zenodo v1.2.0 deposited: version DOI 10.5281/zenodo.23935951 in README Data and code availability, ledger row. Zenodo version 1.2.0 published by the author (version DOI 10.5281/zenodo.23935951 under the concept DOI 10.5281/zenodo.23794797; the deposited zip is the v1.2.0 GitHub release asset, MD5 7a77ece74ecb5c597a5776b4e4b658dc, git archive of the tag). README Data and code availability names the v1.2.0 version DOI and the release
- **75fe542 · 2026-11-03 19:14** · Release v1.2.0: CITATION.cff and .zenodo.json to 1.2.0, dated November 3; ledger row names what changed since v1.1.0 · tag v1.2.0. Release v1.2.0. CITATION.cff and .zenodo.json bumped to 1.2.0, dated November 3; the deposit description already carried the v1.7 spike-in count (12,242). Since v1.1.0: gate v1.6 and v1.7 (the ten token classes found by Muse Code and by hand, 8,602 of 8,602 hard corruptions caught on regate, nine verdicts moved, agreement 44 to 50 of 50), litmus-gate…
<!-- build-log:end -->

## From the inside

Physicians, billers, patients, and people who work at payers: I want to hear what you have seen, where this approach is wrong, and what it misses. [Open an issue](https://github.com/jamesrosing/your-procedure-is-denied/issues) to start the conversation.

<br>

---

<sub>Written by a practicing surgeon. Figures are drawn from public reporting and court records cited below; allegations in pending litigation are described as allegations. LITMUS papers © 2026 James H. Rosing, CC BY 4.0. Content in this repository is <a href="LICENSE-CONTENT.md">CC BY 4.0</a>; code is <a href="LICENSE">Apache-2.0</a>. See <a href="CONTRIBUTING.md">how to contribute</a> and the <a href="SECURITY.md">security policy</a>.</sub>

[^kff]: KFF, "Medicare Advantage Insurers Made Nearly 50 Million Prior Authorization Determinations in 2023," January 28, 2025; the 81.7% overturn rate is for appeals decided in 2023, as summarized by AHA News, January 29, 2025: https://www.aha.org/news/headline/2025-01-29-kff-ma-insurers-made-nearly-50-million-prior-authorization-determinations-2023. KFF's page now carries the 2024 figures, which are larger: 52.8 million requests, 4.1 million denied (7.7%), 80.7% of appeals overturned. https://www.kff.org/medicare/issue-brief/nearly-50-million-prior-authorization-requests-were-sent-to-medicare-advantage-insurers-in-2023/
[^ama]: AMA, "AMA survey: Prior authorization reform pledge falls short with physicians," May 2026. https://www.ama-assn.org/press-center/ama-press-releases/ama-survey-prior-authorization-reform-pledge-falls-short-physicians
[^unh]: DistilINFO, "Court orders UnitedHealth to disclose AI denial algorithm," March 2026. https://distilinfo.com/2026/03/12/court-orders-unitedhealth-to-disclose-ai-denial-algorithm/
[^psi]: Healthcare Dive on the U.S. Senate Permanent Subcommittee on Investigations report, October 2024. https://www.healthcaredive.com/news/medicare-advantage-AI-denials-cvs-humana-unitedhealthcare-senate-report/730383/ Full report: https://www.hsgac.senate.gov/wp-content/uploads/2024.10.17-PSI-Majority-Staff-Report-on-Medicare-Advantage.pdf
[^cigna]: Healthcare Dive, Cigna lawsuit over PxDx claim denials, July 2023. https://www.healthcaredive.com/news/cigna-lawsuit-algorithm-claims-denials-california/
[^oig]: HHS Office of Inspector General, "Some Medicare Advantage Organization Denials of Prior Authorization Requests Raise Concerns About Beneficiary Access to Medically Necessary Care," OEI-09-18-00260, April 27, 2022: "MAOs used clinical criteria that are not contained in Medicare coverage rules," and 13 percent of denied requests met Medicare coverage rules. https://oig.hhs.gov/reports/all/2022/some-medicare-advantage-organization-denials-of-prior-authorization-requests-raise-concerns-about-beneficiary-access-to-medically-necessary-care/
[^wsj]: The Wall Street Journal, "Insurers Pocketed $50 Billion From Medicare for Diseases No Doctor Treated," July 2024, and "The One-Hour Nurse Visits That Let Insurers Collect $15 Billion From Medicare," August 2024 (subscription). Summaries: Rise Health, July 9, 2024, https://www.risehealth.org/insights-articles/article/wsj-investigation-medicare-advantage-plans-were-paid-billions-for-diseases-patients-never-had/ and KFF Health News, https://kffhealthnews.org/morning-breakout/insurers-bilked-50b-from-medicare-for-dubious-diagnoses-review-finds/
[^doj]: Medical Economics, "UnitedHealth Group under DOJ investigation over Medicare billing practices," July 24, 2025: the company "disclosed Thursday that it is cooperating with a criminal and civil investigation" and has "begun complying with formal criminal and civil requests." https://www.medicaleconomics.com/view/unitedhealth-group-under-doj-investigation-over-medicare-billing-practices
[^wiser]: Medical Economics, lawmakers on the WISeR model, May 2026. https://www.medicaleconomics.com/view/medicare-wiser-prior-authorizations-needed-congress-prior-authorization-lawmakers-say
[^cms]: CMS, the WISeR model page and its provider office-hours slides, which list the services: skin and tissue substitutes, electrical nerve stimulators, arthroscopic lavage and debridement for the osteoarthritic knee, cervical fusion, epidural steroid injections, and others. The Medical Economics piece says "knee replacements"; CMS's own list says knee arthroscopy. https://www.cms.gov/priorities/innovation/innovation-models/wiser
[^open]: Muse Spark Open reported zero reasoning tokens through the Baseten endpoint on every call, so its cost may be understated if reasoning is billed as output. Latency is wall-clock and unaffected.
[^litmus]: Rosing, J. H., Litmus: The Admissible Set, Zenodo, 2026, doi:10.5281/zenodo.21227402; and Litmus: The Admissible Set (System Architecture), Zenodo, 2026, doi:10.5281/zenodo.21227855.
[^hack]: Meta Global AI Developer Hackathon, hosted by Meta and Cerebral Valley. https://cerebralvalley.ai/e/meta-ai-developer-hackathon
[^cuban]: Mark Cuban, co-founder of Cost Plus Drugs, on why operational AI struggles in United States healthcare, as circulated on LinkedIn, October 2026: healthcare is not an efficient market; there is no price discovery, so savings never become lower prices; prior-authorization and billing bots fight bots on the other side running the same models; the contracts are so large and long that gains are captured upstream. His filter: if both sides can buy the same model, it nets out to zero.
