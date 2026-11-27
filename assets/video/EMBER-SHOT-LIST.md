# Shot List — Ember Negation Gate 3-Minute Demo Video

- **Output file:** `assets/video/ember-negation-gate-demo.mp4` (`1920x1080`, `h264` + `aac`, `<= 180s`)
- **Subtitles:** `assets/video/ember-negation-gate-demo.srt`
- **Generator:** `build/scripts/record-demo.ts` (headless Playwright Chromium over `build/viewer/` + `edge-tts` `en-US-AndrewNeural` + `ffmpeg`)

| Scene | Approx. Slot | Visual Source | Spoken Hook / Content (All Numbers Sourced) |
|---|---|---|---|
| 1. Hook ("the-missing-not") | 0:00 – 0:24 | Custom 1920×1080 title & blind-spot card | LITMUS v1.7 catches `8,602/8,602` hard fabrications and `0/2,382` negation or pronoun flips. Dropping `"not"` in `"home health could not provide"` keeps every quote verified. Day-3 held-out measurement: **`93.0%`** soft detection, **`2.8%`** held-out / **`1.2%`** 50-case false rejections. |
| 2. Live Fix (`case-001` Ember) | 0:24 – 1:10 | Built viewer `#file=<ember-dryrun>&case=case-001&step=end` | `HIPPS KDOB1` on `muse-ember-1.0` (`PASS 9/9`, `litmus v1.7` + `second-pass v1.1`). Open Sentence 2 (`"home health could not provide"`), click `test the gate`, click `flip negation` → LITMUS says `✓ verified`, Second pass blocks with `negation-dropped` & red highlight, 3-stage flow strip; click `restore` → `✓ verified`. |
| 3. Appeal Packet & Phone Shell | 1:10 – 1:38 | Viewer `the writ` (`case-001`) + real `390×844` phone render | Physician-ready unsigned appeal packet (`DRAFT, unsigned, not sent`), 9 footnotes, `LITMUS gate v1.7 and negation/pronoun second pass v1.1`, blank MD signature line, plus `390×844` mobile layout (`0` desktop invariance pixel diff, `0` horizontal overflow). |
| 4. Agentic & Bidirectional Payer | 1:38 – 2:06 | Viewer `#file=<agentic-spot>&case=case-001` then `#file=<ember-payer>&case=case-004&step=end` | `muse-ember-1.0` agentic tool calls (`5/5` agreement, `100%` support coverage) followed by bidirectional payer determination (`case-004` near-miss, `Draft determination`, `payer side`, `5/5` agreement, `0` second-pass false blocks). |
| 5. Scoreboard, Cost & Attribution | 2:06 – 2:38 | Viewer `#view=board` + closing metrics & attribution card | Scoreboard (`11` rows), `93.0%` held-out soft detection, `2.8%` / `1.2%` false rejections, `100.0%` hard classes (`464/464`), `$0.0708` cumulative spend (`≈ $0.073` baseline / `$0.104` cumulative upper bound if thinking tokens billed separately), Reused (James H. Rosing / LITMUS, Apache-2.0 & CC BY 4.0) vs New (`muse-ember-1.0` port + `negation-gate.ts v1.1` + sealed measurement). |
