# Spend Log — Ember Negation Gate

- **Budget cap:** `$10.0000` total across all runs (Meta Model API, `muse-ember-1.0` only; keep every request under 200K input tokens to avoid 3x billing).
- **Pricing (`muse-ember-1.0`):** input `$0.10/M`, cachedInput `$0.004/M`, cacheWrite `$0.10/M`, output `$0.50/M`.

| Date | Day | Run | Model | Cases | Max Input Tokens | Cost (USD) | Cumulative (USD) | Remaining (USD) | Artifact / Notes |
|---|---|---|---|---|---|---|---|---|---|
| 2026-11-27 | Day 1 | Offline setup & tests | none (offline) | 0 | 0 | $0.0000 | $0.0000 | $10.0000 | Fork + `npm test` (282 tests: 281 pass, 0 fail, 1 skipped) + `typecheck` |
| 2026-11-27 | Day 1 | `npm run test-call` (G1) | `muse-ember-1.0` | 1 call | 24 | $0.0001 | $0.0001 | $9.9999 | `build/results/ember-day1-probe/test-call.json` (`$0.0000754`) |
| 2026-11-27 | Day 1 | `npm run probe` (G1: low/low/medium/high + schema) | `muse-ember-1.0` | 4 calls | 6,943 | $0.0069 | $0.0070 | $9.9930 | `build/results/ember-day1-probe/probe.jsonl` (`$0.0069217`, 4/4 `schemaOk: true`) |
| 2026-11-27 | Day 1 | `--live --case case-001` smoke (G1) | `muse-ember-1.0` | 1 | 3,169 | $0.0014 | $0.0084 | $9.9916 | `build/results/ember-smoke/meta-muse-ember-1.0-low-2026-11-27T12-29-09-230Z.json` (`$0.0013984`, `correct-pass`, 9/9 verified) |
| 2026-11-27 | Day 1 | 50-case non-agentic baseline (G2/G3) | `muse-ember-1.0` | 50 | 3,871 | $0.0490 | $0.0574 | $9.9426 | `build/results/ember-baseline/meta-muse-ember-1.0-low-2026-11-27T12-29-36-516Z.json` (`$0.0490441`, 47/50 agreement) |
| 2026-11-27 | Day 1 | 5-case agentic spot-check | `muse-ember-1.0` | 5 | 8,165 | $0.0071 | $0.0646 | $9.9354 | `build/results/ember-agentic-spot/meta-muse-ember-1.0-low-agentic-2026-11-27T12-30-09-092Z.json` (`$0.0071476`, 5/5 agreement) |
| 2026-11-27 | Day 2 | Deterministic second pass + unit tests + 5-case tuning check | none (offline) | 0 | 0 | $0.0000 | $0.0646 | $9.9354 | `negation-gate.ts`, `case-split.ts`, `harness.ts`, `negation-gate.test.ts` |
| 2026-11-27 | Day 3 | Pre-freeze tuning (`v1.1`), 304 tests, sealed held-out measurement (`npm run measure`) | none (offline) | 0 | 0 | $0.0000 | $0.0646 | $9.9354 | `build/results/ember-measurement/report.json` (`93.0%` soft held-out, `2.8%` false rej) |
| 2026-11-27 | Day 4 | Dry-run Stage 1 intake (`case-001.png`) | `muse-ember-1.0` | 1 letter | 3,086 | $0.0005 | $0.0651 | $9.9349 | `build/results/ember-dryrun/intake/meta-muse-ember-1.0-low-intake-2026-11-27T13-30-38-040Z.json` (`$0.0004871`, 7/8 fields exact) |
| 2026-11-27 | Day 4 | Dry-run Stage 2 end-to-end (`case-001`) | `muse-ember-1.0` | 1 | 3,169 | $0.0011 | $0.0661 | $9.9339 | `build/results/ember-dryrun/meta-muse-ember-1.0-low-2026-11-27T13-30-40-453Z.json` (`$0.0010571`, `correct-pass`, 9/9 LITMUS + second pass) |
| 2026-11-27 | Day 4 | Bidirectional payer-side gate check (`--side payer`) | `muse-ember-1.0` | 5 | 3,504 | $0.0046 | $0.0708 | $9.9292 | `build/results/ember-payer/meta-muse-ember-1.0-low-payer-2026-11-27T13-30-44-904Z.json` (`$0.0046187`, 5/5 agreement: 3 `correct-decline`, 2 `correct-pass`) |
| 2026-11-27 | Day 5 | Prompt/token trace, demo video, final README, hygiene audit | none (offline) | 0 | 0 | $0.0000 | $0.0708 | $9.9292 | `docs/TRACE.md`, `build/results/ember-trace/ember-trace.json`, `assets/video/ember-negation-gate-demo.mp4` |

> **Thinking-token billing assumption (`build/src/cost.ts`):** `costUsd()` bills `outputTokens` once at `$0.50/M` and does **not** add a separate charge for `thinkingTokens` (based on `outputTokens >= thinkingTokens` across all 68 Ember records). If a billing path charged `thinkingTokens` separately at `$0.50/M`, the 50-case baseline cost would be `≈ $0.0734` (`$0.0490 + $0.0243`, ≈ `$0.073`) and cumulative Days 1–5 cost across all 68 records would be **`$0.1042`** (`$0.0708 + $0.0335`) — still ~1.0% of the `$10.00` cap. See [`docs/TRACE.md`](docs/TRACE.md) for full call-by-call accounting.
