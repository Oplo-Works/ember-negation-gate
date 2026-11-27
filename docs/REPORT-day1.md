# Ember Negation Gate — Day 1 Report

**Date:** 2026-11-27  
**Repo:** `https://github.com/Oplo-Works/ember-negation-gate` (public fork of `jamesrosing/your-procedure-is-denied`, Apache-2.0)  
**Model:** `muse-ember-1.0` only (`https://api.meta.ai`)

---

## 1. Day 1 목표 및 종료 조건 달성 여부

**달성 (PASS).**  
- G1 (`test-call`, `probe`, `case-001` 스모크), G2 (50케이스 합의율 ≥ 35/50 → **47/50, 94%**), G3 (50케이스 총 비용 ≤ $0.50 → **$0.0490**) 모두 통과했습니다.
- 5케이스 에이전틱 스폿 체크도 5/5 (100%) 통과하여 도구 호출(`read_entry`) 정상 동작을 확인했습니다.
- 총 지출 `$0.0646` (예산 `$10.00` 중 `$9.9354` 잔여), 모든 요청이 200K input 토큰 상한 미만(최대 `8,165` 토큰)입니다.
- 폴백 B(`spark-gate`) 전환은 필요하지 않습니다.

---

## 2. 실행한 명령어 및 결과

### 2.1 GitHub 포크 + 로컬 저장소 초기화 + 오프라인 테스트
1. `gh repo fork jamesrosing/your-procedure-is-denied --fork-name ember-negation-gate --clone=false`
   - 결과: `https://github.com/Oplo-Works/ember-negation-gate` 생성 (`isFork: true`, `isPrivate: false`, `visibility: PUBLIC`).
2. `git init -b main`, `origin`/`upstream` 등록, `git fetch origin main`, `git checkout -B main --track origin/main`
   - `LICENSE`, `CITATION.cff`, `README.md`, `docs/` 기존 문서 보존 확인.
   - `git check-ignore -v .env` → `.gitignore:18:.env` 확인.
3. `cd build && npm install`
   - 초기 `npm test`에서 Windows 경로/쉘 호환성 문제로 3건 실패:
     - `tests/harness-cli.test.ts:19` (`'/tmp/elsewhere'` vs `'C:\\tmp\\elsewhere'`)
     - `tests/harness.test.ts:323-324` (`'/repo/build/results/...'` vs `'\\repo\\build\\results\\...'`)
     - `scripts/test-count.ts:24` (Windows `shell: true`에서 공백 포함 `process.execPath` 미인용으로 `'C:\Program' is not recognized...` 오류)
   - 3건 크로스플랫폼 수정 후 최종 검증:
     - `npm run typecheck` (`tsc --noEmit`): 종료 코드 `0`
     - `npm test` (`node --import tsx --test tests/*.test.ts`): 종료 코드 `0`, **`tests 282`, `suites 87`, `pass 281`, `fail 0`, `skipped 1`**

### 2.2 G1 프로토콜 검증 (`test-call`, `probe`, `case-001` 스모크)
1. `npm run test-call` (결과: `build/results/ember-day1-probe/test-call.json`)
   - 종료 코드 `0`, `model: "muse-ember-1.0"`, `stopReason: "end_turn"`, `latencyMs: 1393`
   - 토큰: `input: 24`, `output: 146`, `thinking: 126`
   - 응답: `"I am Muse Ember, and I received your message."`
2. `npm run probe` (결과: `build/results/ember-day1-probe/probe.jsonl`)
   - 종료 코드 `0`, 4회 호출 (`low`, `low`, `medium`, `high`) 모두 성공
   - `low #1`: `latencyMs 5939`, `input 6943`, `output 2252`, `thinking 1746`, `schemaOk: true`, `warranted: true`, `sentences: 10`
   - `low #2`: `latencyMs 2355`, `input 6943`, `output 928`, `thinking 602`, `schemaOk: true`, `warranted: true`, `sentences: 8`
   - `medium`: `latencyMs 6056`, `input 6943`, `output 2576`, `thinking 2070`, `schemaOk: true`, `warranted: true`, `sentences: 10`
   - `high`: `latencyMs 5875`, `input 6943`, `output 2533`, `thinking 2123`, `schemaOk: true`, `warranted: true`, `sentences: 9`
   - 참고: `probe.ts`는 `cache_control` 블록을 보내지 않아 `cacheRead: 0`, `cacheCreate: 0`이며, 프롬프트 캐시 동작은 `harness.ts`에서 확인됨.
3. `node --env-file=../.env --import tsx src/harness.ts --provider meta --model muse-ember-1.0 --live --case case-001 --out-dir results/ember-smoke`
   - 결과 파일: `build/results/ember-smoke/meta-muse-ember-1.0-low-2026-11-27T12-29-09-230Z.json`
   - `outcome: "correct-pass"`, `gate.verdict: "pass"`, `verified 9/9` (`evidence 8/8`), `latencyMs: 4810`
   - 토큰: `input: 3169`, `cachedInput: 0`, `output: 2163`, `thinking: 1334`, 비용 `$0.0014` (`$0.0013984`)

