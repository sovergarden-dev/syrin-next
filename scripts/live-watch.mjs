import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn, execFile, execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { installObserver } from './live-observer.mjs';

const args = process.argv.slice(2);
const option = name => {
  const index = args.indexOf(name);
  return index >= 0 && index + 1 < args.length && !args[index + 1].startsWith('--') ? args[index + 1] : null;
};
const rawProfileRoot = option('--profile-root');
if (!args.includes('--live') || !rawProfileRoot) throw new Error('Explicit --live and an owned --profile-root are required');
const root = path.resolve(import.meta.dirname, '..'), profileRoot = fs.realpathSync(rawProfileRoot);
if (path.dirname(profileRoot) !== fs.realpathSync(os.tmpdir()) || !/^syrin-next-(soak|live)-[a-zA-Z0-9]+$/.test(path.basename(profileRoot))) throw new Error('Only an explicitly owned temporary test profile is allowed');
const short = args.includes('--short');
const audioCheck = args.includes('--audio-check');
const adProbe = args.includes('--ads');
const compare = args.includes('--compare');
if ([short, adProbe, compare].filter(Boolean).length > 1) throw new Error('Choose only one bounded probe mode');
const profile = path.join(profileRoot, 'profile');
if (fs.existsSync(profile) && fs.realpathSync(profile) !== profile) throw new Error('The owned profile must not redirect outside its temporary directory');
const chromeCandidates = [
  process.env.SYRIN_CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe') : null
].filter(Boolean);
const chromePath = chromeCandidates.find(candidate => fs.existsSync(candidate));
if (!chromePath) throw new Error('Installed Google Chrome executable was not found; set SYRIN_CHROME_PATH');
const quoted = profile.replaceAll("'", "''").replaceAll('/', '\\');
const inUse = execFileSync('powershell.exe', ['-NoProfile', '-Command', `@(Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'chrome.exe' -and $_.CommandLine -and $_.CommandLine.Replace('/','\\').Contains('${quoted}') }).Count`], { windowsHide: true, timeout: 15000 }).toString().trim();
if (inUse !== '0') throw new Error('The owned profile is already in use');
fs.mkdirSync(path.join(root, 'artifacts'), { recursive: true });
const output = fs.mkdtempSync(path.join(root, 'artifacts', 'live-watch-'));
const write = (name, data) => fs.writeFileSync(path.join(output, name), JSON.stringify(data, null, 2) + '\n');
const append = (name, data) => fs.appendFileSync(path.join(output, name), JSON.stringify({ receivedAt: new Date().toISOString(), ...data }) + '\n');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const phases = compare ? [true, false, false, true].map((enabled, index) => ({ name: `comparison-${index + 1}-${enabled ? 'on' : 'off'}`, seconds: 60, enabled, compare: true })) : adProbe ? Array.from({ length: 20 }, (_, index) => ({ name: `ad-sample-${index + 1}`, seconds: 10, manual: index > 0 })) : short ? [
  { name: 'visible', seconds: 30 }, { name: 'other-tab', seconds: 30, background: true }, { name: 'minimized', seconds: 40, minimized: true },
  { name: 'pip', seconds: 40, pip: true }, { name: 'slow-network', seconds: 40, network: true }, { name: 'visible-final', seconds: 30 }
] : [
  { name: 'visible', seconds: 600 }, { name: 'other-tab', seconds: 600, background: true }, { name: 'minimized', seconds: 1200, minimized: true },
  { name: 'pip', seconds: 600, pip: true }, { name: 'slow-network', seconds: 180, network: true }, { name: 'visible-final', seconds: 420 }
];
let browser, browserSession, pageSession, child, page, control, contextId, windowId, currentPhase = 'setup';
let running = true, failure = null, latest = null, lastSampleAt = 0, sampleCount = 0, started = 0, heartbeat, metricTimer, metricsBusy = false, networkLimited = false;
let tabActive = null, activationReceivedAt = null;
let labelCapture = null;
function processMemory(processes) {
  const ids = processes.map(item => item.id).filter(Number.isInteger);
  const script = `$rows = @(foreach ($ownedPid in @(${ids.join(',')})) { try { $ownedProcess = Get-Process -Id $ownedPid -ErrorAction Stop; if ($ownedProcess.ProcessName -eq 'chrome') { [pscustomobject]@{ id=$ownedProcess.Id; privateBytes=$ownedProcess.PrivateMemorySize64; workingBytes=$ownedProcess.WorkingSet64 } } } catch { [pscustomobject]@{ id=$ownedPid; missing=$true } } }); ConvertTo-Json -Compress -InputObject $rows`;
  return new Promise(resolve => execFile('powershell.exe', ['-NoProfile', '-Command', script], { windowsHide: true, timeout: 5000 }, (error, stdout) => {
    if (error) { resolve({ error: 'Owned process-memory measurement unavailable' }); return; }
    try { resolve({ rows: JSON.parse(stdout.trim().replace(/^\uFEFF/, '')) }); } catch { resolve({ error: 'Invalid process-memory measurement' }); }
  }));
}
const abort = new AbortController();
async function request(label, action, timeout = 15000, fatal = true) {
  if (abort.signal.aborted && fatal) throw new Error('Run stopped before ' + label);
  let timer;
  try {
    const result = await Promise.race([action(), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(label + ' exceeded ' + timeout + ' ms')), timeout); })]);
    if (abort.signal.aborted && fatal) throw new Error('Run stopped during ' + label);
    return result;
  } catch (error) {
    append('control.jsonl', { label, phase: currentPhase, error: String(error).slice(0, 160), fatal });
    if (fatal) abort.abort();
    throw error;
  } finally { clearTimeout(timer); }
}
const evaluate = (expression, label = 'extension action', fatal = true) => request(label, async () => {
  const result = await pageSession.send('Runtime.evaluate', { expression, contextId, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
}, 15000, fatal);
function progress() {
  write('progress.json', { running, phase: currentPhase, runSeconds: started ? Math.round((performance.now() - started) / 1000) : 0, samples: sampleCount, lastSampleAgeSeconds: lastSampleAt ? Math.round((Date.now() - lastSampleAt) / 1000) : null, latest, failure, updatedAt: new Date().toISOString() });
}
try {
  fs.rmSync(path.join(profile, 'DevToolsActivePort'), { force: true });
  child = spawn(chromePath, [`--user-data-dir=${profile}`, '--enable-unsafe-extension-debugging', '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--window-size=1220,930', 'about:blank'], { windowsHide: true, stdio: 'ignore' });
  child.on('error', error => { failure = error.message; abort.abort(); });
  write('owner.json', { driverPid: process.pid, browserPid: child.pid, profileRoot });
  fs.writeFileSync(path.join(root, 'artifacts/live-watch-active.json'), JSON.stringify({ pid: process.pid, output, profileRoot }, null, 2));
  const launchTime = Date.now();
  let port;
  while (Date.now() - launchTime < 45000) {
    if (abort.signal.aborted || child.exitCode != null) throw new Error('Owned Chrome failed to launch');
    const value = fs.existsSync(path.join(profile, 'DevToolsActivePort')) ? fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8') : '';
    if (/^\d+\r?\n/.test(value)) { port = Number(value.split(/\r?\n/)[0]); break; }
    await delay(250);
  }
  if (!port) throw new Error('Owned Chrome debugger unavailable');
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 15000 });
  const context = browser.contexts()[0];
  context.setDefaultTimeout(15000); context.setDefaultNavigationTimeout(30000);
  browserSession = await browser.newBrowserCDPSession();
  const extensionId = (await request('load extension', () => browserSession.send('Extensions.loadUnpacked', { path: root }))).id;
  const manager = await context.newPage();
  await manager.goto('chrome://extensions/');
  const toggle = name => manager.getByRole('switch', { name, exact: true }).or(manager.getByRole('button', { name, exact: true })).first();
  const isEnabled = async locator => (await locator.getAttribute('aria-checked')) === 'true' || (await locator.getAttribute('aria-pressed')) === 'true';
  const developer = toggle('Developer mode');
  if (!await isEnabled(developer)) await developer.click();
  if (!await isEnabled(toggle('On, extension enabled'))) throw new Error('Extension is disabled');
  control = await context.newPage();
  await control.goto(`chrome-extension://${extensionId}/privacy.html`);
  await request('prepare test settings', () => control.evaluate(() => chrome.storage.sync.set({ enabled: true, autoNext: false, adSkip: true, backgroundPlay: true, skipSeen: false, durFilter: false, introSkip: 0, endOffset: 0, copyrightMutedSkip: false, collectDownloads: false, advancedLibrary: false, hud: true, liteMode: false, playbackRate: 1, language: 'vi' })));
  page = context.pages().find(candidate => candidate.url().startsWith('https://www.facebook.com/')) || await context.newPage();
  await page.goto('https://www.facebook.com/reel/', { waitUntil: 'domcontentloaded' });
  if (await page.locator('input[type=password]').count()) throw new Error('Secondary Facebook login is required');
  await page.locator('video').first().waitFor({ state: 'attached', timeout: 30000 });
  pageSession = await context.newCDPSession(page);
  const contexts = new Map();
  pageSession.on('Runtime.executionContextCreated', ({ context }) => contexts.set(context.id, context));
  pageSession.on('Runtime.executionContextDestroyed', ({ executionContextId }) => { if (executionContextId === contextId && running) { append('lifecycle.jsonl', { type: 'extension-context-destroyed', phase: currentPhase }); failure = 'Extension execution context was destroyed'; abort.abort(); } });
  pageSession.on('Runtime.bindingCalled', ({ name, payload }) => {
    if (name !== '__syrinWatchSink' || !running) return;
    const event = JSON.parse(payload);
    append('events.jsonl', { phase: currentPhase, ...event });
    if (event.type === 'sample') { latest = event; lastSampleAt = Date.now(); sampleCount++; }
    if (event.accountChanged) { failure = 'Test account changed'; abort.abort(); }
    if (adProbe && event.type === 'native-sponsored-label' && event.adLink && !labelCapture) {
      const box = event.box;
      labelCapture = request('capture native sponsored label', () => pageSession.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, clip: { x: Math.max(0, Math.floor(box.x - 2)), y: Math.max(0, Math.floor(box.y - 2)), width: Math.min(200, Math.ceil(box.width + 4)), height: Math.min(40, Math.ceil(box.height + 4)), scale: 1 } }), 5000, false).then(result => fs.writeFileSync(path.join(output, 'sponsored-label.png'), Buffer.from(result.data, 'base64'))).catch(() => {});
    }
  });
  await pageSession.send('Runtime.enable');
  await pageSession.send('Page.enable');
  await pageSession.send('Page.setLifecycleEventsEnabled', { enabled: true });
  pageSession.on('Page.lifecycleEvent', event => append('lifecycle.jsonl', { phase: currentPhase, name: event.name, timestamp: event.timestamp }));
  contextId = [...contexts.values()].find(candidate => candidate.origin.includes(extensionId) || candidate.name === 'Syrin Next')?.id;
  if (!contextId) throw new Error('Extension isolated context unavailable');
  await pageSession.send('Runtime.addBinding', { name: '__syrinWatchSink', executionContextId: contextId });
  await evaluate(`(${installObserver.toString()})('__syrinWatchSink',${adProbe})`, 'install event observer');
  const targetId = (await pageSession.send('Target.getTargetInfo')).targetInfo.targetId;
  windowId = (await browserSession.send('Browser.getWindowForTarget', { targetId })).windowId;
  for (const candidate of context.pages()) if (candidate !== page && candidate !== control) await candidate.close();
  await control.exposeFunction('__syrinTabState', active => { tabActive = active; activationReceivedAt = new Date().toISOString(); append('tab-events.jsonl', { active, phase: currentPhase }); });
  await request('observe native tab activation', () => control.evaluate(async () => {
    const tab = (await chrome.tabs.query({ url: 'https://www.facebook.com/*' })).find(item => /^https:\/\/www\.facebook\.com\/reels?\//.test(item.url));
    if (!tab) throw new Error('Owned Reel tab not found');
    chrome.tabs.onActivated.addListener(event => window.__syrinTabState(event.tabId === tab.id));
    await window.__syrinTabState(tab.active);
  }));
  const runtimeHashes = Object.fromEntries(['background.js', 'shared.js', 'storage.js', 'ui.js', 'content.js', 'facebook.js', 'media.js', 'features.js'].map(file => [file, crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex')]));
  write('scenario.json', { short, adProbe, compare, audioCheck, manualAdSampleLimit: adProbe ? 20 : 0 });
  write('metadata.json', { startedAt: new Date().toISOString(), browserVersion: browser.version(), extensionId, runtimeHashes, shortProbe: short, phases, observation: 'Push-only isolated-context samples and native media/lifecycle events; independent host heartbeat and browser-root checks. Native tab activation is reported by the owned extension page. No worker inspection or background-scheduling overrides. No author, viewing URL or account identifier persisted.', audio: audioCheck ? 'An optional bounded audio-pipeline check precedes and is excluded from the watch clock. RMS values contain no audio recording and do not prove physical speaker output. The main watch is muted.' : 'Source playback is muted in this run; physical audio output is not verified.' });
  await page.bringToFront();
  await evaluate('(async()=>{const v=window.__autoNextApi.getActiveVideo();if(!v)throw new Error("No active video");v.muted=true;v.loop=false;await v.play();await chrome.storage.sync.set({autoNext:true});})()', 'initial playback');
  if (audioCheck) {
    try {
      currentPhase = 'audio-pip';
      await request('open PiP for audio activation', () => page.getByRole('toolbar', { name: 'Syrin Next', exact: true }).locator('[data-act="pip"]').click());
      const audio = await evaluate('window.__syrinWatchProbe.startAudio()', 'start audio pipeline', false);
      write('audio-check.json', { started: audio, scope: 'Decoded signal, not physical speaker output' });
      await delay(6000);
      currentPhase = 'audio-background'; await control.bringToFront(); await delay(6000);
      currentPhase = 'audio-visible'; await page.bringToFront();
      await evaluate('window.documentPictureInPicture?.window?.close()', 'close audio PiP'); await delay(6000);
    } catch (error) { write('audio-check.json', { error: String(error).slice(0, 160), verified: false }); }
    await evaluate('window.__syrinWatchProbe.stopAudio();window.__autoNextApi.getActiveVideo().muted=true', 'finish audio check');
  }
  started = performance.now();
  heartbeat = setInterval(progress, 5000);
  metricTimer = setInterval(async () => {
    if (metricsBusy || !running) return;
    metricsBusy = true;
    try {
      const record = { phase: currentPhase, runSeconds: Math.round((performance.now() - started) / 1000) };
      const probes = await Promise.allSettled([
        request('browser window state', () => browserSession.send('Browser.getWindowBounds', { windowId }), 5000, false),
        request('browser process CPU', () => browserSession.send('SystemInfo.getProcessInfo'), 5000, false)
      ]);
      record.window = probes[0].status === 'fulfilled' ? probes[0].value.bounds.windowState : 'unverified';
      record.tabActive = tabActive; record.activationReceivedAt = activationReceivedAt;
      record.processes = probes[1].status === 'fulfilled' ? probes[1].value.processInfo : null;
      if (compare && record.processes) record.memory = await processMemory(record.processes);
      append('browser.jsonl', record);
    } catch (error) {
      append('control.jsonl', { label: 'metrics-poll', phase: currentPhase, error: String(error).slice(0, 160), fatal: false });
    } finally { metricsBusy = false; }
  }, 15000);
  let previous;
  for (const phase of phases) {
    if (abort.signal.aborted) throw new Error(failure || 'A control request failed');
    currentPhase = 'transition-to-' + phase.name;
    await request('restore owned window', () => browserSession.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'normal' } }));
    if (previous?.pip) await evaluate('window.documentPictureInPicture?.window?.close()', 'close manual PiP');
    if (networkLimited) { await request('remove network limit', () => pageSession.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })); networkLimited = false; }
    await request('activate phase tab', () => (phase.background || phase.minimized ? control : page).bringToFront());
    if (phase.compare) await evaluate(`(async()=>{await chrome.storage.sync.set({enabled:${phase.enabled},autoNext:false,backgroundPlay:false,adSkip:true});const v=window.__autoNextApi.getActiveVideo();v.loop=true;v.muted=true;await v.play();})()`, 'prepare comparison block');
    if (phase.minimized) await request('minimize owned window', () => browserSession.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'minimized' } }));
    if (phase.pip) await request('open manual PiP', () => page.getByRole('toolbar', { name: 'Syrin Next', exact: true }).locator('[data-act="pip"]').click());
    if (short && phase.pip) {
      append('phases.jsonl', { type: 'manual-pause-resume-check', phase: phase.name });
      await evaluate('(async()=>{await chrome.storage.sync.set({autoNext:false,adSkip:false});window.__autoNextApi.getActiveVideo().pause();})()', 'pause source for PiP check');
      await delay(1200);
      const paused = await evaluate('(()=>{const source=window.__autoNextApi.getActiveVideo(),pip=window.documentPictureInPicture?.window?.document.querySelector("video");return {source:source.paused,pip:pip?.paused};})()', 'observe paused PiP');
      await evaluate('window.__autoNextApi.getActiveVideo().play()', 'resume source for PiP check');
      await delay(1200);
      const resumed = await evaluate('(()=>{const source=window.__autoNextApi.getActiveVideo(),pip=window.documentPictureInPicture?.window?.document.querySelector("video");return {source:source.paused,pip:pip?.paused,width:pip?.videoWidth};})()', 'observe resumed PiP');
      write('pause-resume-check.json', { paused, resumed });
      if (paused.source !== true || paused.pip !== true || resumed.source !== false || resumed.pip !== false || !resumed.width) throw new Error('PiP did not follow source pause/resume');
      await evaluate('chrome.storage.sync.set({autoNext:true,adSkip:true})', 'restore watch settings');
    }
    if (phase.network) {
      await request('enable network measurement', () => pageSession.send('Network.enable'));
      await request('apply network limit', () => pageSession.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 250000, uploadThroughput: 125000, connectionType: 'cellular3g' })); networkLimited = true;
    }
    if (phase.network || phase.manual) {
      append('phases.jsonl', { type: 'manual-next', phase: phase.name });
      await request('recorded manual next', () => page.getByRole('toolbar', { name: 'Syrin Next', exact: true }).locator('[data-act="next"]').click());
    }
    currentPhase = phase.name;
    append('phases.jsonl', { type: 'entered', phase: phase.name, runSeconds: (performance.now() - started) / 1000, noPlaybackRescue: !phase.compare });
    progress();
    const until = performance.now() + phase.seconds * 1000;
    while (performance.now() < until) {
      if (abort.signal.aborted) throw new Error(failure || 'Control or context failure');
      if (fs.existsSync(path.join(output, 'stop-request'))) throw new Error('Stopped at explicit request');
      if (lastSampleAt ? Date.now() - lastSampleAt > 90000 : performance.now() - started > 90000) throw new Error('No renderer samples for 90 seconds; browser and host receipts retained');
      await delay(1000);
    }
    previous = phase;
  }
  const unchanged = Object.entries(runtimeHashes).every(([file, hash]) => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex') === hash);
  if (!unchanged) throw new Error('Runtime changed during live measurement');
  write('result.json', { outcome: compare ? 'BOUNDED_COMPARISON_COMPLETED' : adProbe ? 'BOUNDED_AD_PROBE_COMPLETED' : short ? 'SHORT_PROBE_COMPLETED' : 'PLANNED_WATCH_COMPLETED', ...(compare ? { comparisonSeconds: (performance.now() - started) / 1000 } : { watchSeconds: (performance.now() - started) / 1000 }), runtimeUnchanged: true, samples: sampleCount, requiresRawObservationReview: true });
} catch (error) {
  failure ||= String(error).slice(0, 300);
  write('failure.json', { failure, phase: currentPhase, watchSeconds: started ? (performance.now() - started) / 1000 : 0 });
  process.exitCode = 1;
} finally {
  running = false; abort.abort(); clearInterval(heartbeat); clearInterval(metricTimer);
  progress();
  if (labelCapture) await labelCapture.catch(() => {});
  if (contextId) await evaluate('(async()=>{window.__syrinWatchProbe?.stop();window.documentPictureInPicture?.window?.close();window.__autoNextApi?.getActiveVideo()?.pause();await chrome.storage.sync.set({enabled:false,backgroundPlay:false});})()', 'stop owned playback', false).catch(() => {});
  if (networkLimited) await request('clear owned network limit', () => pageSession.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }), 5000, false).catch(() => {});
  if (browserSession) await request('close owned browser', () => browserSession.send('Browser.close'), 5000, false).catch(() => {});
  if (browser) await request('detach owned browser', () => browser.close(), 5000, false).catch(() => {});
  if (child?.exitCode == null && child?.pid) {
    if (process.platform === 'win32') { try { execFileSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore', timeout: 10000 }); } catch {} }
    else child.kill();
  }
  const activeFile = path.join(root, 'artifacts/live-watch-active.json');
  try { if (fs.existsSync(activeFile) && JSON.parse(fs.readFileSync(activeFile, 'utf8')).pid === process.pid) fs.rmSync(activeFile, { force: true }); } catch {}
  write('closed.json', { at: new Date().toISOString(), profileRetained: true, failure });
}
console.log(JSON.stringify({ output, failure }));
