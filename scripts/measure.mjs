import { chromium } from 'playwright';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const option = name => {
  const index = args.indexOf(name);
  return index >= 0 && index + 1 < args.length && !args[index + 1].startsWith('--') ? args[index + 1] : null;
};
const baselineRef = option('--baseline') || 'c080527';
const outPath = path.resolve(option('--out') || path.join(tmpdir(), 'syrin-next-performance.json'));

let baseline = null;
try { baseline = execFileSync('git', ['show', `${baselineRef}:content.js`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
catch { baseline = null; }
const current = await readFile('content.js', 'utf8');
const shared = await readFile('shared.js', 'utf8');
const targets = [
  ...(baseline ? [[`Baseline ${baselineRef} core`, baseline, baseline.includes('SyrinNext')]] : []),
  ['Syrin Next working core', current, true]
];
const browser = await chromium.launch({ channel: 'chromium', headless: true });
const results = [];
try {
  for (const [name, source, needsShared] of targets) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<main><article><video style="width:400px;height:600px"></video></article></main>' }));
    await page.goto('https://www.facebook.com/reel/123');
    await page.evaluate(() => {
      const start = performance.now(), sync = { enabled: true, facebook: true, adSkip: false, showSkipBadge: false, skipSeen: false }, local = {};
      const changes = [];
      const store = data => ({ get(defaults, callback) { const result = typeof defaults === 'string' ? { [defaults]: data[defaults] } : { ...defaults, ...data }; if (callback) queueMicrotask(() => callback(result)); return Promise.resolve(result); }, set(values) { Object.assign(data, values); return Promise.resolve(); } });
      window.chrome = { storage: { sync: store(sync), local: store(local), onChanged: { addListener: fn => changes.push(fn) } }, runtime: { lastError: null, onMessage: { addListener() {} }, sendMessage(message, callback) { callback?.({ ok: true }); return Promise.resolve({ ok: true }); } } };
      const video = document.querySelector('video');
      for (const [key, value] of Object.entries({ paused: false, ended: false, readyState: 4, duration: 120, currentSrc: 'https://video.fbcdn.net/fixture.mp4' })) Object.defineProperty(video, key, { value, configurable: true });
      Object.defineProperty(video, 'currentTime', { get: () => 5 + (performance.now() - start) / 1000 });
      setInterval(() => video.dispatchEvent(new Event('timeupdate')), 250);
      window.metrics = { documentQueries: 0, elementQueries: 0, rectReads: 0 };
      for (const [prototype, method, key] of [[Document.prototype, 'querySelectorAll', 'documentQueries'], [Element.prototype, 'querySelectorAll', 'elementQueries'], [Element.prototype, 'getBoundingClientRect', 'rectReads']]) {
        const original = prototype[method];
        prototype[method] = function (...args) { window.metrics[key]++; return original.apply(this, args); };
      }
    });
    if (needsShared) await page.addScriptTag({ content: shared });
    await page.addScriptTag({ content: source });
    const session = await page.context().newCDPSession(page); await session.send('Performance.enable');
    await page.waitForTimeout(1000);
    await page.evaluate(() => { for (const key of Object.keys(window.metrics)) window.metrics[key] = 0; });
    await session.send('HeapProfiler.collectGarbage');
    const before = (await session.send('Performance.getMetrics')).metrics;
    await page.waitForTimeout(15000);
    await session.send('HeapProfiler.collectGarbage');
    const after = (await session.send('Performance.getMetrics')).metrics;
    const value = (list, key) => list.find(metric => metric.name === key)?.value || 0;
    results.push({ name, durationSeconds: 15, ...await page.evaluate(() => window.metrics), scriptSeconds: value(after, 'ScriptDuration') - value(before, 'ScriptDuration'), retainedHeapBytes: value(after, 'JSHeapUsedSize') });
    await page.close();
  }
} finally { await browser.close(); }
const report = { scope: 'Core script in a controlled Chromium page; simulated progressing media, mocked Chrome APIs, no network or real account.', baselineRef: baseline ? baselineRef : null, outputPath: outPath, results };
await mkdir(path.dirname(outPath), { recursive: true });
await writeFile(outPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
