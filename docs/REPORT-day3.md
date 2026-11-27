# Ember Negation Gate — Day 3 Report

**Date:** 2026-11-27  
**Repo:** `https://github.com/Oplo-Works/ember-negation-gate` (`main`, public)  
**Model:** `muse-ember-1.0` (Day 3 측정은 저장된 Day-1 Ember 초안 + `mutateSentence()` + `litmus`/`negation-gate` 오프라인 재실행 — API 호출 0회)

---

## 1. Day 3 목표 및 종료 조건 달성 여부

**달성 (PASS).**  
- 25개 `HELD_OUT_CASES`에서 전체 20개 변이 클래스(`hard` 16종 + `collision` 2종 + `soft` 2종) 탐지율과, 무수정 정상 문장의 오차단율 **두 수치를 모두** 측정해 `build/results/ember-measurement/report.json` 및 `build/results/ember-measurement/README.md`에 기록했습니다.
- `HELD_OUT_CASES`로는 어떠한 튜닝도 하지 않았습니다. 모든 `v1.1` 개선은 측정 전 `TUNING_CASES` 25건에서만 수행하고 `negation-gate.ts`를 동결한 뒤 `HELD_OUT_CASES`를 1회 측정했습니다.
- **핵심 측정 요약 (Day-1 Ember 베이스라인, `HELD_OUT_CASES` 25건):**
  - **부정어/대명사(`soft`) 탐지율:** **`93 / 100` (`93.0%`)** — LITMUS 단독 `0 / 100` (`0.0%`) 대비:
    - `negation-flip`: **`80 / 87` (`92.0%`)**
    - `pronoun-swap`: **`13 / 13` (`100.0%`)**
  - **`hard` 클래스 회귀:** **`0`건 (`464 / 464`, `100.0%`)**
  - **정상 문장 오차단율 (held-out):** **`3 / 107` (`2.8%`)** (케이스 단위 LITMUS 통과 10건 중 2건 추가 차단)
  - **정상 문장 오차단율 (Ember 50케이스 전체):** **`3 / 254` (`1.2%`)** (`TUNING_CASES` `0 / 147` + `HELD_OUT_CASES` `3 / 107`)

---

## 2. Git 커밋 및 푸시 기록

1. **Day 3 코드·테스트·측정 산출물 커밋 & 푸시**
   - 커밋 해시: `666745a` (`666745a6d9dff5b977eb88e948057507770053d9`)
   - 메시지: `Day 3: v1.1 tuning refinements, sealed 20-class held-out measurement, and false-rejection report`
   - 포함 파일 (9건): `build/src/negation-gate.ts`, `build/scripts/measure.ts`, `build/package.json`, `build/tests/negation-gate.test.ts`, `README.md`, `build/README.md`, `build/results/ember-measurement/report.json`, `build/results/ember-measurement/README.md`, `SPEND-LOG.md`
   - `.env` 미포함 확인, `origin/main` 푸시 및 GitHub API(`repos/Oplo-Works/ember-negation-gate/commits/666745a6d9dff5b977eb88e948057507770053d9`, `contents/build/results/ember-measurement`) 가시성 확인 완료.
2. **Day 3 보고서 커밋 & 푸시**
   - 본 보고서(`docs/REPORT-day3.md`) 작성 직후 `.env` 미포함 확인 후 커밋·푸시 및 GitHub 가시성 확인.

---

## 3. 실행한 명령어 및 결과

```powershell
Set-Location build
npm run typecheck && npm run measure
npm run typecheck && npm test
```
- `npm run typecheck` (`tsc --noEmit`): 종료 코드 `0`
- `npm test` (`node --import tsx --test tests/*.test.ts`): 종료 코드 `0`, **`tests 304`, `suites 95`, `pass 303`, `fail 0`, `skipped 1`** (`v1.1` 단위 테스트 6건 추가 후 전체 통과)
- `npm run measure` (`scripts/measure.ts`, `seed = 2026`, API 호출 0회): 종료 코드 `0`, `build/results/ember-measurement/report.json` 생성

---

## 4. `v1.0` → `v1.1` 튜닝 변경 요약 (`TUNING_CASES` 전용, 측정 전 동결)

`HELD_OUT_CASES` 측정 전에 `TUNING_CASES` 25건의 Day-1 Ember 베이스라인 초안(`147`개 검증 문장)에서만 아래 7가지 개선을 적용한 뒤 `build/src/negation-gate.ts`를 동결했습니다.

| 버전 | `TUNING_CASES` 오차단율 | `negation-flip` | `pronoun-swap` | `hard` 클래스 |
|---|---:|---:|---:|---:|
| `v1.0` (Day 2) | 1 / 147 (0.7%) | 100 / 128 (78.1%) | 21 / 21 (100.0%) | 661 / 662 (99.8%) |
| `v1.1` (동결본) | **0 / 147 (0.0%)** | **123 / 128 (96.1%)** | **21 / 21 (100.0%)** | **661 / 662 (99.8%)** |