### 2.3 G2 + G3 — 50케이스 비에이전틱 베이스라인
- 명령어: `node --env-file=../.env --import tsx src/harness.ts --provider meta --model muse-ember-1.0 --out-dir results/ember-baseline`
- 결과 파일: `build/results/ember-baseline/meta-muse-ember-1.0-low-2026-11-27T12-29-36-516Z.json`
- 결과 요약:
  - `cases`: `50`
  - `outcomes`: `correct-pass: 27`, `correct-decline: 20`, `blocked: 3`, `false-pass: 0`, `missed: 0`, `error: 0`
  - `agreementRate`: `0.94` (**47/50**)
  - `gatePassRate`: `0.90` (`sentencesVerified: 254`, `ungroundedSentencesCaught: 3`, `checkErrors: 0`, `citationPrecision: 0.9665`)
  - `bySubtype`: `warranted: { correct-pass: 27, blocked: 3 }`, `near-miss: { correct-decline: 7 }`, `exclusion: { correct-decline: 3 }`, `wrong-remedy: { correct-decline: 4 }`, `absent: { correct-decline: 6 }`
  - `latencyMs`: `mean: 3093`, `p50: 3299`, `p95: 4925`
  - `tokens`: `input: 97,484`, `cachedInput: 68,672`, `cacheWrite: 0`, `output: 78,042`, `thinking: 48,650` (단일 케이스 최대 입력 토큰: `3,871` in `case-043`)
  - `costUsd`: `total: $0.0490441` (`$0.0490`), `perCase: $0.0009809` (`$0.0010`)
  - `stakesUsd`: `total: $940,000`, `defended: $514,500`, `warranted: $568,500`
  - `blocked` 3건 내역 (`needs-citation` — 모두 인용 외 다른 노트의 토큰을 끌어다 쓴 사례):
    - `case-006` (plastic surgery): 문장 3에서 `note-017`을 인용했으나 `left` 토큰이 `note-003`에 있음
    - `case-007` (post-acute care): 문장 6에서 `note-025`를 인용했으나 `1`("in one week") 토큰이 `note-006`에 있음
    - `case-038` (cardiology): 문장 2에서 `note-014`를 인용했으나 `3`("Three") 토큰이 `note-003`에 있음
  - 인용 조작(`quote-not-in-entry`):
    - **문장(sentences) 기준:** `0`건 (50케이스 전체 254개 검증 문장 및 3개 차단 문장 중 문장 인용구 조작 0건)
    - **`build-log.ts` `fabricatedQuotes()` 기준 (`sentences` + `evidence` 합산):** `1`건 (`case-047`, `correct-pass`, `evidence` 항목에서 `"No cellulitis, no drainage, no odor"`를 `note-013`[무관한 점(mole) 메모]에 연결함; 같은 케이스의 모든 `sentences` 10개는 통과)

### 2.4 5케이스 에이전틱 스폿 체크
- 명령어: `node --env-file=../.env --import tsx src/harness.ts --provider meta --model muse-ember-1.0 --agentic --limit 5 --out-dir results/ember-agentic-spot`
- 결과 파일: `build/results/ember-agentic-spot/meta-muse-ember-1.0-low-agentic-2026-11-27T12-30-09-092Z.json`
- 결과 요약:
  - `outcomes`: `correct-pass: 4`, `correct-decline: 1` (**5/5, agreementRate 1.0**)
  - `gatePassRate`: `1.0`, `sentencesVerified: 34`, `checkErrors: 0`
  - `reading`: `entriesReadPerCase: 6.0 / 23.2`, `supportCoverage: 1.0 (100%)`, `turnsPerCase: 2` (`read_entry` 30회 호출, 도구 오류 0건)
  - `latencyMs`: `mean: 4570`, `p50: 4087`, `p95: 6004`
  - `tokens`: `input: 19,117`, `cachedInput: 18,604`, `output: 10,323`, `thinking: 4,451` (단일 케이스 최대 입력 토큰: `8,165` in `case-001`)
  - `costUsd`: `total: $0.0071476` (`$0.0071`), `perCase: $0.0014295` (`$0.0014`)

---

## 3. 생성/수정한 파일 목록

### 수정한 파일
- `build/src/cost.ts` — `PRICES['muse-ember-1.0']` 추가 (`input: 0.10, cachedInput: 0.004, cacheWrite: 0.10, output: 0.50`)
- `build/src/test-call.ts` — 기본 모델 `muse-ember-1.0`으로 변경
- `build/src/probe.ts` — 기본 모델 `muse-ember-1.0`으로 변경 및 로그에 `model` 필드 추가
- `build/src/smoke.ts` — Meta 기본 모델 `muse-ember-1.0`으로 변경
- `build/scripts/test-count.ts` — Windows에서 `shell: true` 없이 테스트 파일을 열거하여 `process.execPath` 공백 경로 오류 수정
- `build/tests/harness-cli.test.ts` — `resolve('/tmp/elsewhere')`로 Windows 절대경로 비교 수정
- `build/tests/harness.test.ts` — `join(...)`으로 Windows 경로 구분자 비교 수정

