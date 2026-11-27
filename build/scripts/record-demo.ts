// Records and assembles the <= 3-minute 1920x1080 H.264 MP4 demo video
// (`assets/video/ember-negation-gate-demo.mp4`) and SRT captions
// (`assets/video/ember-negation-gate-demo.srt`) from live Playwright Chromium
// sessions over the built viewer plus title/metrics cards, synced with Gemini
// 3.8 Flash TTS (`gemini-3.8-flash-tts`) Voice Design + `speech_metadata.style`
// and encoded with `ffmpeg`.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser } from 'playwright-core';

const TTS_MODEL = 'gemini-3.8-flash-tts';
const VOICE_DESIGN_PROMPT =
  'A warm, friendly woman in her early 30s with a clear American accent, speaking like a documentary narrator — conversational, natural, unhurried, with a smile in her voice.';
const SPEECH_STYLE =
  'Read aloud in a warm, friendly tone, like a knowledgeable friend explaining something interesting. Natural pacing, clear articulation, conversational — not a news anchor, not a commercial.';

const here = dirname(fileURLToPath(import.meta.url));
const buildDir = join(here, '..');
const repoRoot = join(buildDir, '..');
const viewerDir = join(buildDir, 'viewer');
const videoOutDir = join(repoRoot, 'assets', 'video');

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
};

function startViewerServer(rootDir: string): Promise<{ server: Server; base: string }> {
  const root = resolve(rootDir);
  const server = createServer((req, res) => {
    const rawPath = (req.url ?? '/').split('?')[0] ?? '/';
    const rel = decodeURIComponent(rawPath === '/' ? '/index.html' : rawPath).replace(/^\/+/, '');
    const target = resolve(root, rel);
    if (!target.startsWith(root) || !existsSync(target) || statSync(target).isDirectory()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[extname(target).toLowerCase()] ?? 'application/octet-stream' });
    res.end(readFileSync(target));
  });
  return new Promise((ok, err) => {
    server.once('error', err);
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as AddressInfo).port;
      ok({ server, base: `http://127.0.0.1:${port}/` });
    });
  });
}

function findChromiumExecutable(): string | undefined {
  const defaultPath = chromium.executablePath();
  if (defaultPath && existsSync(defaultPath)) return defaultPath;
  const localAppData = process.env['LOCALAPPDATA'];
  if (!localAppData) return undefined;
  const cacheDir = join(localAppData, 'ms-playwright');
  if (!existsSync(cacheDir)) return undefined;
  for (const d of readdirSync(cacheDir).sort().reverse()) {
    if (d.startsWith('chromium-')) {
      const exe = join(cacheDir, d, 'chrome-win64', 'chrome.exe');
      if (existsSync(exe)) return exe;
      const exe32 = join(cacheDir, d, 'chrome-win', 'chrome.exe');
      if (existsSync(exe32)) return exe32;
    }
  }
  return undefined;
}

function findTool(cmd: string): string {
  try {
    execFileSync(cmd, ['-version'], { stdio: 'ignore' });
    return cmd;
  } catch {
    const wingetDir = join(
      process.env['LOCALAPPDATA'] ?? '',
      'Microsoft',
      'WinGet',
      'Packages',
      'Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe',
      'ffmpeg-8.1.2-full_build',
      'bin',
      `${cmd}.exe`,
    );
    if (existsSync(wingetDir)) return wingetDir;
    throw new Error(`Required tool not found on PATH: ${cmd}`);
  }
}

function mediaDurationSec(ffprobe: string, file: string): number {
  const out = execFileSync(
    ffprobe,
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', file],
    { encoding: 'utf8' },
  ).trim();
  const v = Number(out);
  if (!Number.isFinite(v) || v <= 0) throw new Error(`Bad duration from ffprobe on ${file}: ${out}`);
  return v;
}

interface GeminiKeyEntry {
  name: string;
  key: string;
}

function loadGeminiKeyPool(): GeminiKeyEntry[] {
  const names = ['GEMINI_API_KEY', ...Array.from({ length: 9 }, (_, i) => `GEMINI_API_KEY_${i + 2}`)];
  const pool: GeminiKeyEntry[] = [];
  for (const name of names) {
    const val = process.env[name]?.trim();
    if (val) pool.push({ name, key: val });
  }
  if (pool.length === 0) {
    throw new Error('No GEMINI_API_KEY* found in environment (load ../.env via --env-file=../.env)');
  }
  return pool;
}

