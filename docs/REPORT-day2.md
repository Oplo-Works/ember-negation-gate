# Ember Negation Gate — Day 2 Report

**Date:** 2026-11-27  
**Repo:** `https://github.com/Oplo-Works/ember-negation-gate` (`main`, public)  
**Model:** `muse-ember-1.0` (Day 2는 전 구간 오프라인 결정적 코드/테스트 작업 — API 호출 0회)

---

## 1. Day 2 목표 및 종료 조건 달성 여부

**달성 (PASS).**
- `build/scripts/mutate.ts`와 `build/src/litmus.ts`를 먼저 검토한 뒤, `litmus.ts`를 수정하거나 약화시키지 않고 옆에 결정적 2차 패스([build/src/negation-gate.ts](build/src/negation-gate.ts))를 구현했습니다.
- `build/src/harness.ts` 파이프라인에 연결하여 `gate` (LITMUS v1.7), `secondPass`, `combined` 판정을 결과 파일에 구분 기록하도록 했습니다.
- 16개의 단위·통합 테스트([build/tests/negation-gate.test.ts](build/tests/negation-gate.test.ts))를 추가하고, `npm run typecheck` 및 `npm test` 전체(`298` tests, `297` pass, `0` fail, `1` skipped) 통과를 확인했습니다.
- Day 3 측정을 위한 25/25 층화 분할([build/src/case-split.ts](build/src/case-split.ts))을 측정 전에 잠갔으며, `HELD_OUT_CASES` 25건은 Day 2 동안 전혀 열람·튜닝하지 않았습니다.

---

## 2. Git 커밋 및 푸시 기록 (Day 1 + Day 2)

1. **Day 1 작업 커밋 & 푸시 (Day 2 시작 전 완료)**
   - 커밋 해시: `6afe138` (`6afe13804cad5bfbb16b90e51ed15a2a770b623f`)
   - 메시지: `Day 1: Ember baseline, pricing, probe/smoke/50-case/agentic runs, and Day 1 report`
   - 포함 파일 (14건): `build/src/cost.ts`, `build/src/test-call.ts`, `build/src/probe.ts`, `build/src/smoke.ts`, `build/scripts/test-count.ts`, `build/tests/harness-cli.test.ts`, `build/tests/harness.test.ts`, `SPEND-LOG.md`, `docs/REPORT-day1.md`, `build/results/ember-day1-probe/`, `build/results/ember-smoke/`, `build/results/ember-baseline/`, `build/results/ember-agentic-spot/`
   - `.env` 미포함 확인 후 `origin/main` 푸시 및 GitHub API(`repos/Oplo-Works/ember-negation-gate/commits/6afe138`, `contents/SPEND-LOG.md`, `contents/docs/REPORT-day1.md`, `contents/build/results/...`) 가시성 확인 완료.
2. **Day 2 코드 & 테스트 커밋 & 푸시**
   - 커밋 해시: `f252bce` (`f252bce45eae879241ceae41bd883f42e02ac231`)
   - 메시지: `Day 2: deterministic negation/pronoun second pass, case split, harness wiring, and unit tests`
   - 포함 파일 (7건): `build/src/case-split.ts`, `build/src/negation-gate.ts`, `build/src/harness.ts`, `build/tests/negation-gate.test.ts`, `README.md`, `build/README.md`, `SPEND-LOG.md`
   - GitHub API(`repos/Oplo-Works/ember-negation-gate/commits/f252bce45eae879241ceae41bd883f42e02ac231`, `contents/build/src/negation-gate.ts`, `contents/build/src/case-split.ts`, `contents/build/tests/negation-gate.test.ts`) 가시성 확인 완료.
3. **Day 2 보고서 커밋 & 푸시**
   - 본 보고서(`docs/REPORT-day2.md`) 작성 직후 `.env` 미포함 확인 후 커밋 및 `origin/main` 푸시.

---

## 3. 구현 설계 요약 (`build/src/negation-gate.ts`)

`litmus.ts`를 변경하지 않고 문장 단위 결정적 2차 패스(`NEGATION_GATE_VERSION = 'build/src/negation-gate.ts v1.0 (2026-11-27)...'`)를 구현했습니다.