### 생성한 파일
- `SPEND-LOG.md` — 예산/지출 추적 로그
- `docs/REPORT-day1.md` — 본 보고서
- `build/results/ember-day1-probe/test-call.json` — G1 `test-call` 출력
- `build/results/ember-day1-probe/probe.jsonl` — G1 `probe` 4회 출력
- `build/results/ember-smoke/meta-muse-ember-1.0-low-2026-11-27T12-29-09-230Z.json` — G1 `case-001` 스모크 결과
- `build/results/ember-baseline/meta-muse-ember-1.0-low-2026-11-27T12-29-36-516Z.json` — G2/G3 50케이스 베이스라인 결과
- `build/results/ember-agentic-spot/meta-muse-ember-1.0-low-agentic-2026-11-27T12-30-09-092Z.json` — 5케이스 에이전틱 스폿 체크 결과
- (로컬 전용, gitignored) `.env` — `MODEL_API_KEY` 저장 (`git status` 미포함 확인)

---

## 4. 게이트 판정 및 Spark 비교표

| Gate | 기준 | Ember 실측 | 판정 |
|---|---|---|---|
| **G1** | `test-call` + `probe` (effort/JSON Schema) + 1케이스 스모크 | 4/4 `schemaOk: true`, `case-001` `correct-pass` (9/9 verified) | **PASS** |
| **G2** | 50케이스 합의율 ≥ 35/50 | **47/50 (94.0%)** — `27 correct-pass`, `20 correct-decline`, `3 blocked`, `0 false-pass` | **PASS** |
| **G3** | 50케이스 비용 ≤ $0.50 | **$0.0490** (`$0.0010/case`) | **PASS** |
| **200K 상한** | 모든 요청 input < 200,000 | 최대 `8,165` 토큰 (에이전틱 `case-001`), 비에이전틱 최대 `3,871` | **PASS** |
| **에이전틱 스폿** | 5케이스 도구 호출 확인 (게이트 외 참고) | **5/5 (100%)**, `supportCoverage 100%`, `read_entry` 30회, `$0.0071` | **OK** |

### Published Spark 기준선 vs Ember (50케이스 비에이전틱, `effort: low`)

| Metric | Spark (published, `meta-muse-spark-1.3-low-2026-10-27...`) | Ember (`muse-ember-1.0`, this run) |
|---|---|---|
| Agreement with grading key | 50/50 (published range: 44–50/50) | **47/50 (94%)** |
| Cost per 50-case run | $0.6253 (published range: $0.63–$0.96) | **$0.0490** |
| Cost per case | $0.0125 (published range: $0.007–$0.054) | **$0.0010** ($0.00098) |
| Fabricated quote in sentences | 0 (17 runs clean) | **0** in sentences (`1` in `evidence` on `case-047`) |
| Latency (p50) | 16.3 s | **3.3 s** |

---

## 5. 지출 요약

- **Day 1 총 지출:** `$0.0646` (`test-call` `$0.0000754` + `probe` `$0.0069217` + `smoke` `$0.0013984` + `baseline` `$0.0490441` + `agentic` `$0.0071476`)
- **누적 지출:** `$0.0646`
- **남은 예산:** `$9.9354` (총 한도 `$10.0000`의 0.65% 사용)
- 상세 내역: `SPEND-LOG.md`

---

## 6. 문제·차단 사항 및 특이사항

- **해결된 환경 이슈:** 원본 저장소의 테스트/스크립트 3곳에 POSIX 경로/쉘 가정이 있어 Windows에서 실패했으나, 동작 의미를 유지하는 범위에서 크로스플랫폼 수정 완료 (`npm test` 0 fail).
- **참고 문서 차이:** `docs/ember-d-day1-packet-2026-11-24.md`는 로컬에 부재하여 `docs/ember-negation-gate-plan-2026-11-27.md`를 기준으로 모든 Day-1 절차를 수행함.
- **Day 2 참고 사항:** `case-047`의 `evidence`에서 무관한 엔트리(`note-013`)를 인용한 사례가 1건 있었고, `blocked` 3건은 모두 문장에 다른 노트의 숫자/단어(`left`, `1`, `3`)가 섞인 `needs-citation` 케이스임. 2차 패스(부정어/대명사 탐지)는 기존 LITMUS 게이트를 약화시키지 않고 병렬/후속 검증으로 붙여야 함.
- **차단 사항:** 없음.

---

## 7. 다음 Day 시작 여부 판단

**Day 2를 시작해도 좋습니다 (GO 권고).**  
G1, G2(47/50), G3($0.0490)가 모두 여유 있게 통과했고, 에이전틱 도구 호출도 5/5로 안정적이며, 예산도 `$9.9354` 남아 있습니다.  
(규칙에 따라 검증자의 `go` 응답을 받을 때까지 Day 2 작업을 시작하지 않고 대기합니다.)
