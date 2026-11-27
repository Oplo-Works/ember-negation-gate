// Records and assembles the <= 3-minute 1920x1080 H.264 MP4 demo video
// (`assets/video/ember-negation-gate-demo.mp4`) and SRT captions
// (`assets/video/ember-negation-gate-demo.srt`) from live Playwright Chromium
// sessions over the built viewer plus title/metrics cards, synced with neural
// TTS narration (`edge-tts`) and encoded with `ffmpeg`.
import { execFileSync } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser } from 'playwright-core';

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

function synthesizeSpeech(text: string, outFile: string): void {
  try {
    execFileSync(
      'edge-tts',
      ['--voice', 'en-US-AndrewNeural', '--rate', '+7%', '--text', text, '--write-media', outFile],
      { stdio: 'pipe', timeout: 60_000 },
    );
    if (existsSync(outFile) && statSync(outFile).size > 1000) return;
  } catch {
    // Fall through to offline Windows SAPI synthesis if edge-tts is unavailable.
  }
  const wav = outFile.replace(/\.mp3$/i, '.wav');
  const escaped = text.replace(/'/g, "''");
  execFileSync(
    'powershell',
    [
      '-NoProfile',
      '-Command',
      `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Rate = 1; $s.SetOutputToWaveFile('${wav}'); $s.Speak('${escaped}'); $s.Dispose()`,
    ],
    { stdio: 'pipe', timeout: 60_000 },
  );
  const ffmpeg = findTool('ffmpeg');
  execFileSync(ffmpeg, ['-y', '-i', wav, '-c:a', 'libmp3lame', '-b:a', '128k', outFile], { stdio: 'pipe' });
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
  await page.waitForTimeout(Math.ceil((minSec + 1.2) * 1000));
  const video = page.video()!;
  await page.close();
  await ctx.close();
  return await video.path();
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
          'When health insurers deny claims automatically, LITMUS v1.7 blocks fabricated numbers and quotes with zero misses: 8,602 of 8,602 hard corruptions caught. But it caught 0 of 2,382 negation and pronoun flips. Drop one word "not", and LITMUS still passes it. Ember Negation Gate closes that blind spot with a deterministic second pass on Muse Ember: 93.0 percent held-out soft detection, and 2.8 percent held-out, or 1.2 percent across all 50 cases, false rejections.',
        run: async (br, dir, minSec) => {
          const html = `<!doctype html><html><head><meta charset="utf-8"><style>${CARD_BASE_CSS}</style></head><body><div class="wrap">
            <div>
              <div class="eyebrow">Ember Negation Gate · Muse Ember (muse-ember-1.0) · Administrative Appeal Verification</div>
              <h1>The Missing "Not": Closing a 0 / 2,382 Verification Blind Spot</h1>
              <p class="sub">LITMUS v1.7 catches 8,602 / 8,602 hard fabrications — yet passes every dropped negation or swapped pronoun because every quoted token still exists in the chart.</p>
              <div class="grid2">
                <div class="card warn">
                  <div class="big red">8,602 / 8,602 <span style="font-size:38px;color:#97A1AB">vs</span> 0 / 2,382</div>
                  <div class="lbl">Published LITMUS v1.7: 100% of hard token corruptions caught, <b>0% of soft negation &amp; pronoun flips</b> caught.</div>
                </div>
                <div class="card pass">
                  <div class="big green">93.0% <span style="font-size:34px;color:#CDD3D9">detected · 2.8% / 1.2% false rej.</span></div>
                  <div class="lbl">Measured on sealed 25 held-out cases (zero model calls): <b>92.0%</b> negation flips, <b>100.0%</b> pronoun swaps, <b>100.0%</b> hard classes (464/464).</div>
                </div>
              </div>
              <div class="example">
                <div><span class="badge ok">Chart (note-009)</span> &nbsp;"Home health <span class="hl">could not provide</span> twice daily transfer assistance..."</div>
                <div style="margin-top:12px"><span class="badge bad">Dropped "not"</span> &nbsp;"Home health <span class="hl">could provide</span> twice daily transfer assistance..." &nbsp;→&nbsp; LITMUS v1.7: <span class="badge ok">✓ verified</span> &nbsp;·&nbsp; Second pass v1.1: <span class="badge bad">⚠ blocked (negation-dropped)</span></div>
              </div>
            </div>
            <div class="foot"><span>Built on James H. Rosing's Your Procedure Is Denied / LITMUS v1.7 (Apache-2.0)</span><span>Synthetic Data Only · Draft &amp; Verify, Physician Signs</span></div>
          </div></body></html>`;
          return recordHtmlScene(br, dir, '01-hook', html, minSec);
        },
      },
      {
        id: '02-fix-live',
        narration:
          'Here is the end-to-end Ember dry run on case-001, HIPPS code KDOB1. Every sentence passes LITMUS v1.7 and the deterministic second pass v1.1. Now let us test the gate live in the browser on sentence 2: "home health could not provide". One click drops the word "not". LITMUS v1.7 still stamps verified because the quote and numbers remain in the chart. Immediately, the second pass highlights the flipped sentence in red, blocks the packet with "negation-dropped", and waits until we restore the verified draft.',
        run: async (br, dir, minSec) => {
          const ctx = await br.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir, size: { width: 1920, height: 1080 } } });
          const page = await ctx.newPage();
          await page.goto(`${base}#file=${encodeURIComponent(dryRunFile)}&case=case-001&step=end`, { waitUntil: 'load' });
          await page.waitForSelector('#verdict[data-verdict="pass"]', { timeout: 10_000 });
          await page.evaluate(() => (window as unknown as { ypid: { spotlight: (n: string | null) => boolean } }).ypid.spotlight('context'));
          await page.waitForTimeout(3800);
          await page.evaluate(() => (window as unknown as { ypid: { spotlight: (n: string | null) => boolean } }).ypid.spotlight(null));
          await page.waitForTimeout(2000);
          const s2 = page.locator('li.sentence').nth(2);
          await s2.scrollIntoViewIfNeeded();
          await s2.locator('button.edit').click();
          await page.waitForTimeout(3500);
          await s2.locator('button.flip-demo').click();
          await page.waitForSelector('li.sentence[data-second-pass="flagged"]');
          await page.waitForTimeout(10_500);
          await s2.getByRole('button', { name: 'restore' }).click();
          await page.waitForTimeout(Math.max(2500, Math.ceil((minSec - 19.8) * 1000)));
          const video = page.video()!;
          await page.close();
          await ctx.close();
          return await video.path();
        },
      },
      {
        id: '03-packet-phone',
        narration:
          'When every sentence verifies under both gates, the viewer compiles a single-page appeal packet with numbered footnotes linking straight back to the chart, the LITMUS v1.7 and second pass v1.1 stamps, an input hash, and a blank signature line for the physician. It also formats cleanly on a 390-pixel phone viewport with zero horizontal overflow and pixel-for-pixel desktop invariance.',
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
          await page.waitForTimeout(Math.max(5000, Math.ceil((minSec - 8.5) * 1000)));
          const video = page.video()!;
          await page.close();
          await deskCtx.close();
          return await video.path();
        },
      },
      {
        id: '04-agentic-payer',
        narration:
          'Muse Ember also handles agentic chart reading, selective tool calls reaching 5 of 5 agreement and 100 percent support coverage. And the gate works symmetrically from the payer side: on a five-case bidirectional check, Ember passes verified denials where criteria fail and declines to deny supported care — 5 of 5 agreement with zero second-pass false blocks.',
        run: async (br, dir, minSec) => {
          const ctx = await br.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir, size: { width: 1920, height: 1080 } } });
          const page = await ctx.newPage();
          await page.goto(`${base}#file=${encodeURIComponent(agenticFile)}&case=case-001&step=1`, { waitUntil: 'load' });
          await page.waitForSelector('#entries .entry', { timeout: 10_000 });
          for (let s = 0; s < 5; s++) {
            await page.waitForTimeout(700);
            await page.keyboard.press('ArrowRight');
          }
          await page.keyboard.press('End');
          await page.waitForSelector('#verdict[data-verdict="pass"]', { timeout: 10_000 });
          await page.waitForTimeout(3500);

          await page.goto(`${base}#file=${encodeURIComponent(payerFile)}&case=case-004&step=end`, { waitUntil: 'load' });
          await page.waitForSelector('#verdict[data-verdict="pass"]', { timeout: 10_000 });
          await page.evaluate(() => (window as unknown as { ypid: { spotlight: (n: string | null) => boolean } }).ypid.spotlight('draft'));
          await page.waitForTimeout(Math.max(4000, Math.ceil((minSec - 7.5) * 1000)));
          const video = page.video()!;
          await page.close();
          await ctx.close();
          return await video.path();
        },
      },
      {
        id: '05-numbers-attribution',
        narration:
          'Across the sealed benchmark: 93.0 percent held-out soft detection, 2.8 percent held-out or 1.2 percent 50-case false rejections, and 100 percent hard classes. Total API spend across all Ember runs is 7.1 cents under costUsd — or 7.3 cents for the 50-case baseline and 10.4 cents total if thinking tokens were billed separately — well under the 10 dollar cap. Reused LITMUS v1.7, benchmark, and base viewer are Apache-2.0 and CC BY 4.0 by James H. Rosing; new work adds the Ember port, negation-gate second pass v1.1, and sealed measurement.',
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
              <div class="grid2" style="grid-template-columns:repeat(3,1fr);gap:24px;margin-top:24px">
                <div class="card pass" style="padding:26px 28px">
                  <div class="big green" style="font-size:52px">93.0%</div>
                  <div class="lbl" style="font-size:20px">Held-out soft detection (93/100)<br>vs 0/2,382 LITMUS v1.7<br><span class="mono" style="font-size:16px;color:#97A1AB">9-run cross-check: 88.4% (882/998)</span></div>
                </div>
                <div class="card pass" style="padding:26px 28px">
                  <div class="big" style="font-size:52px;color:#FAFBFC">2.8% / 1.2%</div>
                  <div class="lbl" style="font-size:20px">False rejections on valid text<br>3/107 held-out · 3/254 all 50<br><span class="mono" style="font-size:16px;color:#97A1AB">Hard classes: 464/464 (100.0%)</span></div>
                </div>
                <div class="card" style="padding:26px 28px">
                  <div class="big" style="font-size:52px;color:#7FD1A8">$0.0708</div>
                  <div class="lbl" style="font-size:20px">Total spend vs $10.00 cap<br>Baseline: $0.0490 (≈ $0.073 w/ think)<br><span class="mono" style="font-size:16px;color:#97A1AB">Cumulative +think upper bound: $0.1042</span></div>
                </div>
              </div>
              <div class="grid2" style="margin-top:22px;gap:24px">
                <div class="card" style="padding:24px 30px">
                  <div class="eyebrow" style="color:#B6C6E0">Reused (Upstream)</div>
                  <div class="lbl" style="font-size:20px;margin-top:8px">James H. Rosing — <b>Your procedure is denied</b> &amp; LITMUS v1.7 (unmodified), 50-case synthetic set, mutate harness, base viewer.<br><span class="mono" style="font-size:17px;color:#97A1AB">Apache-2.0 (code) · CC BY 4.0 (content &amp; LITMUS papers)</span></div>
                </div>
                <div class="card" style="padding:24px 30px;border-color:#7FD1A8">
                  <div class="eyebrow" style="color:#7FD1A8">New Contribution</div>
                  <div class="lbl" style="font-size:20px;margin-top:8px"><b>muse-ember-1.0</b> port, deterministic <b>negation-gate.ts v1.1</b>, sealed 25/25 split &amp; measurement, viewer <b>flip negation</b> UI, payer Ember check, prompt/token trace.</div>
                </div>
              </div>
            </div>
            <div class="foot"><span>github.com/Oplo-Works/ember-negation-gate</span><span>Synthetic Data Only · Administrative Drafting Only · Physician Signs</span></div>
          </div></body></html>`;
          const closePath = join(dir, '05-close.html');
          writeFileSync(closePath, html);
          await page.goto(`file:///${closePath.replace(/\\/g, '/')}`, { waitUntil: 'load' });
          await page.waitForTimeout(Math.max(8000, Math.ceil((minSec - 5.5) * 1000)));
          const video = page.video()!;
          await page.close();
          await ctx.close();
          return await video.path();
        },
      },
    ];

    const segmentFiles: string[] = [];
    const srtLines: string[] = [];
    let cursorSec = 0;

    for (let i = 0; i < scenes.length; i++) {
      const sc = scenes[i]!;
      const mp3 = join(workDir, `${sc.id}.mp3`);
      console.error(`[${sc.id}] synthesizing speech...`);
      synthesizeSpeech(sc.narration, mp3);
      const audioSec = mediaDurationSec(ffprobe, mp3);
      const segSec = audioSec + 0.7;

      console.error(`[${sc.id}] recording Chromium scene (audio=${audioSec.toFixed(2)}s, seg=${segSec.toFixed(2)}s)...`);
      const rawWebm = await sc.run(browser, workDir, segSec);
      const rawVidSec = mediaDurationSec(ffprobe, rawWebm);
      const skipStart = rawVidSec > segSec + 0.5 ? 0.35 : 0;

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
          mp3,
          '-t',
          segSec.toFixed(3),
          '-vf',
          'scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,fps=30,format=yuv420p',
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
          '-shortest',
          mp4Seg,
        ],
        { stdio: 'pipe' },
      );

      segmentFiles.push(mp4Seg);
      srtLines.push(String(i + 1), `${fmtSrtTime(cursorSec)} --> ${fmtSrtTime(cursorSec + audioSec)}`, sc.narration, '');
      cursorSec += segSec;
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
    const sizeMb = statSync(finalMp4).size / (1024 * 1024);
    if (finalDur > 180) throw new Error(`Demo video exceeds 180s limit: ${finalDur.toFixed(2)}s`);
    console.log(`demo written: ${finalMp4} (${finalDur.toFixed(2)}s, ${sizeMb.toFixed(2)} MB); srt: ${srtFile}`);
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
