// Renders docs/demo/eswmp-demo.html to MP4, frame by frame, in headless Chrome.
//
// Needs: Google Chrome, plus `npm install puppeteer-core@23.11.1 ffmpeg-static@5.2.0` in some folder,
// run with NODE_PATH pointing at that folder's node_modules:
//   NODE_PATH=<dir>/node_modules node render-video.cjs [--fps 30] [--test 25,110,170] [--no-captions] [--from 248 --to 282]
// Output (docs/demo/video/): ESWMP_Demo.mp4 (music + captions) and ESWMP_Demo_VoiceOver.mp4 (adds narration).
// --test renders only the listed seconds to PNG, for a quick visual check.
const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const puppeteer = require('puppeteer-core');
const ffmpeg = require('ffmpeg-static');

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith('--') ? a.concat([[v.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]]) : a), []));
const FPS = +(args.fps || 30);
const DUR = 300;
const DEMO = path.resolve(__dirname, '..');
const OUT = path.join(DEMO, 'video');
const WORK = path.join(OUT, '.work');
const CHROME = args.chrome || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
fs.mkdirSync(WORK, { recursive: true });

const html = fs.readFileSync(path.join(DEMO, 'eswmp-demo.html'), 'utf8');
const base = require('url').pathToFileURL(DEMO).href + '/';
const wrapper = path.join(WORK, 'render.html');
// --no-captions hides the on-screen subtitles and writes *_NoCaptions.mp4 files instead.
const NOCAP = !!args['no-captions'];
const SUFFIX = NOCAP ? '_NoCaptions' : '';
const capCss = NOCAP ? '<style>#cap{display:none!important}</style>' : '';
fs.writeFileSync(wrapper, `<!doctype html><html><head><meta charset="utf-8"><base href="${base}"><meta name="viewport" content="width=1920,initial-scale=1">${capCss}</head><body>\n${html.replace(/media\/([\w-]+\.mp4)/g, 'media-hq/$1')}\n</body></html>`);

const log = (...m) => console.log(new Date().toISOString().slice(11, 19), ...m);
const run = (bin, a) => execFileSync(bin, a, { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 26 }).toString();

