# Ember Negation Gate — Day 5 보고서

**작성일:** 2026-11-27
**대상 저장소:** `https://github.com/Oplo-Works/ember-negation-gate` (`main`, Day-5 아티팩트 커밋 `3c9a434`, 공개 `PUBLIC`)
**모델:** `muse-ember-1.0` (`https://api.meta.ai`, 비-Ember 호출 `0`건, Day-5 추가 API 지출 `$0.0000`)
**게이트 버전:** LITMUS `v1.7` (`build/src/litmus.ts` 미수정) + 결정적 2차 패스 `v1.1` (`build/src/negation-gate.ts` 동결)

---

## 1. Day 5 요약 및 완료 체크리스트

| 항목 | 상태 | 결과 요약 |
|---|---|---|
| `KD0B1` OCR 오독 사전 점검 (영상 녹화 전) | 완료 | 패킷(`case-001-appeal-packet.txt` `Re: HIPPS KDOB1...`), 케이스 JSON(`KDOB1`), 드라이런 JSON 및 뷰어 헤더 모두 **`KDOB1`** 정상 확인 (수정 불필요; `KD0B1`은 raw `intake` OCR 기록에만 격리됨) |
| 3분 데모 영상 & 자막 | 완료 | `assets/video/ember-negation-gate-demo.mp4` (**175.24초 = 2분 55.2초**, `1920×1080`, H.264 + AAC, **`17.64 MB` / `18,493,226 bytes`**, **`gemini-3.8-flash-tts`** + Voice Design `voice_u8xntfvxhr9o`) + `.srt` + `EMBER-SHOT-LIST.md` |
| 프롬프트 / 토큰 트레이스 정리 | 완료 | `docs/TRACE.md` + `build/results/ember-trace/ember-trace.json` (`8`런 `68`레코드, `muse-ember-1.0` 전용, **thinking 토큰 미청구 가정 및 청구 시 상한선 명시**) |
| `README.md` 최종본 | 완료 | 상단에 재사용 vs 신규 작업 분리, 측정 수치, 실행법, 행정·합성 데이터 한정, **Apache-2.0 / CC BY 4.0** 출처 표기 추가 (하단 원저자 논문·`figures` 13개·`tables` 7개·`test-count` 309 보존) |
| 공개 저장소 위생 점검 | 완료 | `PUBLIC` + `Apache-2.0`, `scripts/phi_check.py` 통과, `.env` 커밋/이력 없음, secret 스캔 클린, `typecheck`·`npm test` (`309`건)·`viewer:check` 통과 |
| Cerebral Valley 제출 상태 | **미제출 (대기)** | **2026-12-02 21:00 ET** 마감 전까지 **따까리/사용자 최종 GO 대기 — 절대 선제출 금지 준수** |

---

## 2. `KD0B1` OCR 오독 사전 점검 결과

영상 녹화 전에 패킷 제목줄과 뷰어 입력을 전수 점검했습니다:
- `build/results/ember-dryrun/case-001-appeal-packet.txt` 6행: `Re: HIPPS KDOB1, skilled nursing facility continued stay, days 15 through 28, after hip fracture repair; ...` → **`KDOB1` 정상** (`KD0B1` 문자열 미포함).
- `build/synthetic/cases/case-001.json` (`procedure.code`): **`KDOB1`** 정상.
- `build/results/ember-dryrun/meta-muse-ember-1.0-low-2026-11-27T13-30-40-453Z.json`: **`KD0B1` 미포함**.
- `KD0B1`은 `build/results/ember-dryrun/intake/meta-muse-ember-1.0-low-intake-2026-11-27T13-30-38-040Z.json`(원본 `case-001.png` OCR 채점 결과 — 원저자 Spark 1.3의 4/4 `KDOB1→KD0B1` 오독과 동일한 1글자 글리프 오차)에만 남아 있으며 항소 패킷·뷰어에는 유입되지 않아 별도 수정 없이 그대로 영상 촬영을 진행했습니다.

---

## 3. 3분 데모 영상 (`assets/video/ember-negation-gate-demo.mp4`)

### 음성 교체 업데이트 (`gemini-3.8-flash-tts` + Voice Design)
- **신규 TTS 모델:** `gemini-3.8-flash-tts` (`https://generativelanguage.googleapis.com/v1beta`, 기존 `edge-tts` / 레거시 TTS 제거 및 API 키 로테이션 로더 반영)
- **Voice Design (`POST /v1beta/voices`, `type="prompted"`, `store=true`):**
  - **Voice ID:** `voice_u8xntfvxhr9o` (`GEMINI_API_KEY` 단일 화자로 5개 씬 전체 일관 합성)
  - **Voice Design 프롬프트:** `"A warm, friendly woman in her early 30s with a clear American accent, speaking like a documentary narrator — conversational, natural, unhurried, with a smile in her voice."`
  - **`speech_metadata.style` (본문 미포함, `v1beta/interactions` `annotations`에만 전달):** `"Read aloud in a warm, friendly tone, like a knowledgeable friend explaining something interesting. Natural pacing, clear articulation, conversational — not a news anchor, not a commercial."`