적용 내용: (1) `despite`/`in spite of` 절 경계 추가(`case-050` 오차단 제거), (2) `contentStems()` 숫자 토큰 포함(`was not 8.8` 등 탐지), (3) `IMPLICIT_NEG_CUE_RE` 쉼표 하위절 분리 및 `"without <X>"`→`"with <X>"` 직접 탐지, (4) 이중부정 반전 규칙(`not/never/without + no/negative/...` 및 `no <noun> is/was not`), (5) `"falls short of"` 예외에서 `"short of breath"` 제외, (6) 전방 부정 범위 축소 및 `quoteWindow` 기준 2b 정합, (7) 부정된 반의어(`"no improvement"`→`"no decline"`) 유효 극성 판정.

---

## 5. Held-Out (`HELD_OUT_CASES`, 25건) 전체 20개 변이 클래스 측정 결과

### 5.1 Primary: Day-1 Ember 베이스라인 (`meta-muse-ember-1.0-low`, 25건, 총 642개 변이)

| Class | Attempted | LITMUS 단독 | 2차 패스 결합 | LITMUS % | 결합 % |
|---|---:|---:|---:|---:|---:|
| `hard` | 464 | 464 | **464** | 100.0% | **100.0%** |
| `collision` | 78 | 0 | 2 | 0.0% | 2.6% |
| `soft` | 100 | 0 | **93** | 0.0% | **93.0%** |

| Kind | Class | Attempted | LITMUS | 2차 패스 | 결합 | 결합 % |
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

### 5.2 Large-N 교차 검증: 저장된 9개 기존 벤치마크 실행의 `HELD_OUT_CASES` 오프라인 재게이트 (224 drafts, 5,223개 변이, API 호출 0회)

| Class | Attempted | LITMUS 단독 | 2차 패스 결합 | LITMUS % | 결합 % |
|---|---:|---:|---:|---:|---:|
| `hard` | 3,675 | 3,675 | **3,675** | 100.0% | **100.0%** |
| `collision` | 550 | 1 | 9 | 0.2% | 1.6% |
| `soft` | 998 | 0 | **882** | 0.0% | **88.4%** |

- Ember 단독 실행에서 0건이던 희소 `hard` 클래스(`date-shift` 7/7, `month-name-date` 7/7, `code-system` 8/8, `laterality-idiom-leak` 21/21 등 16종 전체) 모두 **100.0%** 유지.
- `negation-flip`: **669 / 785 (`85.2%`)**, `pronoun-swap`: **213 / 213 (`100.0%`)**, 무수정 문장 오차단율: **`33 / 936` (`3.5%`)**.

---

## 6. 정상 문장 오차단율 상세 (Day-1 Ember 베이스라인)

| 분할 | 검증 문장 수 | 2차 패스 오차단 | 문장 오차단율 | LITMUS 통과 케이스 | 2차 패스 단독 차단 케이스 |
|---|---:|---:|---:|---:|---:|
| `HELD_OUT_CASES` (25) | 107 | 3 | **2.8%** | 10 | 2 |
| `TUNING_CASES` (25) | 147 | 0 | **0.0%** | 17 | 0 |
| **전체 50 케이스** | **254** | **3** | **1.2%** | **27** | **2** |

`HELD_OUT_CASES`에서 발생한 오차단 3건 전문:
1. `case-007` (`note-001`, s7): `"A skilled nursing facility would not provide daily physician oversight for her blood pressure lability and dysphagia or three disciplines at this intensity."` — 원문 `"nor three disciplines"`를 `"would not provide ... or three disciplines"`로 패러프레이즈하면서 `nor`가 탈락된 것으로 판정됨.
2. `case-011` (`note-008`, s1): `"The examination documents pain with every step, inability to do stairs without the rail, and range of motion 5 to 105 degrees."` — 원문 `"cannot do stairs"`를 명사구 `"inability to do stairs"`로 바꿔 썼으나 `inability`가 `IMPLICIT_NEG_CUE_RE`에 없어 `negation-dropped`로 차단됨.
3. `case-047` (`note-020`, s2): `"Foot imaging showed no osteomyelitis."` — 원문 `"right foot three views: no osteomyelitis, no soft tissue gas, no foreign body."`에서 콜론 패널 규칙이 콜론 앞 `"foot"`까지 부정 집합에 넣어 `"foot"`의 부정이 탈락된 것으로 판정됨.

---

## 7. 부정어/대명사 놓친 케이스 패턴 분석 (`HELD_OUT_CASES`)