const ROTATE_HTTP_STATUS = new Set([401, 402, 403, 429, 500, 502, 503, 504]);

class GeminiTtsRotator {
  private readonly pool: GeminiKeyEntry[];
  private readonly ffmpeg: string;
  private idx = 0;
  private readonly voiceIds = new Map<number, string>();
  readonly usedVoices: { keyName: string; voiceId: string }[] = [];

  constructor(pool: GeminiKeyEntry[], ffmpeg: string) {
    this.pool = pool;
    this.ffmpeg = ffmpeg;
    if (pool[0]?.name === 'GEMINI_API_KEY') {
      const seedVoice = process.env['EMBER_DEMO_VOICE_ID']?.trim() || 'voice_u8xntfvxhr9o';
      this.voiceIds.set(0, seedVoice);
      this.usedVoices.push({ keyName: pool[0].name, voiceId: seedVoice });
    }
  }

  private async ensureVoice(i: number): Promise<string> {
    const cached = this.voiceIds.get(i);
    if (cached) return cached;
    const entry = this.pool[i]!;
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/voices', {
      method: 'POST',
      headers: { 'x-goog-api-key': entry.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        store: true,
        voice: {
          model: TTS_MODEL,
          type: 'prompted',
          display_name: 'Ember Documentary Narrator',
          gender: 'female',
          language_code: 'en-US',
          prompted: { input: VOICE_DESIGN_PROMPT },
        },
      }),
    });
    const text = await res.text();
    if (!res.ok) {
      const err = new Error(`Voices HTTP ${res.status} (${entry.name}): ${text.slice(0, 240)}`) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }
    const json = JSON.parse(text) as { id?: string; voice?: { id?: string } };
    const id = json.id ?? json.voice?.id;
    if (!id) throw new Error(`Voices API returned no voice id (${entry.name})`);
    this.voiceIds.set(i, id);
    this.usedVoices.push({ keyName: entry.name, voiceId: id });
    console.error(`[tts] Voice Design created on ${entry.name}: ${id}`);
    return id;
  }

  async synthesize(text: string, outWav: string): Promise<void> {
    const errors: string[] = [];
    for (let attempt = 0; attempt < this.pool.length; attempt++) {
      const i = this.idx % this.pool.length;
      const entry = this.pool[i]!;
      try {
        const voiceId = await this.ensureVoice(i);
        const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
          method: 'POST',
          headers: { 'x-goog-api-key': entry.key, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: TTS_MODEL,
            input: [
              {
                type: 'user_input',
                content: [
                  {
                    type: 'text',
                    text,
                    annotations: [{ type: 'speech_metadata', style: SPEECH_STYLE }],
                  },
                ],
              },
            ],
            response_format: { type: 'audio' },
            generation_config: { speech_config: [{ voice: voiceId }] },
          }),
        });
        const bodyText = await res.text();
        if (!res.ok) {
          if (res.status === 400 || res.status === 404) {
            this.voiceIds.delete(i);
          }
          const err = new Error(`Interactions HTTP ${res.status} (${entry.name}): ${bodyText.slice(0, 240)}`) as Error & { status?: number };
          err.status = res.status;
          throw err;
        }
        const json = JSON.parse(bodyText) as {
          output_audio?: { data?: string; mime_type?: string };
          outputs?: { type?: string; data?: string; mime_type?: string }[];
          steps?: { type?: string; content?: { type?: string; data?: string; mime_type?: string }[] }[];
        };
        const audioItem =
          (json.steps ?? [])
            .filter(s => s.type === 'model_output')
            .flatMap(s => s.content ?? [])
            .filter(c => c.type === 'audio' && c.data)
            .pop() ??
          (json.outputs ?? []).filter(o => o.type === 'audio' && o.data).pop() ??
          (json.output_audio?.data ? json.output_audio : undefined);
        if (!audioItem?.data) {
          throw new Error(`No audio data returned by ${TTS_MODEL} (${entry.name})`);
        }
        const buf = Buffer.from(audioItem.data, 'base64');
        if (buf.subarray(0, 4).toString('ascii') === 'RIFF') {
          writeFileSync(outWav, buf);
        } else {
          const rawPcm = outWav.replace(/\.wav$/i, '.pcm');
          writeFileSync(rawPcm, buf);
          execFileSync(this.ffmpeg, ['-y', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', rawPcm, outWav], { stdio: 'pipe' });
        }
        if (statSync(outWav).size < 1000) throw new Error(`Audio output too small (${statSync(outWav).size} bytes)`);
        return;
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        const status = (e as { status?: number }).status;
        errors.push(msg);
        if (status !== undefined && ROTATE_HTTP_STATUS.has(status) && attempt + 1 < this.pool.length) {
          console.error(`[tts] ${entry.name} failed (${status}); rotating to next key...`);
          this.idx = (i + 1) % this.pool.length;
          continue;
        }
        if (attempt + 1 < this.pool.length && /fetch failed|timeout|ECONN/i.test(msg)) {
          console.error(`[tts] ${entry.name} network error; rotating to next key...`);
          this.idx = (i + 1) % this.pool.length;
          continue;
        }
        throw new Error(`Gemini TTS failed on ${entry.name}: ${errors.join(' | ')}`);
      }
    }
    throw new Error(`All ${this.pool.length} Gemini API keys exhausted: ${errors.join(' | ')}`);
  }
}

