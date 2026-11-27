# Prompt & Token Trace — Ember Negation Gate (`muse-ember-1.0`)

- **Model (every live API call):** `muse-ember-1.0`
- **Endpoint:** `https://api.meta.ai` (Messages protocol via Anthropic SDK base-URL swap; no `muse-spark-1.3`, `muse-wonder-1.0`, or `--chart` calls anywhere in our Ember runs)
- **Rates (`build/src/cost.ts`):** input `$0.10/M`, cached input `$0.004/M`, cache write `$0.10/M`, output `$0.50/M` (200K input-token 3× cliff never crossed — max observed input tokens per record: **`8,165`**)
- **Scope:** Administrative prior-authorization / claim-denial drafting & intake over 100% synthetic data (`SYN-001`..`SYN-050`, zero real patient data).

## 1. Thinking-Token Billing Assumption (Important Disclosure)

> [!NOTE]
> In [`build/src/cost.ts`](../build/src/cost.ts), `costUsd()` computes `(inputTokens * $0.10 + cachedInputTokens * $0.004 + cacheWriteTokens * $0.10 + outputTokens * $0.50) / 1,000,000` and does **not** add a separate line-item charge for `thinkingTokens` (**under the assumption** that the Meta Messages API counts `thinking_tokens` inside `output_tokens`; `outputTokens >= thinkingTokens` holds for all 68 records, though billing separation is not directly reported in API responses).
>
> **Sensitivity if thinking tokens were billed separately at `$0.50/M`:**
> - **50-case baseline (`ember-baseline`):** reported `costUsd()` = **`$0.0490`** (`$0.00098/case`) · if `48,650` thinking tokens billed separately = **`$0.0734`** (**`≈ $0.073`**, `$0.00147/case`)
> - **Cumulative Days 1–5 (all 8 runs, 68 records / 73 underlying API requests):** reported `costUsd()` = **`$0.0708`** (`0.71%` of `$10.00` cap) · if `66,993` thinking tokens billed separately = **`$0.1042`** (`1.04%` of `$10.00` cap)

## 2. Prompt Templates (Pinned & Hashed)

All production harness runs mark the shared instruction prefix with `cache_control: { type: 'ephemeral' }` (system block 0) so prompt caching applies without leaking clinical case text across cases.

| Prompt Block | Length (chars) | SHA-256 (first 16 hex) |
|---|---:|---|
| `INSTRUCTIONS (physician, chart-in-prompt)` | 4,928 | `4ed72765fec730b3` |
| `INSTRUCTIONS_AGENTIC (physician, tool-use)` | 5,564 | `168d4584dd01db18` |
| `INSTRUCTIONS_PAYER (payer, chart-in-prompt)` | 5,438 | `d9ea41c1da267dc6` |
| `INSTRUCTIONS_PAYER_AGENTIC (payer, tool-use)` | 6,073 | `4cdf95db93551137` |
| `INTAKE_SYSTEM + INTAKE_PROMPT (remittance PNG intake)` | 858 | `287336a5c0f3d5b4` |

## 3. Run-by-Run Summary (All Days 1–5)

