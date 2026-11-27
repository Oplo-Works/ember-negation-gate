# Day 5 최종 검토(5-AI 라운드) 12개 항목 수정 보고서 — Ember Negation Gate

**작성일:** 2026-11-27  
**코드/문서/영상 커밋:** `9d3c87d` (`Oplo-Works/ember-negation-gate`, `main`)  
**신규 API 호출:** `0`건 (`muse-ember-1.0` 누적 비용 `$0.0708` 유지 / +thinking 상한 `$0.1042`; 게이트 `litmus.ts` v1.7 및 `negation-gate.ts` v1.1 로직 무수정 동결)  
**YouTube 업로드 / 제출:** **보류** (12월 2일 21:00 ET 마감 전 사용자 GO 대기 중)

---

## 1. 12개 검토 항목별 수정 및 검증 결과

| # | 검토 항목 | 수정 파일 및 변경 내용 | 검증 결과 |
|---:|---|---|---|
| **1** | **결합 게이트 오프라인 실측 (`README.md` 24번 줄 및 agentic 표기)** | Day-1 `ember-baseline` 50케이스 및 `ember-agentic-spot` 5케이스 저장 초안에 `runSecondPass` (`negation-gate.ts` v1.1) + `combineVerdicts` 오프라인 재실행. `README.md` 표에 LITMUS 단독 `47 / 50 (94.0%) agreed, 3 blocked (Day-1 baseline)` 유지, 2차 패스 열에 실측값 **`45 / 50 (90.0%) agreed, 5 blocked`** 및 오프라인 re-gate 방법론 명시. Agentic 5/5 행에 `pre-second-pass` 및 `5 / 5 (100.0%) offline combined re-gate` 표기. | 실측: Baseline `25 correct-pass`, `20 correct-decline`, `5 blocked` (신규 차단 `HELD_OUT_CASES` `case-011`, `case-047`); Agentic `5/5` (`4 pass`, `1 declined`, `0 blocked`) PASS |
| **2** | **초안(draft) 단위 오거부율 병기 및 사람 검토 명시** | `README.md` 헤드라인/표, 데모 영상 내레이션/슬라이드에 문장 단위 옆 초안 단위 오거부율 병기: held-out **`2 / 10 (20.0%)`**, all-50 **`2 / 27 (7.4%)`**, 9-run large-N **`26 / 112 (23.2%)`**. 차단된 패킷은 사람(의사) 검토로 전달됨을 명시. | `build/results/ember-measurement/report.json` 대조 일치 PASS |
| **3** | **과장 표현 제거 (`closes that blind spot`) 및 미탐지 명시** | `README.md`, `record-demo.ts` 대본/카드, `EMBER-SHOT-LIST.md`에서 `"closes that blind spot"` / `"Closing a 0 / 2,382 Verification Blind Spot"` 문구 전면 제거. **"catches 93 of 100 held-out injected negation/pronoun corruptions"** / **"reduces it from 0% to 88–93%"**로 교체. **`7/100` held-out soft 미탐지**(전부 `negation-flip`) 및 **`76/78` collision 미탐지**(`2/78` 탐지; presence-based 설계상 범위 외) 한 줄 명시. | 텍스트/영상/자막 전수 확인 PASS |
| **4** | **훅에서 held-out 수치 우선 표기** | 헤드라인·표·영상 훅 모두 **held-out `93.0%` (`93/100`) + `2.8%` (`3/107` 문장, `2/10` = `20.0%` 초안) 오거부율**을 선두에 배치하고, `1.2%` (`3/254` 문장, `2/27` = `7.4%` 초안)에는 **`(includes 25 tuning cases; 0/147 sentences, 0/17 drafts on tuning)`** 명시. | `README.md`, `record-demo.ts` 확인 PASS |
| **5** | **Ember 생성 vs 게이트 검증 역할 분리 및 단일 모델 런타임 명시** | `README.md` 요약 표 바로 위에 2문장 추가: `muse-ember-1.0`이 초안/도구호출/payer 판정/intake를 생성하고(`docs/TRACE.md` 연결), 결정적 게이트는 검증만 수행함. **"The submitted runtime calls `muse-ember-1.0` only. Upstream Spark/Wonder result files remain in the repository strictly as offline reference artifacts."** 문장 추가(영상 Scene 4에도 반영). | `README.md`, `record-demo.ts` 확인 PASS |
| **6** | **Reused vs New 표 정확한 카운트 + 영상 첫 15초 내 신규 기여 프레이밍** | `README.md` Reused vs New 표에 실측 카운트 기재: `build/src/negation-gate.ts` **`877` lines**(디스크 실제 줄 수 확인), 신규 테스트 **`27`개**(총 309개), `case-split.ts`, `measure.ts`, `build-trace.ts`, 뷰어 `gatecheck.ts`/UI(`main.ts`, `replay.ts`, `writ.ts`, `styles.css`, `check-viewer.ts`), Ember 실행 세트 `5`개(추적 아티팩트 `8`건). 데모 영상 Scene 1 첫 문장(0~15초 이내)에 포크·재사용 vs 신규 2차 패스 프레이밍 배치. | `negation-gate.ts` 877 lines 실측, Scene 1 음성 확인 PASS |
| **7** | **Thinking-token 문구를 가정(assumption)으로 수정** | `build/src/cost.ts` 헤더 주석(lines 3–10) 및 `Output` 필드 주석, `build/scripts/build-trace.ts` (`ember-trace.json` + `docs/TRACE.md` line 11), `README.md` 비용 노트를 사실 단정에서 **`"under the assumption that Meta API output_tokens includes thinking_tokens"`** 가정 표현으로 수정. 민감도 상한(`$0.0734 ≈ $0.073` 베이스라인 / `$0.1042` 누적) 유지. | `cost.test.ts` 포함 전체 테스트 PASS |
| **8** | **`docs/TRACE.md` §4 레코드 수(68) vs 실제 API 요청 수(73) 구분 명시** | `build/scripts/build-trace.ts`에 `apiRequests` (`turns ?? 1`) 집계 추가 후 `npm run trace` 재실행. `day1-agentic-spot` 5건은 저장 JSON 실측 각 `2`턴(`mean 2.0 turns/case` = `10` requests)이므로 **`68` records ≠ `68` API requests**이며 실제 총 API 요청 수는 **`73` requests**임을 §3, §4 제목·설명문 및 `ember-trace.json`에 명시. | `npm run trace` 출력: `8 runs, 68 records, 73 apiRequests, maxInput=8165, cost=$0.0708, costPlusThinking=$0.1042` PASS |
| **9** | **Apache-2.0 §4(b) 수정 파일 표시 및 라이선스 무결성 확인** | `git diff --name-status 12e6e9e..HEAD`로 식별된 수정된 upstream 코드/뷰어/스크립트/테스트 **18개 파일 전부**(`cost.ts`, `harness.ts`, `probe.ts`, `smoke.ts`, `test-call.ts`, `build-viewer.ts`, `check-viewer.ts`, `test-count.ts`, `gatecheck.ts`, `main.ts`, `replay.ts`, `writ.ts`, `styles.css`, 5개 `tests/*.ts`) 및 `build/README.md` 상단에 `"Modified for Ember Negation Gate (Oplo-Works, Nov 2026) — Apache-2.0 §4(b) notice."` 헤더 추가. | `git diff 12e6e9e..HEAD -- LICENSE LICENSE-CONTENT.md CITATION.cff build/src/litmus.ts` 공백(완전 무수정) PASS |
| **10** | **GitHub About 설명 및 홈페이지 교체** | `gh repo edit Oplo-Works/ember-negation-gate`로 설명을 Ember Negation Gate 문구로 교체하고, upstream 홈페이지(`https://your-procedure-is-denied.vercel.app`) 제거(`ember-negation-gate.vercel.app`는 404 확인됨). | `gh repo view`: `homepageUrl=""` 및 신규 설명 반영 확인 PASS |
| **11** | **데모 영상 재녹화(`gemini-3.8-flash-tts`), `.srt` 동기화 버그 수정, 육안 점검** | `build/scripts/record-demo.ts` 대본·카드를 항목 2–6 기준으로 갱신하고, 기존 `-shortest`가 `padSec`를 잘라 `.srt`가 영상보다 길어지던 버그를 `-af apad` + 세그먼트별 `ffprobe` 실측 duration 기반 `.srt` 타임스탬프로 해결. `gemini-3.8-flash-tts` + Voice Design 여성 화자(`voice_u8xntfvxhr9o`) 재합성 후 `EMBER-SHOT-LIST.md` 5씬 슬롯 동기화. | MP4 **`173.49s`** (`<= 180s`, `1920x1080`, `h264`+`aac`, `18.17 MB`, SHA-256 `E0A7602E...07902`), SRT 최종 큐 끝 **`00:02:52,860`** (`172.86s <= 173.49s`, SHA-256 `96134A6C...4A65E`). 전 씬 `13`장 프레임(특히 Scene 2 flip 중 `LITMUS v1.7: ✓ verified` + `Second pass v1.1: ⚠ blocked` 동시 가독성 및 `restore` 후 복원 포함) 육안 검증 PASS |
| **12** | **`npm test` 스킵 테스트 이름·사유 `README.md` 명시** | `npm test` 실행 결과 스킵된 1건의 정확한 이름과 사유를 `README.md` Quickstart 하단에 명시: **`regeneration is byte-identical: two letters re-rendered in Playwright's Chromium match the committed files`** (`build/tests/letters.test.ts`, 사유: `"Playwright's Chromium is not installed on this machine"` — Playwright `1.56.1`의 `chromium-1194` 부재 시 스킵, `viewer:check`는 설치된 Chromium 자동 탐색). | `npm test` TAP 출력 대조 확인 PASS |

---

## 2. 전체 최종 검증 결과 (모든 수정 완료 후 실행)

- `cd build && npm run typecheck`: 통과 (exit 0)
- `cd build && npm test`: **`309`개 중 `308 pass, 0 fail, 1 skipped`** (`letters.test.ts` Chromium 재생성 테스트; `figures.test.ts`, `test-count.test.ts`, `cost.test.ts`, `gatecheck.test.ts`, `writ.test.ts`, `negation-gate.test.ts` 전부 통과)
- `cd build && npm run viewer && npm run viewer:check`: 통과 (`ember checks passed: 2`, `desktop invariant under the phone shell (1 antialiasing pixels within tolerance)`, `no console errors, no page errors`)
- `python scripts/phi_check.py`: **`No patient-data patterns found.`** (exit 0)
- 보안/비공개 파일 위생 점검: `.env`, `GEMINI.md`, 로컬 계획 문서, `build/viewer/app.js`, `build/viewer/data/` 미포함 확인 (`git check-ignore` 및 `git status` 확인)

---

## 3. 다음 단계

- **YouTube 업로드 및 Cerebral Valley 해커톤 제출(마감 2026-12-02 21:00 ET)은 사용자(`따까리`) GO 전까지 진행하지 않고 대기합니다.**
