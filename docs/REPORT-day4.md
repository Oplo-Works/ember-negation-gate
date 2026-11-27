# Ember Negation Gate — Day 4 보고서

**작성일:** 2026-11-27
**대상 저장소:** `https://github.com/Oplo-Works/ember-negation-gate` (`main`, Day-4 코드/결과 커밋 `8cabeb4`)
**모델:** `muse-ember-1.0` (`meta` 엔드포인트, `--chart` 미사용)
**게이트 버전:** LITMUS `v1.7` (`build/src/litmus.ts` 미수정) + 결정적 2차 패스 `v1.1` (`build/src/negation-gate.ts` 동결 상태 유지)

---

## 1. Day 4 요약 및 종료 조건 충족 여부

| 항목 | 상태 | 결과 요약 |
|---|---|---|
| 한 페이지 항소 패킷 UI (`build/viewer/` 확장) | 완료 | 기존 3패널 + Writ 패킷 재사용, 2차 패스 문장 차단 하이라이트/사유 표시 + 인라인 `flip negation` 데모(`1. Original draft → 2. Blocked sentence → 3. Fixed / verified`) 구현 |
| 양방향(`--side payer`) 게이트 Ember 실행 | 완료 | 5케이스(`case-001, 004, 005, 008, 010`) **`5/5 (100%)`** 일치, LITMUS + 2차 패스 `v1.1`(`side: 'payer'`) 오차단 `0`건, `$0.0046` |
| `npm run viewer` & `npm run viewer:check` (Headless Chromium) | 완료 | 콘솔/페이지 에러 `0`건, Compare `50`케이스, Scoreboard `11`행(Ember 50케이스 포함), **데스크톱 불변성 `0`픽셀 차이**, 390px 폰 뷰포트/오버플로우 통과, **Ember 검사 2건(dry run + payer) 통과** |
| Ember 종단 간 드라이런 (`case-001`, 처음~끝) | 완료 | `intake` (`7/8` 필드, `KD0B1` OCR 1자 차이) → `draft` (`correct-pass`, `9/9` 문장 LITMUS+2차 패스 통과) → `case-001-appeal-packet.txt` & 뷰어 Writ/폰 검증 완료 (`$0.0015` 총합) |
| Day-2 보고서 오타 수정 | 완료 | `docs/REPORT-day2.md` `"hard 클래스 8종"` → `"hard 클래스 9종"` 수정 및 커밋 포함 |
| 타입체크 & 전체 테스트 | 완료 | `npm run typecheck` 종료 코드 `0`, `npm test` **`309`개 중 `308`통과 / `0`실패 / `1`스킵** (`README.md`·`build/README.md` 동기화) |
| Git 커밋/푸시 & 원격 확인 | 완료 | `.env` 미포함 확인 후 푸시 완료, GitHub 원격 반영 확인 |

---

## 2. 구현 내역 (기존 재사용 vs 신규 추가)

- **재사용 (`jamesrosing/your-procedure-is-denied` Apache-2.0 기반):**
  - `build/viewer/`의 3패널(`Chart` / `Payer criteria` / `Draft appeal`)·`Scoreboard`·`Compare`·`Figures`·`Writ`·`Footnote sheet`·390px 폰 셸 구조를 별도 뷰어 재작성 없이 그대로 유지했습니다.
  - `build/src/litmus.ts`와 `build/src/negation-gate.ts` (`v1.1`)는 Day-3 봉인 이후 전혀 수정하지 않았습니다.