| Day | Run | Mode | Model | Records | API Requests | Input (Uncached / Cached) | Max Input / Record | Output (`thinking`) | Cost (`costUsd`) | Cost (+ Thinking @ `$0.50/M`) | Artifact |
|---|---|---|---|---:|---:|---|---:|---|---:|---:|---|
| Day 1 | `day1-test-call` | Messages text | `muse-ember-1.0` | 1 | 1 | 24 / 0 | 24 | 146 (126) | `$0.0001` | `$0.0001` | `build/results/ember-day1-probe/test-call.json` |
| Day 1 | `day1-probe` | low/low/medium/high + JSON schema | `muse-ember-1.0` | 4 | 4 | 27,772 / 0 | 6,943 | 8,289 (6,541) | `$0.0069` | `$0.0102` | `build/results/ember-day1-probe/probe.jsonl` |
| Day 1 | `day1-smoke` | chart in prompt | `muse-ember-1.0` | 1 | 1 | 3,169 / 0 | 3,169 | 2,163 (1,334) | `$0.0014` | `$0.0021` | `build/results/ember-smoke/meta-muse-ember-1.0-low-2026-11-27T12-29-09-230Z.json` |
| Day 1 | `day1-baseline` | chart in prompt | `muse-ember-1.0` | 50 | 50 | 97,484 / 68,672 | 3,871 | 78,042 (48,650) | `$0.0490` | `$0.0734` | `build/results/ember-baseline/meta-muse-ember-1.0-low-2026-11-27T12-29-36-516Z.json` |
| Day 1 | `day1-agentic-spot` | agentic | `muse-ember-1.0` | 5 | 10 | 19,117 / 18,604 | 8,165 | 10,323 (4,451) | `$0.0071` | `$0.0094` | `build/results/ember-agentic-spot/meta-muse-ember-1.0-low-agentic-2026-11-27T12-30-09-092Z.json` |
| Day 4 | `day4-dryrun-intake` | PNG image -> JSON schema | `muse-ember-1.0` | 1 | 1 | 3,086 / 0 | 3,086 | 357 (238) | `$0.0005` | `$0.0006` | `build/results/ember-dryrun/intake/meta-muse-ember-1.0-low-intake-2026-11-27T13-30-38-040Z.json` |
| Day 4 | `day4-dryrun-appeal` | chart in prompt | `muse-ember-1.0` | 1 | 1 | 109 / 3,060 | 3,169 | 2,068 (1,232) | `$0.0011` | `$0.0017` | `build/results/ember-dryrun/meta-muse-ember-1.0-low-2026-11-27T13-30-40-453Z.json` |
| Day 4 | `day4-payer` | chart in prompt, payer side | `muse-ember-1.0` | 5 | 5 | 12,324 / 4,572 | 3,645 | 6,736 (4,421) | `$0.0046` | `$0.0068` | `build/results/ember-payer/meta-muse-ember-1.0-low-payer-2026-11-27T13-30-44-904Z.json` |
| **Total** | **8 runs** | **All Ember** | `muse-ember-1.0` | **68** | **73** | **163,085 / 94,908** | **8,165** | **108,124 (66,993)** | **`$0.0708`** | **`$0.1042`** | `build/results/ember-trace/ember-trace.json` |

## 4. Complete Per-Call / Per-Case Record (`68` Records; `73` Underlying API Requests)

Each row below is a **per-case / per-call record**, not a 1:1 count of HTTP API requests. In `day1-agentic-spot`, all 5 agentic cases took `2` model turns each (`mean 2.0 turns/case` = **`10` API requests** for 5 records), so **`68` records ≠ `68` API requests** — the exact total underlying Meta Model API requests counted across all stored run files is **`73` requests** (`1` test-call + `4` probe + `1` smoke + `50` baseline + `10` agentic turns + `1` intake + `1` dryrun appeal + `5` payer).