function wavHeader(samples, sr = 44100) {
  const b = Buffer.alloc(44), bytes = samples * 2;
  b.write('RIFF', 0); b.writeUInt32LE(36 + bytes, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(bytes, 40);
  return b;
}

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--allow-file-access-from-files', '--hide-scrollbars', '--force-color-profile=srgb', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument(() => { window.__RENDER__ = true; });
  page.on('pageerror', e => log('page error:', e.message));
  await page.goto('file:///' + wrapper.replace(/\\/g, '/'), { waitUntil: 'load', timeout: 180000 });
  await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }))); await window.__ready(); });
  log('page ready');

  if (args.test) {
    const times = String(args.test).split(',').map(Number).sort((a, b) => a - b);
    for (let f = 0, k = 0; k < times.length; f++) {
      const t = f / FPS; await page.evaluate(x => window.__frame(x), t);
      if (t >= times[k]) { await page.screenshot({ path: path.join(WORK, `test_${String(times[k]).padStart(3, '0')}.png`) }); log('test frame', times[k]); k++; }
    }
    await browser.close(); return;
  }

  // 1. music beds (full and ducked under narration)
  for (const [name, duck] of [['music.wav', false], ['music_duck.wav', true]]) {
    if (!args.fresh && fs.existsSync(path.join(WORK, name))) { log('reusing', name); continue; }
    const n =await page.evaluate(d => window.__renderMusic(d), duck);
    const parts = [wavHeader(n)];
    for (let s = 0; s < n; s += 1 << 20) parts.push(Buffer.from(await page.evaluate((a, c) => window.__pcm(a, c), s, 1 << 20), 'base64'));
    fs.writeFileSync(path.join(WORK, name), Buffer.concat(parts));
    log('rendered', name);
  }

  // 2. narration lines -> WAVs (Windows speech), each fitted before the next line starts
  const script = Function(`return ${html.match(/const SCRIPT = (\[[\s\S]*?\n  \]);/)[1]}`)();
  const caps = script.flatMap(b => b.lines);
  const spoken = s => s.replace(/ESWMP/g, 'E S W M P').replace(/\bEMB\b/g, 'E M B').replace(/\bSLF\b/g, 'S L F').replace(/\bLGU\b/g, 'L G U')
    .replace(/VERA/g, 'Vera').replace(/Region III/g, 'Region Three').replace(/m³/g, 'cubic meters').replace(/[—…]/g, ', ');
  const lines = caps.map(([t, text], i) => ({ i, text: spoken(text), max: +(((caps[i + 1] ? caps[i + 1][0] : DUR) - t) - 0.4).toFixed(2) }));
  fs.writeFileSync(path.join(WORK, 'lines.json'), JSON.stringify(lines));
  const voJson = path.join(WORK, 'vo.json');
  const vo = !args.fresh && fs.existsSync(voJson) ? JSON.parse(fs.readFileSync(voJson, 'utf8'))
    : JSON.parse(run('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'tts.ps1'), '-In', path.join(WORK, 'lines.json'), '-OutDir', path.join(WORK, 'vo')]));
  fs.writeFileSync(voJson, JSON.stringify(vo));
  const over = vo.filter(v => v.dur > lines[v.i].max);
  log(`narration: ${vo.length} lines` + (over.length ? `, ${over.length} run long: ${over.map(v => v.i).join(',')}` : ''));

  // 3. frames -> H.264. With --from S --to E only that span is captured and swapped into the last full render (.work/video.mp4).
  const SEG = args.from != null && args.to != null;
  const F0 = SEG ? Math.round(+args.from * FPS) : 0, F1 = SEG ? Math.round(+args.to * FPS) : DUR * FPS;
  const full = path.join(WORK, 'video.mp4');
  const video = SEG ? path.join(WORK, 'segment.mp4') : full;
  if (SEG && !fs.existsSync(full)) throw new Error('--from/--to needs an earlier full render in .work/video.mp4');
  const enc = spawn(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', video], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => enc.on('close', c => c === 0 ? res() : rej(new Error('ffmpeg exit ' + c))));
  const total = F1, t0 = Date.now();
  if (SEG) { // advance the timeline to the span without capturing: whole seconds, then the last second frame by frame
    for (let s = 0; s < Math.floor(F0 / FPS) - 1; s++) await page.evaluate(x => window.__frame(x), s);
    for (let f = Math.max(0, F0 - FPS); f < F0; f++) await page.evaluate(x => window.__frame(x), f / FPS);
    log(`capturing ${F0 / FPS}s–${F1 / FPS}s`);
  }
  for (let f = F0; f < total; f++) {
    await page.evaluate(x => window.__frame(x), f / FPS);
    const jpg = await page.screenshot({ type: 'jpeg', quality: 93, optimizeForSpeed: true });
    if (!enc.stdin.write(jpg)) await new Promise(r => enc.stdin.once('drain', r));
    if (f % (FPS * 10) === 0) log(`frame ${f}/${total} (${(f / FPS).toFixed(0)}s) · ${((Date.now() - t0) / 1000).toFixed(0)}s elapsed`);
  }
  enc.stdin.end(); await done; await browser.close();
  log('video encoded');
  let muxVideo = video;
  if (SEG) {
    const a = F0 / FPS, b = F1 / FPS;
    muxVideo = path.join(WORK, 'video_spliced.mp4');
    run(ffmpeg, ['-y', '-loglevel', 'error', '-i', full, '-i', video, '-filter_complex',
      `[0:v]trim=end=${a},setpts=PTS-STARTPTS[p0];[1:v]setpts=PTS-STARTPTS[p1];[0:v]trim=start=${b},setpts=PTS-STARTPTS[p2];[p0][p1][p2]concat=n=3:v=1:a=0[v]`,
      '-map', '[v]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-movflags', '+faststart', muxVideo]);
    fs.copyFileSync(muxVideo, full); // the spliced video becomes the new full render
    log('spliced into full video');
    muxVideo = full;
  }

  // 4. mux
  const main = path.join(OUT, `ESWMP_Demo${SUFFIX}.mp4`);
  run(ffmpeg, ['-y', '-loglevel', 'error', '-i', muxVideo, '-i', path.join(WORK, 'music.wav'), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af', 'volume=1.7,alimiter=limit=0.89:level=false', '-c:a', 'aac', '-b:a', '192k', '-ac', '2', '-shortest', '-movflags', '+faststart', main]);
  const inputs = ['-i', muxVideo, '-i', path.join(WORK, 'music_duck.wav')];
  const chains = []; const labels = ['[1:a]'];
  vo.forEach((v, k) => { inputs.push('-i', v.file); const ms = Math.round(caps[v.i][0] * 1000); chains.push(`[${k + 2}:a]adelay=${ms}:all=1,volume=1.25[v${k}]`); labels.push(`[v${k}]`); });
  const filter = chains.join(';') + `;${labels.join('')}amix=inputs=${labels.length}:normalize=0:duration=first,alimiter=limit=0.89:level=false[a]`;
  const voOut = path.join(OUT, `ESWMP_Demo_VoiceOver${SUFFIX}.mp4`);
  run(ffmpeg, ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', filter, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ac', '2', '-shortest', '-movflags', '+faststart', voOut]);
  log('done:', main, voOut, `(${((Date.now() - t0) / 60000).toFixed(1)} min)`);
})().catch(e => { console.error(e); process.exit(1); });