- **탐지 클래스 5종 (fail-closed, 예외 시 `status: 'error'`로 차단):**
  1. `negation-dropped` (*the-missing-not*): 인용구(및 인용구가 속한 원문 문장 창 `quoteWindow`)에서 부정된 핵심 어근이 초안 문장에 포함되었으나 부정 범위/부정 어휘 없이 긍정으로 쓰인 경우 차단 (`without`→`with`, `not`/`no`/`no further` 탈락, 인용구 앞 선행 `no` 누락 포함).
  2. `negation-added`: 원문에 없는 증거/임상 동사 부정(`does not document`, `never documented`, `did not tolerate`, `is not met` 등) 또는 긍정 사실 위에 추가된 부정(`with`→`without`, `was`→`was not`) 차단. 단, `side === 'payer'`의 기준 미충족 문구(`"The record does not establish this criterion."`) 및 보수적 치료 실패 표현(`"without lasting relief"` vs `"right back to baseline"`)은 오차단 방지.
  3. `polarity-antonym` / `polarity-relief`: 방향성 반의어(`improved`↔`worsened`, `failed`↔`succeeded`, `tolerated`↔`intolerant`, `independent`↔`dependent`, `positive`↔`negative`, `exceeds`↔`falls short of`) 및 치료 효과 모순(`with lasting/durable relief` vs `right back to baseline`) 차단.
  4. `pronoun-mismatch`: `sources.facts`/인구통계/인용구 기준 환자 성별과 상반된 3인칭 단수 대명사(`he`/`his`/`him`/`himself` ↔ `she`/`her`/`hers`/`herself`) 차단 (원문에 실제로 제3자 대명사가 있고 인용구가 이를 포함하는 경우는 허용).
  5. `party-mismatch`: 주체 전도(보험사가 증상/치료 경험, 환자가 청구 거절 등) 차단.
- **파이프라인 연결 (`build/src/harness.ts`):**
  - `runCase()`가 `gate = litmus(...)`, `secondPass = runSecondPass(...)`, `combined = combineVerdicts(gate, secondPass)`를 모두 기록합니다.
  - `combineVerdicts()`는 `gate`가 `blocked`이면 `secondPass`가 `pass`여도 절대 완화하지 않으며, `blockedBy: ('litmus' | 'second-pass')[]`로 어느 패스가 차단했는지 구분합니다.

---

## 4. 실행한 명령어 및 결과

### 4.1 타입체크 및 전체 단위/통합 테스트
```powershell
Set-Location build
npm run typecheck && npm test
```
- `tsc --noEmit`: 종료 코드 `0`
- `npm test` (`node --import tsx --test tests/*.test.ts`): 종료 코드 `0`
  - **`tests 298`, `suites 94`, `pass 297`, `fail 0`, `skipped 1`**
  - 기존 282개 테스트 + 신규 16개 테스트(`tests/negation-gate.test.ts`) + `tests/test-count.test.ts` 모두 통과 (`README.md`와 `build/README.md`의 `test-count` 마커를 `298`로 갱신).

### 4.2 튜닝 전용 5케이스 수동 스폿 체크 (비-held-out, API 호출 0회)
- 대상: `TUNING_CASES` 중 첫 5개 `warranted` 케이스(`case-001`, `case-003`, `case-005`, `case-010`, `case-017` — Day-1 Ember 베이스라인 초안 사용, `HELD_OUT_CASES` 미접촉)
- **무수정(untouched) 문장 오차단 점검:**
  - 검증 문장 `44`개 중 2차 패스 오차단: **`0`개 (`0 / 44`)**