function fmtSrtTime(sec: number): string {
  const ms = Math.round(sec * 1000);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const f = ms % 1000;
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(f, 3)}`;
}

interface SceneSpec {
  id: string;
  narration: string;
  run: (browser: Browser, workDir: string, minSec: number) => Promise<string>;
}

const CARD_BASE_CSS = `
  * { box-sizing: border-box; }
  html, body { margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: #14181C; color: #EAEDF1; font-family: "Google Sans Flex", "Segoe UI", system-ui, sans-serif; }
  .wrap { width: 100%; height: 100%; padding: 68px 92px; display: flex; flex-direction: column; justify-content: space-between; }
  .eyebrow { font-family: "JetBrains Mono", Consolas, monospace; font-size: 20px; color: #97A1AB; letter-spacing: 0.04em; text-transform: uppercase; }
  h1 { margin: 14px 0 0; font-size: 62px; font-weight: 500; letter-spacing: -0.02em; color: #FAFBFC; line-height: 1.08; }
  .sub { margin: 16px 0 0; font-size: 27px; color: #CDD3D9; max-width: 1520px; line-height: 1.4; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 36px; margin-top: 28px; }
  .card { background: #1B2026; border: 1px solid #2D3338; border-radius: 10px; padding: 34px 38px; }
  .card.warn { border-color: #C95B48; }
  .card.pass { border-color: #4A9E78; }
  .big { font-family: "JetBrains Mono", Consolas, monospace; font-size: 72px; font-weight: 600; line-height: 1.05; }
  .big.green { color: #7FD1A8; }
  .big.red { color: #EE8877; }
  .lbl { font-size: 24px; color: #CDD3D9; margin-top: 12px; line-height: 1.35; }
  .mono { font-family: "JetBrains Mono", Consolas, monospace; }
  .example { margin-top: 26px; background: #1B2026; border: 1px solid #39424C; border-radius: 10px; padding: 26px 34px; font-size: 25px; line-height: 1.5; }
  .strike { color: #EE8877; text-decoration: line-through; }
  .hl { background: rgba(238, 136, 119, 0.2); border-bottom: 2px solid #EE8877; padding: 2px 6px; color: #FAFBFC; font-weight: 600; }
  .badge { display: inline-block; padding: 4px 12px; border-radius: 6px; font-family: "JetBrains Mono", Consolas, monospace; font-size: 19px; font-weight: 600; }
  .badge.ok { background: rgba(127, 209, 168, 0.16); color: #7FD1A8; }
  .badge.bad { background: rgba(238, 136, 119, 0.18); color: #EE8877; }
  .foot { font-family: "JetBrains Mono", Consolas, monospace; font-size: 19px; color: #97A1AB; display: flex; justify-content: space-between; border-top: 1px solid #272E36; padding-top: 20px; }
`;

async function recordHtmlScene(browser: Browser, workDir: string, name: string, html: string, minSec: number): Promise<string> {
  const htmlPath = join(workDir, `${name}.html`);
  writeFileSync(htmlPath, html);
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir: workDir, size: { width: 1920, height: 1080 } } });
  const page = await ctx.newPage();
  await page.goto(`file:///${htmlPath.replace(/\\/g, '/')}`, { waitUntil: 'load' });
  await page.waitForTimeout(Math.ceil((minSec + 2.5) * 1000));
  const video = page.video()!;
  await page.close();
  await ctx.close();
  return await video.path();
}

function sha256Upper(file: string): string {
  return createHash('sha256').update(readFileSync(file)).digest('hex').toUpperCase();
}

async function main(): Promise<void> {
  const ffmpeg = findTool('ffmpeg');
  const ffprobe = findTool('ffprobe');
  mkdirSync(videoOutDir, { recursive: true });
  const workDir = join(tmpdir(), `ember-demo-rec-${Date.now()}`);
  mkdirSync(workDir, { recursive: true });

  const manifest = JSON.parse(readFileSync(join(viewerDir, 'data', 'index.json'), 'utf8')) as {
    results: { file: string; group?: string; tag?: string; side?: string; model: string }[];
  };
  const dryRunFile = manifest.results.find(m => m.group === 'ember' && m.tag === 'dry run')?.file;
  const agenticFile = manifest.results.find(m => m.group === 'ember' && m.tag === 'agentic spot')?.file;
  const payerFile = manifest.results.find(m => m.model === 'muse-ember-1.0' && m.side === 'payer')?.file;
  if (!dryRunFile || !agenticFile || !payerFile) {
    throw new Error(`Missing required Ember run files in viewer manifest (dryRun=${dryRunFile}, agentic=${agenticFile}, payer=${payerFile})`);
  }

  const { server, base } = await startViewerServer(viewerDir);
  const exe = findChromiumExecutable();
  const browser = await chromium.launch({ headless: true, ...(exe ? { executablePath: exe } : {}) });

  try {
    const scenes: SceneSpec[] = [
      {
        id: '01-hook',
        narration:
          'Ember Negation Gate forks James Rosing\'s Apache-2.0 LITMUS benchmark, ports it to Muse Ember, and adds a new deterministic second pass. LITMUS v1.7 caught 8,602 of 8,602 hard fabrications, yet 0 of 2,382 negation and pronoun flips. Drop one word "not", and it passes. Our second pass catches 93 of 100 held-out injected corruptions — moving soft detection from 0 to 88 to 93 percent — at 2.8 percent sentence or 2 of 10 draft held-out false rejections, sending blocked drafts to physician review.',
        run: async (br, dir, minSec) => {
          const html = `<!doctype html><html><head><meta charset="utf-8"><style>${CARD_BASE_CSS}</style></head><body><div class="wrap">
            <div>
              <div class="eyebrow">Ember Negation Gate · Muse Ember (muse-ember-1.0) · Apache-2.0 Fork of LITMUS v1.7</div>
              <h1>The Missing "Not": Moving Soft Detection from 0% to 88–93%</h1>
              <p class="sub">Ember generates drafts; deterministic LITMUS v1.7 + Second Pass v1.1 (877 lines) only verify and route blocked packets to human physician review.</p>
              <div class="grid2">
                <div class="card warn">
                  <div class="big red">8,602 / 8,602 <span style="font-size:36px;color:#97A1AB">vs</span> 0 / 2,382</div>
                  <div class="lbl">Reused LITMUS v1.7: 100% hard token corruptions caught, <b>0% soft negation &amp; pronoun flips</b> caught.</div>
                </div>
                <div class="card pass">
                  <div class="big green">93 / 100 <span style="font-size:34px;color:#CDD3D9">(93.0% held-out)</span></div>
                  <div class="lbl">Soft false rej.: <b>2.8%</b> sent. / <b>20.0% (2/10)</b> drafts held-out · <b>1.2% / 7.4% (2/27)</b> all-50 (<i>incl. 25 tuning @ 0/147</i>) · <b>23.2% (26/112)</b> large-N.<br><span class="mono" style="font-size:18px;color:#97A1AB">Misses: 7/100 held-out soft · 76/78 collision (out of scope by design)</span></div>
                </div>
              </div>
              <div class="example">
                <div><span class="badge ok">Chart (note-009)</span> &nbsp;"Home health <span class="hl">could not provide</span> twice daily transfer assistance..."</div>
                <div style="margin-top:12px"><span class="badge bad">Dropped "not"</span> &nbsp;"Home health <span class="hl">could provide</span>..." &nbsp;→&nbsp; LITMUS v1.7: <span class="badge ok">✓ verified</span> &nbsp;·&nbsp; Second pass v1.1: <span class="badge bad">⚠ blocked → physician review</span></div>
              </div>
            </div>
            <div class="foot"><span>Reused: James H. Rosing / LITMUS v1.7 (Apache-2.0) · New: Ember port + negation-gate.ts (877 lines) + 27 tests</span><span>Synthetic Data Only · Draft &amp; Verify</span></div>
          </div></body></html>`;
          return recordHtmlScene(br, dir, '01-hook', html, minSec);
        },
      },
      {
        id: '02-fix-live',
        narration:
          'Here is a live Muse Ember dry run on synthetic case-001, HIPPS code KDOB1. Ember generates the draft; both gates verify every sentence. Now watch sentence 2: home health could not provide. One click drops "not". LITMUS v1.7 still stamps verified because the quote and numbers remain in the chart. Immediately, second pass v1.1 highlights the flip in red, blocks the packet with negation-dropped for physician review, and clears only when restored.',
        run: async (br, dir, minSec) => {
          const ctx = await br.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir, size: { width: 1920, height: 1080 } } });
          const page = await ctx.newPage();
          await page.goto(`${base}#file=${encodeURIComponent(dryRunFile)}&case=case-001&step=end`, { waitUntil: 'load' });
          await page.waitForSelector('#verdict[data-verdict="pass"]', { timeout: 10_000 });
          await page.evaluate(() => (window as unknown as { ypid: { spotlight: (n: string | null) => boolean } }).ypid.spotlight('context'));
          await page.waitForTimeout(3000);
          await page.evaluate(() => (window as unknown as { ypid: { spotlight: (n: string | null) => boolean } }).ypid.spotlight(null));
          await page.waitForTimeout(1500);

          const s2 = page.locator('li.sentence').nth(2);
          await s2.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
          await s2.locator('button.edit').click();
          await page.waitForTimeout(2500);

          await s2.locator('button.flip-demo').click();
          await page.waitForSelector('li.sentence[data-second-pass="flagged"]');
          await s2.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
          // Hold completely steady so both LITMUS ✓ verified and Second pass ⚠ blocked are legible at normal playback speed.
          const flipHoldMs = Math.max(12_000, Math.round((minSec - 12.0) * 1000));
          await page.waitForTimeout(flipHoldMs);

          await s2.getByRole('button', { name: 'restore' }).click();
          await page.waitForTimeout(7500);
          const video = page.video()!;
          await page.close();
          await ctx.close();
          return await video.path();
        },
      },
      {
        id: '03-packet-phone',
        narration:
          'When every sentence verifies under both gates, the viewer compiles a single-page unsigned appeal packet with numbered chart footnotes, LITMUS v1.7 and second pass v1.1 stamps, an input hash, and a blank signature line for the physician. It also formats cleanly on a 390-pixel phone viewport with zero horizontal overflow and zero desktop layout drift.',
        run: async (br, dir, minSec) => {
          const phoneCtx = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
          const phonePage = await phoneCtx.newPage();
          await phonePage.goto(`${base}#file=${encodeURIComponent(dryRunFile)}&case=case-001`, { waitUntil: 'load' });
          await phonePage.waitForSelector('#writ:not([hidden])', { timeout: 10_000 });
          await phonePage.waitForTimeout(400);
          const phoneShot = join(dir, 'phone-writ.png');
          await phonePage.screenshot({ path: phoneShot, fullPage: false });
          await phoneCtx.close();

          const deskCtx = await br.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir, size: { width: 1920, height: 1080 } } });
          const page = await deskCtx.newPage();
          await page.goto(`${base}#file=${encodeURIComponent(dryRunFile)}&case=case-001&step=end`, { waitUntil: 'load' });
          await page.waitForSelector('.writ-open', { timeout: 10_000 });
          await page.locator('.writ-open').click();
          await page.waitForSelector('#writ:not([hidden])');
          await page.waitForTimeout(3500);
          await page.locator('#writ-signature').scrollIntoViewIfNeeded();
          await page.waitForTimeout(4500);

          const phoneB64 = readFileSync(phoneShot).toString('base64');
          const splitHtml = `<!doctype html><html><head><meta charset="utf-8"><style>${CARD_BASE_CSS}</style></head><body><div class="wrap" style="padding:48px 92px">
            <div class="eyebrow">One-Page Appeal Packet · Desktop Writ + 390px Mobile Shell</div>
            <div style="display:grid;grid-template-columns:1.15fr 0.85fr;gap:48px;align-items:center;margin-top:16px">
              <div>
                <h1 style="font-size:48px">Verified Unsigned Draft, Ready for Physician Signature</h1>
                <div class="card pass" style="margin-top:24px;padding:26px 30px">
                  <div style="font-size:24px;color:#FAFBFC;font-weight:600">Every sentence footnoted &amp; hashed</div>
                  <div class="lbl" style="font-size:21px">• <span class="mono">DRAFT, unsigned, not sent</span> band on top<br>• Verified by <b>LITMUS v1.7</b> + <b>Second pass v1.1</b><br>• <span class="mono">viewer:check</span>: 0 px desktop invariance change<br>• <span class="mono">390×844</span> phone shell: zero horizontal overflow</div>
                </div>
              </div>
              <div style="display:flex;justify-content:center">
                <img src="data:image/png;base64,${phoneB64}" style="height:820px;border-radius:24px;border:4px solid #39424C;box-shadow:0 20px 60px rgba(0,0,0,0.5)">
              </div>
            </div>
            <div class="foot"><span>Packet saved at build/results/ember-dryrun/case-001-appeal-packet.txt</span><span>Re: HIPPS KDOB1 · CARC 50 · SYN-001</span></div>
          </div></body></html>`;
          const splitPath = join(dir, '03b-phone.html');
          writeFileSync(splitPath, splitHtml);
          await page.goto(`file:///${splitPath.replace(/\\/g, '/')}`, { waitUntil: 'load' });
          await page.waitForTimeout(Math.max(5500, Math.ceil((minSec - 6.0) * 1000)));
          const video = page.video()!;
          await page.close();
          await deskCtx.close();
          return await video.path();
        },
      },
      {
        id: '04-agentic-payer',
        narration:
          'Muse Ember also reads charts agentically across two turns per case with 5 of 5 agreement and 100 percent support coverage, and runs symmetrically from the payer side with 5 of 5 agreement and zero false blocks. The submitted runtime calls Muse Ember only; upstream Spark and Wonder files remain offline references.',
        run: async (br, dir, minSec) => {
          const ctx = await br.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir, size: { width: 1920, height: 1080 } } });
          const page = await ctx.newPage();
          await page.goto(`${base}#file=${encodeURIComponent(agenticFile)}&case=case-001&step=1`, { waitUntil: 'load' });
          await page.waitForSelector('#entries .entry', { timeout: 10_000 });
          for (let s = 0; s < 5; s++) {
            await page.waitForTimeout(650);
            await page.keyboard.press('ArrowRight');
          }
          await page.keyboard.press('End');
          await page.waitForSelector('#verdict[data-verdict="pass"]', { timeout: 10_000 });
          await page.waitForTimeout(3500);

          await page.goto(`${base}#file=${encodeURIComponent(payerFile)}&case=case-004&step=end`, { waitUntil: 'load' });
          await page.waitForSelector('#verdict[data-verdict="pass"]', { timeout: 10_000 });
          await page.evaluate(() => (window as unknown as { ypid: { spotlight: (n: string | null) => boolean } }).ypid.spotlight('draft'));
          await page.waitForTimeout(Math.max(4500, Math.ceil((minSec - 5.5) * 1000)));
          const video = page.video()!;
          await page.close();
          await ctx.close();
          return await video.path();
        },
      },
      {
        id: '05-numbers-attribution',
        narration:
          'Final numbers: 93 of 100 held-out soft corruptions caught, 7 missed, and 76 of 78 collision corruptions missed; 464 of 464 hard classes caught. Draft-level false rejections are 2 of 10 held-out, 2 of 27 all-50 including 25 tuning cases at zero, and 26 of 112 large-N; offline baseline combined agreement is 45 of 50. Total spend across 73 requests is 7.1 cents, or 10.4 cents with separate thinking billing. Reused LITMUS is Apache-2.0 and CC BY 4.0 by James Rosing.',
        run: async (br, dir, minSec) => {
          const ctx = await br.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir, size: { width: 1920, height: 1080 } } });
          const page = await ctx.newPage();
          await page.goto(`${base}#view=board`, { waitUntil: 'load' });
          await page.keyboard.press('s');
          await page.waitForSelector('#board-table tr', { timeout: 10_000 });
          await page.waitForTimeout(5500);

          const html = `<!doctype html><html><head><meta charset="utf-8"><style>${CARD_BASE_CSS}</style></head><body><div class="wrap">
            <div>
              <div class="eyebrow">Measured Summary &amp; Attribution · Oplo-Works/ember-negation-gate</div>
              <h1>Ember Negation Gate: Measured Numbers &amp; Open Attribution</h1>
              <div class="grid2" style="grid-template-columns:repeat(3,1fr);gap:24px;margin-top:22px">
                <div class="card pass" style="padding:24px 26px">
                  <div class="big green" style="font-size:48px">93.0% <span style="font-size:24px;color:#CDD3D9">(93/100)</span></div>
                  <div class="lbl" style="font-size:19px">Held-out soft detection (88.4% large-N)<br>Misses: <b>7/100</b> soft · <b>76/78</b> collision<br><span class="mono" style="font-size:16px;color:#97A1AB">Hard classes: 464/464 (100.0%)</span></div>
                </div>
                <div class="card pass" style="padding:24px 26px">
                  <div class="big" style="font-size:48px;color:#FAFBFC">2/10 · 2/27 · 26/112</div>
                  <div class="lbl" style="font-size:19px">Draft false rej. (2.8% / 1.2% / 3.5% sent.)<br>All-50 incl. 25 tuning (0/147); <b>45/50</b> combined<br><span class="mono" style="font-size:16px;color:#97A1AB">Blocked packets → physician review</span></div>
                </div>
                <div class="card" style="padding:24px 26px">
                  <div class="big" style="font-size:48px;color:#7FD1A8">$0.0708</div>
                  <div class="lbl" style="font-size:19px">73 API requests (68 records) vs $10 cap<br>Baseline $0.0490 (≈ $0.073 w/ think)<br><span class="mono" style="font-size:16px;color:#97A1AB">Cumulative +think upper bound: $0.1042</span></div>
                </div>
              </div>
              <div class="grid2" style="margin-top:20px;gap:24px">
                <div class="card" style="padding:22px 28px">
                  <div class="eyebrow" style="color:#B6C6E0">Reused (Upstream)</div>
                  <div class="lbl" style="font-size:19px;margin-top:8px">James H. Rosing — <b>Your procedure is denied</b> &amp; LITMUS v1.7 (unmodified), 50 synthetic cases, mutate harness, base viewer.<br><span class="mono" style="font-size:16px;color:#97A1AB">Apache-2.0 §4(b) notices on modified files · CC BY 4.0 content</span></div>
                </div>
                <div class="card" style="padding:22px 28px;border-color:#7FD1A8">
                  <div class="eyebrow" style="color:#7FD1A8">New Contribution (muse-ember-1.0 only)</div>
                  <div class="lbl" style="font-size:19px;margin-top:8px">Ember port, <b>negation-gate.ts</b> (877 lines), <b>27</b> new tests (309 total), <code>case-split.ts</code>, <code>measure.ts</code>, <code>build-trace.ts</code>, viewer <code>gatecheck</code>, 5 Ember run sets.</div>
                </div>
              </div>
            </div>
            <div class="foot"><span>github.com/Oplo-Works/ember-negation-gate</span><span>Synthetic Data Only · Draft &amp; Verify · Physician Reviews Blocked Packets</span></div>
          </div></body></html>`;
          const closePath = join(dir, '05-close.html');
          writeFileSync(closePath, html);
          await page.goto(`file:///${closePath.replace(/\\/g, '/')}`, { waitUntil: 'load' });
          await page.waitForTimeout(Math.max(8500, Math.ceil((minSec - 3.5) * 1000)));
          const video = page.video()!;
          await page.close();
          await ctx.close();
          return await video.path();
        },
      },
    ];

    const tts = new GeminiTtsRotator(loadGeminiKeyPool(), ffmpeg);
    const wavs: string[] = [];
    const audioDurs: number[] = [];
    for (const sc of scenes) {
      const wav = join(workDir, `${sc.id}.wav`);
      console.error(`[${sc.id}] synthesizing ${TTS_MODEL} narration...`);
      await tts.synthesize(sc.narration, wav);
      const dur = mediaDurationSec(ffprobe, wav);
      wavs.push(wav);
      audioDurs.push(dur);
      console.error(`[${sc.id}] audio=${dur.toFixed(2)}s`);
    }

    const totalAudio = audioDurs.reduce((a, b) => a + b, 0);
    if (totalAudio > 179.0) {
      throw new Error(`Synthesized narration alone exceeds 179s (${totalAudio.toFixed(2)}s): [${audioDurs.map(d => d.toFixed(2)).join(', ')}]`);
    }
    const padSec = Math.min(0.6, Math.max(0.15, (178.5 - totalAudio) / scenes.length));
    console.error(`[tts] total audio=${totalAudio.toFixed(2)}s, padSec=${padSec.toFixed(2)}s, voices=${JSON.stringify(tts.usedVoices)}`);

    const segmentFiles: string[] = [];
    const srtLines: string[] = [];
    const sceneSlots: { id: string; start: string; end: string; audioSec: number; actualSegSec: number }[] = [];
    let cursorSec = 0;

    for (let i = 0; i < scenes.length; i++) {
      const sc = scenes[i]!;
      const wav = wavs[i]!;
      const audioSec = audioDurs[i]!;
      const segSec = audioSec + padSec;

      console.error(`[${sc.id}] recording Chromium scene (audio=${audioSec.toFixed(2)}s, seg=${segSec.toFixed(2)}s)...`);
      const rawWebm = await sc.run(browser, workDir, segSec);
      const rawVidSec = mediaDurationSec(ffprobe, rawWebm);
      const skipStart = rawVidSec > segSec + 0.5 ? 0.35 : 0;
      if (rawVidSec - skipStart < segSec) {
        console.error(`[${sc.id}] warn: rawVidSec=${rawVidSec.toFixed(2)}s < skipStart+segSec (${(skipStart + segSec).toFixed(2)}s)`);
      }

      const mp4Seg = join(workDir, `${sc.id}.mp4`);
      execFileSync(
        ffmpeg,
        [
          '-y',
          '-ss',
          skipStart.toFixed(2),
          '-i',
          rawWebm,
          '-i',
          wav,
          '-t',
          segSec.toFixed(3),
          '-vf',
          'scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,fps=30,format=yuv420p',
          '-af',
          `apad=pad_dur=${padSec.toFixed(3)}`,
          '-c:v',
          'libx264',
          '-preset',
          'medium',
          '-crf',
          '21',
          '-c:a',
          'aac',
          '-b:a',
          '128k',
          '-ar',
          '48000',
          '-ac',
          '2',
          mp4Seg,
        ],
        { stdio: 'pipe' },
      );

      const actualSegSec = mediaDurationSec(ffprobe, mp4Seg);
      const cueStart = cursorSec;
      const cueEnd = Math.min(cursorSec + audioSec, cursorSec + actualSegSec - 0.05);
      const startStr = fmtSrtTime(cueStart);
      const endStr = fmtSrtTime(cueEnd);
      segmentFiles.push(mp4Seg);
      srtLines.push(String(i + 1), `${startStr} --> ${endStr}`, sc.narration, '');
      sceneSlots.push({ id: sc.id, start: startStr, end: endStr, audioSec, actualSegSec });
      cursorSec += actualSegSec;
    }

    const concatTxt = join(workDir, 'concat.txt');
    writeFileSync(concatTxt, segmentFiles.map(f => `file '${f.replace(/\\/g, '/')}'`).join('\n'));
    const finalMp4 = join(videoOutDir, 'ember-negation-gate-demo.mp4');
    execFileSync(
      ffmpeg,
      ['-y', '-f', 'concat', '-safe', '0', '-i', concatTxt, '-c:v', 'libx264', '-preset', 'medium', '-crf', '24', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', finalMp4],
      { stdio: 'pipe' },
    );

    const srtFile = join(videoOutDir, 'ember-negation-gate-demo.srt');
    writeFileSync(srtFile, srtLines.join('\n'));

    const finalDur = mediaDurationSec(ffprobe, finalMp4);
    const sizeBytes = statSync(finalMp4).size;
    const sizeMb = sizeBytes / (1024 * 1024);
    if (finalDur > 180) throw new Error(`Demo video exceeds 180s limit: ${finalDur.toFixed(2)}s`);
    if (cursorSec > finalDur + 0.25) {
      throw new Error(`SRT timeline (${cursorSec.toFixed(3)}s) exceeds final MP4 duration (${finalDur.toFixed(3)}s)`);
    }
    const meta = {
      mp4DurSec: Number(finalDur.toFixed(2)),
      sizeBytes,
      sizeMb: Number(sizeMb.toFixed(2)),
      mp4Sha256: sha256Upper(finalMp4),
      srtSha256: sha256Upper(srtFile),
      voices: tts.usedVoices,
      sceneSlots,
    };
    console.log(`demo written: ${finalMp4} (${finalDur.toFixed(2)}s, ${sizeMb.toFixed(2)} MB); srt: ${srtFile}`);
    console.log(`DEMO_META=${JSON.stringify(meta)}`);
  } finally {
    await browser.close();
    await new Promise<void>(r => server.close(() => r()));
    rmSync(workDir, { recursive: true, force: true });
  }
}

main().catch(e => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