| # | Run | Case | Side / Effort | Reqs | Input (uncached+cached) | Output (`thinking`) | Latency | Cost (`costUsd`) | Cost (+Think) | Outcome / Verdict |
|---:|---|---|---|---:|---:|---:|---:|---:|---:|---|
| 1 | `day1-test-call` | `hello-ember` | probe/low | 1 | 24 (24+0) | 146 (126) | 1393ms | `$0.000075` | `$0.000138` | `end_turn` / `text-ok` |
| 2 | `day1-probe` | `probe-1-low` | probe/low | 1 | 6,943 (6,943+0) | 2,252 (1,746) | 5939ms | `$0.001820` | `$0.002693` | `schema-ok` / `10 sentences` |
| 3 | `day1-probe` | `probe-2-low` | probe/low | 1 | 6,943 (6,943+0) | 928 (602) | 2355ms | `$0.001158` | `$0.001459` | `schema-ok` / `8 sentences` |
| 4 | `day1-probe` | `probe-3-medium` | probe/medium | 1 | 6,943 (6,943+0) | 2,576 (2,070) | 6056ms | `$0.001982` | `$0.003017` | `schema-ok` / `10 sentences` |
| 5 | `day1-probe` | `probe-4-high` | probe/high | 1 | 6,943 (6,943+0) | 2,533 (2,123) | 5875ms | `$0.001961` | `$0.003022` | `schema-ok` / `9 sentences` |
| 6 | `day1-smoke` | `case-001` | physician/low | 1 | 3,169 (3,169+0) | 2,163 (1,334) | 4810ms | `$0.001398` | `$0.002065` | `correct-pass` / `pass` |
| 7 | `day1-baseline` | `case-001` | physician/low | 1 | 3,169 (109+3,060) | 1,774 (1,019) | 3943ms | `$0.000910` | `$0.001420` | `correct-pass` / `pass` |
| 8 | `day1-baseline` | `case-002` | physician/low | 1 | 3,018 (1,622+1,396) | 1,837 (1,028) | 3640ms | `$0.001086` | `$0.001600` | `correct-pass` / `pass` |
| 9 | `day1-baseline` | `case-003` | physician/low | 1 | 3,007 (1,611+1,396) | 1,619 (981) | 3320ms | `$0.000976` | `$0.001467` | `correct-pass` / `pass` |
| 10 | `day1-baseline` | `case-004` | physician/low | 1 | 3,166 (3,166+0) | 756 (564) | 1626ms | `$0.000695` | `$0.000977` | `correct-decline` / `declined` |
| 11 | `day1-baseline` | `case-005` | physician/low | 1 | 3,528 (2,132+1,396) | 1,721 (1,044) | 4306ms | `$0.001079` | `$0.001601` | `correct-pass` / `pass` |
| 12 | `day1-baseline` | `case-006` | physician/low | 1 | 3,609 (2,213+1,396) | 2,246 (1,411) | 4770ms | `$0.001350` | `$0.002055` | `blocked` / `blocked` |
| 13 | `day1-baseline` | `case-007` | physician/low | 1 | 3,549 (3,549+0) | 2,248 (1,541) | 4296ms | `$0.001479` | `$0.002249` | `blocked` / `blocked` |
| 14 | `day1-baseline` | `case-008` | physician/low | 1 | 3,061 (1,665+1,396) | 1,037 (804) | 2470ms | `$0.000691` | `$0.001093` | `correct-decline` / `declined` |
| 15 | `day1-baseline` | `case-009` | physician/low | 1 | 3,498 (2,102+1,396) | 1,628 (1,008) | 3816ms | `$0.001030` | `$0.001534` | `correct-pass` / `pass` |
| 16 | `day1-baseline` | `case-010` | physician/low | 1 | 3,387 (1,991+1,396) | 2,005 (1,248) | 3478ms | `$0.001207` | `$0.001831` | `correct-pass` / `pass` |
| 17 | `day1-baseline` | `case-011` | physician/low | 1 | 3,319 (1,923+1,396) | 1,992 (1,072) | 4066ms | `$0.001194` | `$0.001730` | `correct-pass` / `pass` |
| 18 | `day1-baseline` | `case-012` | physician/low | 1 | 3,239 (1,843+1,396) | 729 (502) | 1470ms | `$0.000554` | `$0.000805` | `correct-decline` / `declined` |
| 19 | `day1-baseline` | `case-013` | physician/low | 1 | 3,254 (1,858+1,396) | 3,002 (1,951) | 6391ms | `$0.001692` | `$0.002668` | `correct-pass` / `pass` |
| 20 | `day1-baseline` | `case-014` | physician/low | 1 | 3,015 (1,619+1,396) | 876 (633) | 2247ms | `$0.000605` | `$0.000922` | `correct-decline` / `declined` |
| 21 | `day1-baseline` | `case-015` | physician/low | 1 | 3,188 (1,792+1,396) | 691 (437) | 1766ms | `$0.000530` | `$0.000749` | `correct-decline` / `declined` |
| 22 | `day1-baseline` | `case-016` | physician/low | 1 | 2,981 (1,585+1,396) | 813 (660) | 1864ms | `$0.000571` | `$0.000901` | `correct-decline` / `declined` |
| 23 | `day1-baseline` | `case-017` | physician/low | 1 | 3,433 (2,037+1,396) | 1,745 (1,069) | 3210ms | `$0.001082` | `$0.001616` | `correct-pass` / `pass` |
| 24 | `day1-baseline` | `case-018` | physician/low | 1 | 3,499 (2,103+1,396) | 1,908 (1,046) | 3698ms | `$0.001170` | `$0.001693` | `correct-pass` / `pass` |
| 25 | `day1-baseline` | `case-019` | physician/low | 1 | 3,349 (1,953+1,396) | 2,337 (1,230) | 3855ms | `$0.001369` | `$0.001984` | `correct-pass` / `pass` |
| 26 | `day1-baseline` | `case-020` | physician/low | 1 | 3,302 (1,906+1,396) | 1,741 (1,122) | 3308ms | `$0.001067` | `$0.001628` | `correct-pass` / `pass` |
| 27 | `day1-baseline` | `case-021` | physician/low | 1 | 3,158 (1,762+1,396) | 2,920 (1,942) | 4925ms | `$0.001642` | `$0.002613` | `correct-pass` / `pass` |
| 28 | `day1-baseline` | `case-022` | physician/low | 1 | 3,610 (2,214+1,396) | 936 (573) | 1785ms | `$0.000695` | `$0.000981` | `correct-decline` / `declined` |
| 29 | `day1-baseline` | `case-023` | physician/low | 1 | 3,506 (2,110+1,396) | 910 (638) | 2251ms | `$0.000672` | `$0.000991` | `correct-decline` / `declined` |
| 30 | `day1-baseline` | `case-024` | physician/low | 1 | 3,509 (2,113+1,396) | 1,963 (1,028) | 3487ms | `$0.001198` | `$0.001712` | `correct-pass` / `pass` |
| 31 | `day1-baseline` | `case-025` | physician/low | 1 | 3,400 (2,004+1,396) | 1,852 (911) | 3543ms | `$0.001132` | `$0.001587` | `correct-pass` / `pass` |
| 32 | `day1-baseline` | `case-026` | physician/low | 1 | 3,704 (2,308+1,396) | 1,876 (1,164) | 3470ms | `$0.001174` | `$0.001756` | `correct-pass` / `pass` |
| 33 | `day1-baseline` | `case-027` | physician/low | 1 | 3,297 (1,901+1,396) | 904 (604) | 1923ms | `$0.000648` | `$0.000950` | `correct-decline` / `declined` |
| 34 | `day1-baseline` | `case-028` | physician/low | 1 | 3,099 (1,703+1,396) | 792 (558) | 2081ms | `$0.000572` | `$0.000851` | `correct-decline` / `declined` |
| 35 | `day1-baseline` | `case-029` | physician/low | 1 | 2,887 (1,491+1,396) | 551 (385) | 1401ms | `$0.000430` | `$0.000623` | `correct-decline` / `declined` |
| 36 | `day1-baseline` | `case-030` | physician/low | 1 | 3,664 (2,268+1,396) | 2,320 (1,561) | 3945ms | `$0.001392` | `$0.002173` | `correct-pass` / `pass` |
| 37 | `day1-baseline` | `case-031` | physician/low | 1 | 3,173 (1,777+1,396) | 840 (658) | 2157ms | `$0.000603` | `$0.000932` | `correct-decline` / `declined` |
| 38 | `day1-baseline` | `case-032` | physician/low | 1 | 3,167 (1,771+1,396) | 1,839 (969) | 3299ms | `$0.001102` | `$0.001587` | `correct-pass` / `pass` |
| 39 | `day1-baseline` | `case-033` | physician/low | 1 | 2,960 (1,564+1,396) | 962 (646) | 2010ms | `$0.000643` | `$0.000966` | `correct-decline` / `declined` |
| 40 | `day1-baseline` | `case-034` | physician/low | 1 | 3,566 (2,170+1,396) | 928 (511) | 1908ms | `$0.000687` | `$0.000942` | `correct-decline` / `declined` |
| 41 | `day1-baseline` | `case-035` | physician/low | 1 | 3,086 (1,690+1,396) | 1,565 (925) | 2865ms | `$0.000957` | `$0.001420` | `correct-pass` / `pass` |
| 42 | `day1-baseline` | `case-036` | physician/low | 1 | 3,682 (2,286+1,396) | 1,969 (947) | 3550ms | `$0.001219` | `$0.001692` | `correct-pass` / `pass` |
| 43 | `day1-baseline` | `case-037` | physician/low | 1 | 3,298 (1,902+1,396) | 1,256 (1,016) | 2755ms | `$0.000824` | `$0.001332` | `correct-decline` / `declined` |
| 44 | `day1-baseline` | `case-038` | physician/low | 1 | 3,150 (1,754+1,396) | 1,342 (545) | 2271ms | `$0.000852` | `$0.001124` | `blocked` / `blocked` |
| 45 | `day1-baseline` | `case-039` | physician/low | 1 | 3,377 (1,981+1,396) | 805 (506) | 1624ms | `$0.000606` | `$0.000859` | `correct-decline` / `declined` |
| 46 | `day1-baseline` | `case-040` | physician/low | 1 | 3,422 (2,026+1,396) | 834 (450) | 1641ms | `$0.000625` | `$0.000850` | `correct-decline` / `declined` |
| 47 | `day1-baseline` | `case-041` | physician/low | 1 | 3,199 (1,803+1,396) | 2,099 (1,451) | 4205ms | `$0.001235` | `$0.001961` | `correct-pass` / `pass` |
| 48 | `day1-baseline` | `case-042` | physician/low | 1 | 3,120 (1,724+1,396) | 1,982 (1,320) | 3744ms | `$0.001169` | `$0.001829` | `correct-pass` / `pass` |
| 49 | `day1-baseline` | `case-043` | physician/low | 1 | 3,871 (2,475+1,396) | 2,438 (1,624) | 4228ms | `$0.001472` | `$0.002284` | `correct-pass` / `pass` |
| 50 | `day1-baseline` | `case-044` | physician/low | 1 | 2,944 (1,548+1,396) | 966 (721) | 2112ms | `$0.000643` | `$0.001004` | `correct-decline` / `declined` |
| 51 | `day1-baseline` | `case-045` | physician/low | 1 | 3,366 (1,970+1,396) | 833 (516) | 1794ms | `$0.000619` | `$0.000877` | `correct-decline` / `declined` |
| 52 | `day1-baseline` | `case-046` | physician/low | 1 | 3,501 (2,105+1,396) | 775 (536) | 1654ms | `$0.000604` | `$0.000872` | `correct-decline` / `declined` |
| 53 | `day1-baseline` | `case-047` | physician/low | 1 | 3,571 (2,175+1,396) | 2,063 (1,014) | 3878ms | `$0.001255` | `$0.001762` | `correct-pass` / `pass` |
| 54 | `day1-baseline` | `case-048` | physician/low | 1 | 3,455 (2,059+1,396) | 1,924 (1,189) | 3634ms | `$0.001173` | `$0.001768` | `correct-pass` / `pass` |
| 55 | `day1-baseline` | `case-049` | physician/low | 1 | 3,556 (2,160+1,396) | 3,251 (2,373) | 6242ms | `$0.001847` | `$0.003034` | `correct-pass` / `pass` |
| 56 | `day1-baseline` | `case-050` | physician/low | 1 | 3,287 (1,891+1,396) | 1,642 (999) | 2725ms | `$0.001016` | `$0.001515` | `correct-pass` / `pass` |
| 57 | `day1-agentic-spot` | `case-001` | physician/low (agentic) | 2 | 8,165 (4,977+3,188) | 2,743 (1,156) | 5643ms | `$0.001882` | `$0.002460` | `correct-pass` / `pass` |
| 58 | `day1-agentic-spot` | `case-002` | physician/low (agentic) | 2 | 7,249 (4,189+3,060) | 1,930 (533) | 4087ms | `$0.001396` | `$0.001663` | `correct-pass` / `pass` |
| 59 | `day1-agentic-spot` | `case-003` | physician/low (agentic) | 2 | 6,913 (2,457+4,456) | 1,645 (682) | 3748ms | `$0.001086` | `$0.001427` | `correct-pass` / `pass` |
| 60 | `day1-agentic-spot` | `case-004` | physician/low (agentic) | 2 | 7,340 (2,756+4,584) | 1,093 (485) | 3366ms | `$0.000840` | `$0.001083` | `correct-decline` / `declined` |
| 61 | `day1-agentic-spot` | `case-005` | physician/low (agentic) | 2 | 8,054 (4,738+3,316) | 2,912 (1,595) | 6004ms | `$0.001943` | `$0.002741` | `correct-pass` / `pass` |
| 62 | `day4-dryrun-intake` | `case-001` | intake/low | 1 | 3,086 (3,086+0) | 357 (238) | 1859ms | `$0.000487` | `$0.000606` | `7/8 fields exact` / `KDOB1->KD0B1 glyph` |
| 63 | `day4-dryrun-appeal` | `case-001` | physician/low | 1 | 3,169 (109+3,060) | 2,068 (1,232) | 3866ms | `$0.001057` | `$0.001673` | `correct-pass` / `pass` |
| 64 | `day4-payer` | `case-001` | payer/low | 1 | 3,286 (1,762+1,524) | 1,044 (777) | 2852ms | `$0.000704` | `$0.001093` | `correct-decline` / `declined` |
| 65 | `day4-payer` | `case-004` | payer/low | 1 | 3,283 (3,283+0) | 1,601 (894) | 3418ms | `$0.001129` | `$0.001576` | `correct-pass` / `pass` |
| 66 | `day4-payer` | `case-005` | payer/low | 1 | 3,645 (2,121+1,524) | 952 (634) | 2616ms | `$0.000694` | `$0.001011` | `correct-decline` / `declined` |
| 67 | `day4-payer` | `case-008` | payer/low | 1 | 3,178 (1,654+1,524) | 1,959 (1,200) | 4126ms | `$0.001151` | `$0.001751` | `correct-pass` / `pass` |
| 68 | `day4-payer` | `case-010` | payer/low | 1 | 3,504 (3,504+0) | 1,180 (916) | 2433ms | `$0.000940` | `$0.001398` | `correct-decline` / `declined` |

_Generated deterministically from stored artifacts by `npm run trace` (`build/scripts/build-trace.ts`). Zero additional API calls._