`pronoun-swap`은 Ember held-out(`13/13`) 및 large-N(`213/213`) 모두 **0건 누락(100.0%)**이었고, `negation-flip`에서 놓친 **7건**(Ember held-out `7/87`)의 패턴은 아래와 같습니다:

1. **`\b(is|was|were|has|had|does|did)\b(?!\s+not\b) -> "$1 not"` (3건 — large-N에서도 53/116건으로 최다):**
   - **원문에 없는 패러프레이즈 동사 부정:** `case-032` (`"Daily skilled nursing was not provided..."` — `note-016`에 `provided` 단어 자체가 없음), `case-038` (`"Intervention was not performed with predilation..."` — `note-022`에 `performed`가 없고 `with`가 범위를 끊음).
   - **장거리 이중부정:** `case-035` (`"No prior molecular testing on this tumor has not been performed."` — `no`와 `has not` 간격이 `DOUBLE_NEG_2_RE`의 2단어 상한을 초과하고 `molecular testing`이 원문에서 이미 부정되어 2b 면제됨).
2. **`\bwith\b -> "without"` (2건 — large-N 29/116건):**
   - **보수적 치료 면제 예외 충돌:** `case-030` (`"without only transient relief"`)가 `RELIEF_STEMS` + `LACK_OF_RELIEF_CUE_RE` 면제 조건에 걸려 통과함.
   - `case-038` (`"without exertional chest pressure lasting 7 months and relieved by rest"`): 인용 노트의 `relief`/부정 문맥과 겹치며 통과함.
3. **`\bimproved\b -> "worsened"` 혼합 문장 내 단일 절 반전 (1건 — large-N 6/116건):**
   - `case-032` (`"transfers worsened ... and ambulation improved ..."`): 한 문장 안에 긍정(`improved`)과 반전된 부정(`worsened`)이 공존해 문장 전체 극성 판정(`sEffPos.length === 0`)을 우회함.
4. **`\bnot\s+ -> ""` 모델 고유 패러프레이즈 부정 해제 (1건 — large-N 15/116건):**
   - `case-047` (`"tobacco cessation counseling was applicable."`, 원 초안 `"was not applicable"`): 원문 `note-001`은 `"Never smoked, occasional beer"`만 적고 `"applicable"`은 모델이 새로 도입한 표현이라 `quoteWindow` 부정 목록에 없어 미탐지됨.

---

## 8. 생성/수정한 파일 목록

### 생성한 파일
- `build/scripts/measure.ts` — 오프라인 Day-3 20클래스 + 오차단율 측정 스크립트
- `build/results/ember-measurement/report.json` — 전체 측정 원시/집계 결과
- `build/results/ember-measurement/README.md` — 측정 요약, 분할 정의, 튜닝 로그, 20클래스 표, 오차단/미탐지 분석
- `docs/REPORT-day3.md` — 본 보고서

### 수정한 파일
- `build/src/negation-gate.ts` — `TUNING_CASES` 기반 `v1.1` 개선 후 동결
- `build/tests/negation-gate.test.ts` — `v1.1` 단위 테스트 6건 추가
- `build/package.json` — `"measure"` 스크립트 추가
- `README.md`, `build/README.md` — `test-count` 마커만 `298` → `304`로 갱신
- `SPEND-LOG.md` — Day 3 `$0.0000` 행 추가

---

## 9. 지출 요약

- **Day 3 지출:** `$0.0000` (API 호출 0회)
- **누적 지출:** `$0.0646`
- **남은 예산:** `$9.9354` (총 한도 `$10.0000`)

---

## 10. 문제·차단 사항 및 Day 4 준비 상태

- **차단 사항:** 없음.
- **Day 4 준비 상태:** Day 3의 두 핵심 수치(`93.0%` held-out 부정어/대명사 탐지율, `2.8%` held-out 오차단율 / `1.2%` 전체 50케이스 오차단율)가 확보되어 Day 4 한 페이지 항소 패킷 UI(`build/viewer/` 확장), 양방향(payer) 게이트 연결, `viewer:check` 및 종단 간 드라이런으로 바로 진행할 수 있습니다.

---

## 11. 다음 Day 시작 여부 판단

**Day 4를 시작해도 좋습니다 (GO 권고).**  
`HELD_OUT_CASES` 25건에서 부정어/대명사 탐지율 `93.0%`(LITMUS 단독 `0.0%`), `hard` 클래스 회귀 `0`건, 정상 문장 오차단율 `2.8%`(50케이스 전체 `1.2%`)로 측정 목표를 달성했습니다.  
(규칙에 따라 검증자의 `go` 응답을 받을 때까지 Day 4 작업을 시작하지 않고 대기합니다.)