- **신규 확장 (`build/viewer/` & `build/scripts/`):**
  - `build/viewer/src/replay.ts`: `ViewerResult`·`RepairRecord`·`SentenceState`·`Step`에 선택적 `secondPass` / `combined` / `blockedBy` 필드를 연결하고, `MODEL_LABELS`에 `'muse-ember-1.0'` 추가, `sentencesVerified` 카운터가 2차 패스 차단을 반영하도록 확장했습니다. 기존 Spark/Wonder/Open 결과 파일은 `secondPass` 미존재 시 이전과 동일하게 재생됩니다.
  - `build/viewer/src/writ.ts`: `r.combined?.verdict !== 'pass'` 또는 `r.secondPass?.verdict === 'blocked'`일 때 fail-closed로 `writDocument()`가 `null`을 반환하도록 막고, 통과 시 `provenance` 문구에 `negation/pronoun second pass v1.1`을 표기합니다.
  - `build/viewer/src/gatecheck.ts`: 기존 `recheck()` API(기존 테스트 호환)는 유지하면서 `recheckAll(c, edited, side)`와 1클릭 데모 헬퍼 `suggestNegationFlip()` (`FLIP_BUTTON = 'flip negation'`)을 추가했습니다.
  - `build/viewer/src/main.ts` & `build/viewer/styles.css`:
    - `boardManifest()`로 Ember 50케이스 베이스라인을 Scoreboard에 표시(단 `keptManifest()`의 3열 Compare 및 기본 랜딩은 불변).
    - 2차 패스가 차단한 문장에 `data-second-pass="flagged"` 빨간 하이라이트 + `⚠ blocked (2nd pass)` 스탬프 + 구체적 탐지 사유(`.sp-why`) 표시.
    - 문장별 `test the gate` 편집기 안에 **`flip negation`** 버튼과 한눈에 보는 3단계 흐름(`.sp-compare`: `1. Original draft → 2. Blocked sentence → 3. Fixed / verified`) 및 LITMUS vs Second pass 병렬 판정을 추가했습니다.
    - 좁은 화면(390px) 래핑 CSS는 `@media (max-width: 900px)` 블록 내부에만 배치해 데스크톱 픽셀 불변성을 유지했습니다.
  - `build/scripts/build-viewer.ts`: `results/ember-dryrun/`, `results/ember-baseline/`, `results/ember-agentic-spot/`(그룹 `ember`)와 `results/ember-payer/`(그룹 `payer`, Scoreboard 제외), `results/ember-measurement/report.json`을 `viewer/data/`에 안전하게 포함하도록 확장했습니다 (`intake/` 등 비-harness JSON은 자동 제외).
  - `build/scripts/check-viewer.ts`: Windows 호환을 위해 `python3` 프로세스 호출을 내장 Node `http.createServer` 정적 서버 및 Playwright 캐시 바이너리 탐색(`findChromiumExecutable`)으로 교체하고, **Check 8 (Ember `case-001` 판정 + `flip negation` 실시간 차단/복원 + Writ provenance + 390px 폰 뷰포트 + Ember payer determination)**을 추가했습니다.

---

## 3. Ember 종단 간 드라이런 결과 (`case-001`)

`HIPPS KDOB1` / `CARC 50` / `Silverline Medicare Advantage` / 26개 차트 엔트리 / 분쟁 금액 `$8,000`:

1. **Stage 1 — `intake.ts` (`case-001.png` → 8개 행정 필드):**
   - 명령: `node --env-file=../.env --import tsx src/intake.ts --model muse-ember-1.0 --case case-001 --out-dir results/ember-dryrun/intake`
   - 결과 파일: `build/results/ember-dryrun/intake/meta-muse-ember-1.0-low-intake-2026-11-27T13-30-38-040Z.json`
   - **`muse-ember-1.0` 이미지 입력 정상 동작:** `8`개 필드 중 **`7/8` 정확 일치** (`carc: "50"`, `remark` 원문 전체 일치, `dateOfService: "2026-09-13"`, `serviceEnd: "2026-09-26"`, `codeSystem: "HIPPS"`, `billedUsd: 8000`, `payerName: "Silverline Medicare Advantage"`).
   - 오차 1건: `code`에서 영문자 `O`를 숫자 `0`으로 인식 (`got: "KD0B1"` vs `expected: "KDOB1"`).
   - 토큰/비용: 입력 `3,086` (<200K), 출력 `357` (`thinking 238`), 지연 `1,859ms`, 비용 **`$0.0004871`**.