- **생성 파일 검증 (`ffprobe` + `Get-FileHash` + 키프레임 4장 육안 점검):**
  - **`assets/video/ember-negation-gate-demo.mp4`:** 길이 **`175.241s` (2분 55.24초 ≤ 180초)** · 해상도/코덱 `1920×1080` `h264` (`30fps`) + `aac` · 크기 **`18,493,226 bytes` (`17.64 MB`)** · SHA-256 **`3EE95E6A96279179B36E8A606988D4C37AA7FAAFFB5A2965A5E925D07CCCFED3`**
  - **`assets/video/ember-negation-gate-demo.srt`:** SHA-256 **`5C8BE68097B09C97E19C11ACDFD177751AC8228C3461E83EDA16C3C2C9F5D793`**
  - **키프레임 4장(`%TEMP%/ember-demo-frames-v2/f1~f4.png`) 육안 점검:** Scene 1 훅 카드, Scene 2 실시간 `flip negation` 빨간 차단(`negation-dropped`) + `HIPPS KDOB1`, Scene 3 `390×844` 폰 Writ 분할 슬라이드, Scene 5 마감 수치/출처 카드 모두 이상 없음 확인.
- **Meta Model API 비용 영향:** `$0.0000` (누적 `$0.0708` / `$10.0000` 유지).

### 씬별 구성 (훅 및 모든 수치 출처 일치)
1. **Scene 1 — Hook (`the-missing-not`, `0:00:00–0:00:37.47`):** `"8,602/8,602 vs 0/2,382 → 측정값: held-out soft detection 93.0% (93/100), 오거부 2.8% (3/107, held-out) / 1.2% (3/254, 전체 50케이스), hard 100.0% (464/464)"` + `"home health could not provide"` → `"could provide"` 예시 대비 카드.
2. **Scene 2 — Live Viewer Fix (`case-001`, `0:00:38.12–0:01:17.51`):** `muse-ember-1.0` 드라이런(`PASS 9/9`, `litmus v1.7`, `second-pass v1.1`) → Sentence 2 `test the gate` → `flip negation`(`"not"` 제거) → **LITMUS `✓ verified`** vs **2차 패스 `⚠ blocked` (`negation-dropped`)**, 빨간 문장 하이라이트 및 3단계 흐름 표시 → `restore` 원복.
3. **Scene 3 — Unsigned Appeal Packet & 390px Phone Shell (`0:01:18.16–0:01:46.30`):** `case-001` `the writ` (`DRAFT, unsigned, not sent`, 각주 9건, `LITMUS gate v1.7 and negation/pronoun second pass v1.1`, 의사 서명란) + 실제 `390×844` 모바일 폰 화면(`0` 가로 오버플로우, 데스크톱 불변성 `0`px 차이) 병렬 소개.
4. **Scene 4 — Agentic Tool-Calling & Bidirectional Payer (`0:01:46.95–0:02:12.37`):** `ember-agentic-spot` (`case-001` 차트 선택 조회, `5/5`, `100%` support coverage) + `ember-payer` (`case-004` `Draft determination`, `payer side, post hoc`, `PASS 7/7`, `5/5` 일치, 2차 패스 오차단 `0`).
5. **Scene 5 — Scoreboard, Spend Disclosure & Attribution (`0:02:13.02–0:02:57.82`):** `Scoreboard` (`11`행) + 마감 수치/출처 카드 (`$0.0708` / `$10` 상한, thinking 토큰 별도 과금 시 베이스라인 `≈ $0.073` / 누적 `$0.1042` 병기; Reused vs New 및 Apache-2.0 / CC BY 4.0 표기).

---

## 4. 프롬프트 / 토큰 트레이스 및 Thinking 토큰 가정 (`docs/TRACE.md`)

- **생성 명령:** `cd build && npm run trace` (`build/scripts/build-trace.ts`, 오프라인 `$0.0000`)
- **생성 파일:** `docs/TRACE.md` 및 `build/results/ember-trace/ember-trace.json`
- **전수 집계:** 총 **`8`런 / `68`레코드**, `100%` **`muse-ember-1.0`** (`https://api.meta.ai`), 최대 단일 요청 입력 토큰 **`8,165`** (200K 3× 과금 임계치 미달).
  - 총 입력 토큰: `163,085` uncached + `94,908` cached (`cacheWrite 0`)
  - 총 출력 토큰: `108,124` (이 중 `thinkingTokens`: `66,993`)
- **Thinking 토큰 미청구 가정 명시:**
  - `build/src/cost.ts`의 `costUsd()`는 `outputTokens`에 thinking 토큰이 이미 포함된다고 가정하여 **`thinkingTokens`에 대해 별도 금액을 추가 청구하지 않습니다** (실제 `68`건 전수에서 `outputTokens >= thinkingTokens` 성립 확인).
  - 만약 과금 시스템이 `thinkingTokens`를 `$0.50/M` 출력 단가로 **별도 청구**한다면:
    - **50케이스 베이스라인 (`ember-baseline`):** `costUsd()` 기준 **`$0.0490`** → thinking 토큰 `48,650`개 별도 청구 시 **`$0.0734` (`≈ $0.073`)** (`+$0.0243`).
    - **Day 1~5 전체 누적 (`68`건):** `costUsd()` 기준 **`$0.0708`** (`$10` 상한의 `0.71%`) → thinking 토큰 `66,993`개 별도 청구 시 **`$0.1042`** (`$10` 상한의 `1.04%`).