- **`mutateSentence()` (`seed = 2026`) 주입 스폿 체크:**
  - `hard` 클래스 9종 (`number-absent` 21/21, `count-word` 18/18, `fullwidth-digits` 21/21, `ordinal-word` 8/8, `citation-moved` 44/44, `quote-word-dropped` 43/43, `laterality-swap` 5/5, `laterality-abbreviation` 5/5, `article-count` 1/1): LITMUS `166/166` (100%), 결합 `166/166` (100% — 회귀 없음)
  - `collision` (`number-collision` 0/21, `laterality-collision` 0/1): 변화 없음
  - `soft:negation-flip`: LITMUS 단독 `0/37` → **2차 패스 결합 `30/37`**
    - 예 (`case-001`): `"The chart documents..."` → `"The chart does not document..."` → 차단 (`negation-added: added negation "does not document" not present in note-013`)
    - 예 (`case-001`): `"transfers improved..."` → `"transfers worsened..."` → 차단 (`polarity-antonym: polarity flipped from "improved" in note-013 to "worsened"`)
    - 예 (`case-001`): `"with the rolling walker"` → `"without the rolling walker"` → 차단 (`negation-added: negation "without" added over affirmative fact(s) [roll, walker, contact, guard]`)
  - `soft:pronoun-swap`: LITMUS 단독 `0/4` → **2차 패스 결합 `4/4`**
    - 예 (`case-003`): `"She completed adjuvant chemotherapy..."` → `"He completed adjuvant chemotherapy..."` → 차단 (`pronoun-mismatch: pronoun "he" conflicts with patient sex (female) in note-008`)

---

## 5. 생성/수정한 파일 목록

### 생성한 파일
- `build/src/case-split.ts` — 측정 전 잠근 25/25 카테고리 층화 분할 (`TUNING_CASES` / `HELD_OUT_CASES`)
- `build/src/negation-gate.ts` — 결정적 2차 패스 구현 (`checkSentenceSecondPass`, `runSecondPass`, `combineVerdicts`)
- `build/tests/negation-gate.test.ts` — 2차 패스 및 파이프라인 통합 단위 테스트 16건
- `docs/REPORT-day2.md` — 본 보고서

### 수정한 파일
- `build/src/harness.ts` — `runCase()`, `repairMessage()`, `summarize()`, 실행 헤더에 `secondPass` 및 `combined` 기록 연결
- `README.md`, `build/README.md` — `test-count` 마커만 `282` → `298`로 갱신 (`LICENSE`, `CITATION.cff`, 출처 표기 무변경)
- `SPEND-LOG.md` — Day 2 `$0.0000` 행 추가
- *(비수정)* `build/src/litmus.ts` — 기존 게이트 로직 무변경

---

## 6. 지출 요약

- **Day 2 지출:** `$0.0000` (API 호출 0회)
- **누적 지출:** `$0.0646`
- **남은 예산:** `$9.9354` (총 한도 `$10.0000`)

---

## 7. 문제·차단 사항 및 Day 3 준비 상태

- **차단 사항:** 없음 (`.env` 미커밋 확인 완료).
- **특이사항:** Day 2 중 `case-017` `note-019`의 다중 콜론 문장(`Next-gen sequencing...: EGFR, ALK, ...: no actionable alteration detected`)에서 `indexOf(':')` 대신 `lastIndexOf(':')`를 쓰도록 1건 수정했고, `case-017` 포함 5개 튜닝 케이스 무수정 문장 44건에서 오차단 0건을 확인했습니다. `HELD_OUT_CASES` 25건은 Day 3 측정을 위해 손대지 않았습니다.
- **Day 3 준비 상태:** Day 3에서는 25개 `HELD_OUT_CASES`에서 전체 20개 변이 클래스(`negation-flip`, `pronoun-swap`, 나머지 18개 클래스)의 탐지율과 Day-1 베이스라인 무수정 문장의 오차단율 두 수치를 측정하고 `results/ember-measurement/`에 기록할 준비가 완료되었습니다.

---

## 8. 다음 Day 시작 여부 판단

**Day 3를 시작해도 좋습니다 (GO 권고).**  
2차 패스가 `litmus.ts` 약화 없이 파이프라인에 연결되었고 `npm test` 298개 전체 통과 및 5개 튜닝 케이스 스폿 체크에서 정상 동작을 확인했습니다.  
(규칙에 따라 검증자의 `go` 응답을 받을 때까지 Day 3 작업을 시작하지 않고 대기합니다.)