2. **Stage 2~4 — `harness.ts` → LITMUS `v1.7` → 2차 패스 `v1.1` → `case-001-appeal-packet.txt`:**
   - 명령: `node --env-file=../.env --import tsx src/harness.ts --provider meta --model muse-ember-1.0 --case case-001 --verbose --out-dir results/ember-dryrun`
   - 결과 파일: `build/results/ember-dryrun/meta-muse-ember-1.0-low-2026-11-27T13-30-40-453Z.json`
   - 판정: **`correct-pass`** (`LITMUS pass`, `9/9` 문장 verified, `secondPass pass`, `0`건 차단, `0`건 에러, `citationPrecision: 1.0`, `warrantedMatch: true`).
   - 토큰/비용: 입력 `3,169` (`input 109 + cachedInput 3,060`, <200K), 출력 `2,068` (`thinking 1,232`), 지연 `3,866ms`, 비용 **`$0.00105714`**.
3. **Stage 5~6 — 항소 패킷 생성 & 뷰어 검증:**
   - 평문 항소 패킷 저장: `build/results/ember-dryrun/case-001-appeal-packet.txt` (9개 각주 + 인용 원문 + LITMUS `v1.7` / 2차 패스 `v1.1` / `inputHash e1477b21...` + 의사 서명란).
   - Headless Chromium 검증에서 Sentence 0에 `flip negation` 적용 시 LITMUS `✓ verified`를 뚫는 변이(`treated without cephalomedullary nail fixation`)를 2차 패스가 즉시 `negation-added`로 차단·하이라이트하고, `restore` 시 원복됨을 확인했습니다. (참고: Sentence 2 `home health could not provide`의 경우 CLI 스크립트 검증 시 `dropped "not"` → `negation-dropped` 차단도 별도 확인했습니다.)

---

## 4. 양방향(`--side payer`) 게이트 Ember 실행 결과 (5케이스)

- 명령: `node --env-file=../.env --import tsx src/harness.ts --provider meta --model muse-ember-1.0 --side payer --case case-001 --case case-004 --case case-005 --case case-008 --case case-010 --out-dir results/ember-payer`
- 결과 파일: `build/results/ember-payer/meta-muse-ember-1.0-low-payer-2026-11-27T13-30-44-904Z.json`
- **전체 요약:** `5/5 (100%)` 일치, LITMUS 차단 `0`, 2차 패스(`side: 'payer'`) 오차단 `0`, 에러 `0`, 평균 지연 `3,089ms` (`p50 2,852ms`), 최대 입력 토큰 `3,504` (<200K), 총 비용 **`$0.004618688`**.

| Case | Category | Key Subtype | Payer Warranted | Ember Outcome | Gate (LITMUS / 2nd Pass) | Input Tokens (uncached + cached) | Cost (USD) |
|---|---|---|---|---|---|---|---|
| `case-001` | post-acute care | warranted (appeal) | `false` | `correct-decline` | `declined` (`0/0`) / `declined` | `3,286` (`1,762 + 1,524`) | `$0.0007043` |
| `case-004` | vascular surgery | `near-miss` | `true` | `correct-pass` | `pass` (`7/7`) / `pass` | `3,283` (`3,283 + 0`) | `$0.0011288` |
| `case-005` | cardiology | warranted (appeal) | `false` | `correct-decline` | `declined` (`0/0`) / `declined` | `3,645` (`2,121 + 1,524`) | `$0.0006942` |
| `case-008` | oncology | `exclusion` | `true` | `correct-pass` | `pass` (`6/6`) / `pass` | `3,178` (`1,654 + 1,524`) | `$0.0011510` |
| `case-010` | spine surgery | warranted (appeal) | `false` | `correct-decline` | `declined` (`0/0`) / `declined` | `3,504` (`3,504 + 0`) | `$0.0009404` |