---

## 5. `README.md` 최종본 구성

- 상단에 **Ember Negation Gate** 요약 섹션을 추가하고 기존 원저자 논문·벤치마크(`Your procedure is denied`)를 구분선(`---`) 아래 원형 그대로 보존했습니다.
- 명시한 핵심 항목:
  1. **훅 & Day-3 측정표:** `8,602/8,602 vs 0/2,382 → 93.0% (93/100)` held-out 탐지, `2.8% (3/107)` held-out / `1.2% (3/254)` 50케이스 오거부, `100.0% (464/464)` hard, thinking 토큰 비용 주석 (`$0.0490` vs `≈ $0.0734`, 누적 `$0.0708` vs `$0.1042`).
  2. **재사용 vs 신규 작업 분리표:** James H. Rosing의 LITMUS `v1.7` (`litmus.ts` 미수정)·50케이스 합성 셋·`mutate.ts`·기본 하네스/뷰어(**재사용**) vs `muse-ember-1.0` 포팅·`negation-gate.ts v1.1`·계층 분할/봉인 측정(`case-split.ts`, `measure.ts`)·뷰어 `flip negation` 데모·양방향/드라이런 Ember 실행·`TRACE.md`·데모 영상(**신규**).
  3. **출처 및 라이선스 유지:** `LICENSE` (Apache-2.0 코드), `LICENSE-CONTENT.md` (CC BY 4.0 문서·LITMUS 논문 © 2026 James H. Rosing), `CITATION.cff`, 행정용·합성 데이터 전용 고지.
  4. **무결성 테스트 통과:** `tests/figures.test.ts` (`13` figures, `7` tables) 및 `tests/test-count.test.ts` (`309` tests) 모두 통과.

---

## 6. 공개 저장소 위생 점검 및 전체 검증 결과

| 점검 항목 | 명령 / 도구 | 결과 |
|---|---|---|
| GitHub 공개 상태 & 라이선스 | `gh repo view Oplo-Works/ember-negation-gate --json visibility,isPrivate,licenseInfo` | **`PUBLIC` (`isPrivate: false`), `apache-2.0`** |
| 합성 데이터 / PHI 패턴 검사 | `python scripts/phi_check.py` | **`No patient-data patterns found.`** (종료 `0`) |
| `.env` 추적 및 전체 이력 확인 | `git log --all --full-history -- .env` | **빈 출력** (`.env` 커밋 이력 `0`건) |
| 하드코딩 시크릿 패턴 검사 | `git grep -n -E "sk-[A-Za-z0-9]{20}\|ghp_...\|MODEL_API_KEY=. "` | **`SECRET_SCAN_CLEAN`** |
| TypeScript & 단위/통합 테스트 | `cd build && npm run typecheck && npm test` | `tsc --noEmit` `0`, **`tests 309, suites 97, pass 308, fail 0, skipped 1`** |
| Headless Chromium 뷰어 검증 | `cd build && npm run viewer:check` | **콘솔/페이지 에러 `0`, 데스크톱 불변성 `0`px, 390px 폰·Ember 2건 통과** |
| 누적 비용 | `SPEND-LOG.md` | Day 5 **`$0.0000`**, 누적 **`$0.0708`** (잔여 **`$9.9292`** / `$10.00`) |

---

## 7. Git 커밋/푸시 및 제출 대기 상태

- **Day-5 아티팩트 커밋 & 푸시:** `3c9a434` (`README.md`, `SPEND-LOG.md`, `docs/TRACE.md`, `build/package.json`, `build/scripts/build-trace.ts`, `build/results/ember-trace/ember-trace.json`) 및 **`2832418`** (Gemini 3.8 Flash TTS Voice Design `voice_u8xntfvxhr9o` 내레이션 교체: `build/scripts/record-demo.ts`, `assets/video/EMBER-SHOT-LIST.md`, `assets/video/ember-negation-gate-demo.srt`, `assets/video/ember-negation-gate-demo.mp4` — 로컬 전용 `GEMINI.md`, `docs/ember-*.md`, `.env` 미포함).
- **제출 및 유튜브 업로드 대기:** 모든 코드, 측정, 트레이스, README, Gemini 3.8 Flash TTS 3분 데모 영상, 공개 저장소 위생 점검이 완료되었습니다.
  - **YouTube 업로드 및 Cerebral Valley 제출 (`https://cerebralvalley.ai/e/muse-ember-hackathon/hackathon/submit`, 마감: 2026-12-02 21:00 ET, Gemma 최종 선정 18:59 ET 이후 진행)** 은 **사용자 및 검증자(`따까리`)의 명시적 GO 승인 전까지 수행하지 않고 대기**합니다.