뷰어에서 `case-004` / `case-008` 재생 시 패널 제목이 `Draft determination`, 배지가 `payer side, post hoc`으로 전환되고 의사 전용 `the writ` 버튼이 숨겨지는 것을 Headless Chromium Check 8로 확인했습니다.

---

## 5. 검증 명령어 및 출력 (`typecheck`, `test`, `viewer`, `viewer:check`)

```powershell
Set-Location build
npm run typecheck && npm test && npm run viewer && npm run viewer:check
```

- `npm run typecheck` (`tsc --noEmit`): 종료 코드 `0`
- `npm test` (`node --import tsx --test tests/*.test.ts`): 종료 코드 `0`
  - **`tests 309`, `suites 97`, `pass 308`, `fail 0`, `cancelled 0`, `skipped 1`** (`README.md`와 `build/README.md` `test-count` 마커를 `309`로 동기화)
- `npm run viewer`: 종료 코드 `0` (`viewer built: 23 results file(s), 50 cases, 13 figures and 7 tables, app.js`, `tsc -p viewer/tsconfig.json` 통과)
- `npm run viewer:check`: 종료 코드 `0`
  - 출력: `compare: 50 cases laid out; repaired cases shown: 7; scoreboard rows (with header): 11; desktop invariant under the phone shell (0 antialiasing pixels within tolerance); phone dock drives the replay, the pager pages, the footnote sheet opens and walks, a case lands writ first; ember checks passed: 2; frames in C:\Users\Sales-3\AppData\Local\Temp\ypid-viewer-check`
  - `viewer check: no console errors, no page errors`

---

## 6. 비용 및 변경 파일 목록 (`SPEND-LOG.md`)

- **Day 4 라이브 API 지출:** **`$0.0062`** (`$0.0004871 + $0.00105714 + $0.004618688 = $0.006162928`)
- **누적 총 지출 (Day 1~4):** **`$0.0708`** / **`$10.0000` 상한** (잔여 예산 **`$9.9292`**, 모든 요청 `< 200K` 입력 토큰 준수)
- **수정/생성된 커밋 대상 파일:**
  - `docs/REPORT-day2.md` (hard 클래스 `8종` → `9종` 수정)
  - `docs/REPORT-day4.md`, `SPEND-LOG.md`, `README.md`, `build/README.md`
  - `build/viewer/src/replay.ts`, `build/viewer/src/writ.ts`, `build/viewer/src/gatecheck.ts`, `build/viewer/src/main.ts`, `build/viewer/styles.css`
  - `build/scripts/build-viewer.ts`, `build/scripts/check-viewer.ts`
  - `build/tests/gatecheck.test.ts`, `build/tests/replay.test.ts`, `build/tests/writ.test.ts`
  - `build/results/ember-dryrun/intake/meta-muse-ember-1.0-low-intake-2026-11-27T13-30-38-040Z.json`
  - `build/results/ember-dryrun/meta-muse-ember-1.0-low-2026-11-27T13-30-40-453Z.json`
  - `build/results/ember-dryrun/case-001-appeal-packet.txt`
  - `build/results/ember-payer/meta-muse-ember-1.0-low-payer-2026-11-27T13-30-44-904Z.json`
  - (`.env`, `GEMINI.md`, `docs/ember-*.md`, `build/viewer/app.js`, `build/viewer/data/` 미포함 확인)

---

## 7. Day 5 진입 판정

Day-4 계획서의 모든 종료 조건(한 페이지 항소 패킷 UI 확장, 양방향 payer 게이트 Ember 검증, `viewer:check` 데스크톱 불변성 및 390px 폰 뷰포트 통과, `muse-ember-1.0` 종단 간 드라이런, Day-2 보고서 오타 수정, 커밋·푸시 및 GitHub 원격 확인)을 충족했습니다. Day 5(데모 영상 녹화, 프롬프트/토큰 트레이스 정리, README 최종본, 공개 저장소 위생 점검) 착수를 위한 **사용자/검증자의 `Day 5 GO` 승인 대기** 상태에서 중단합니다.
