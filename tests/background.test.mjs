import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

const extSender = { id: 'fixture-extension', url: 'chrome-extension://fixture-extension/options.html', frameId: 0 };
const tabSender = (id = 1, url = 'https://www.facebook.com/reel/123') => ({ id: 'fixture-extension', frameId: 0, url, tab: { id, url } });

function worker({ permission = true, initialState = 'in_progress', initialError = null, origins = [], sync: initialSync = {}, local: initialLocal = {} } = {}) {
  const event = () => ({ listeners: [], addListener(fn) { if (!this.listeners.includes(fn)) this.listeners.push(fn); }, removeListener(fn) { this.listeners = this.listeners.filter(value => value !== fn); }, hasListener(fn) { return this.listeners.includes(fn); } });
  const local = structuredClone(initialLocal), sync = structuredClone(initialSync), session = {}, started = [], notifications = [];
  const removedOrigins = [];
  const changed = event();
  const tabs = new Map([[1, { id: 1, url: 'https://www.facebook.com/reel/123' }]]);
  const navigations = []; let nextTab = 2;
  let now = 1_000_000, nextTimer = 1;
  const timers = new Map();
  const area = (data, name) => ({
    async get(keys) {
      if (keys == null) return structuredClone(data);
      if (typeof keys === 'string') return { [keys]: structuredClone(data[keys]) };
      if (Array.isArray(keys)) return Object.fromEntries(keys.map(key => [key, structuredClone(data[key])]));
      return Object.fromEntries(Object.entries(keys).map(([key, fallback]) => [key, structuredClone(key in data ? data[key] : fallback)]));
    },
    async set(values) {
      const changes = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { oldValue: structuredClone(data[key]), newValue: structuredClone(value) }]));
      Object.assign(data, structuredClone(values));
      queueMicrotask(() => changed.listeners.forEach(fn => fn(structuredClone(changes), name)));
    },
    async remove(keys) {
      const changes = {};
      for (const key of Array.isArray(keys) ? keys : [keys]) { changes[key] = { oldValue: structuredClone(data[key]) }; delete data[key]; }
      queueMicrotask(() => changed.listeners.forEach(fn => fn(structuredClone(changes), name)));
    }
  });
  const chrome = {
    runtime: { id: 'fixture-extension', onMessage: event(), onInstalled: event(), onStartup: event(), openOptionsPage: async () => {} },
    storage: { local: area(local, 'local'), sync: area(sync, 'sync'), session: area(session, 'session'), onChanged: changed },
    action: { setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {} },
    tabs: {
      onUpdated: event(), onActivated: event(), onRemoved: event(),
      query: async () => [...tabs.values()],
      get: async id => { if (!tabs.has(id)) throw new Error('missing-tab'); return structuredClone(tabs.get(id)); },
      create: async options => { const tab = { id: nextTab++, ...options }; tabs.set(tab.id, tab); return structuredClone(tab); },
      update: async (id, options) => { Object.assign(tabs.get(id), options); navigations.push({ id, ...options }); return structuredClone(tabs.get(id)); },
      remove: async id => { tabs.delete(id); chrome.tabs.onRemoved.listeners.forEach(fn => fn(id)); },
      sendMessage: async (id, message) => notifications.push(message)
    },
    scripting: { getRegisteredContentScripts: async () => [], registerContentScripts: async () => {}, unregisterContentScripts: async () => {} },
    permissions: { contains: async () => permission, getAll: async () => ({ origins }), remove: async request => { removedOrigins.push(...request.origins); origins = origins.filter(origin => !request.origins.includes(origin)); return true; }, onAdded: event(), onRemoved: event() },
    downloads: { onChanged: event(), download: async options => { started.push(options); return 42; }, search: async query => [{ id: query?.id ?? 42, state: initialState, ...(initialError ? { error: initialError } : {}) }], cancel: async () => {} }
  };
  const fakeSetTimeout = (fn, ms = 0) => { const id = nextTimer++; timers.set(id, { fn, due: now + Math.max(0, Number(ms) || 0) }); return id; };
  const fakeClearTimeout = id => timers.delete(id);
  const FakeDate = class extends Date { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } };
  const context = vm.createContext({ chrome, URL, TextEncoder, TextDecoder, crypto: webcrypto, AbortSignal, console, Date: FakeDate, setTimeout: fakeSetTimeout, clearTimeout: fakeClearTimeout, fetch: async () => { throw new Error('Network is disabled in this fixture'); } });
  context.importScripts = (...files) => files.forEach(file => vm.runInContext(fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'), context, { filename: file }));
  vm.runInContext(fs.readFileSync(new URL('../background.js', import.meta.url), 'utf8'), context, { filename: 'background.js' });
  const send = (message, sender = tabSender()) => new Promise(resolve => {
    let settled = false;
    const respond = value => { if (!settled) { settled = true; resolve(value); } };
    for (const listener of chrome.runtime.onMessage.listeners) {
      const keepOpen = listener(message, sender, respond);
      if (settled || keepOpen === true) return;
    }
    respond(undefined);
  });
  const flush = async () => { for (let i = 0; i < 50; i++) await Promise.resolve(); };
  const advance = async ms => {
    const end = now + ms;
    for (let count = 0; count < 1000; count++) {
      const ready = [...timers].filter(([, timer]) => timer.due <= end).sort((a, b) => a[1].due - b[1].due)[0];
      if (!ready) break;
      const [id, timer] = ready; timers.delete(id); now = timer.due; timer.fn(); await flush();
    }
    now = end; await flush();
  };
  return { chrome, local, sync, session, started, notifications, send, flush, advance, tabs, navigations, removedOrigins, clearTimers: () => timers.clear() };
}

const request = { type: 'AUTONEXT_DOWNLOAD', url: 'https://video.fbcdn.net/clip.mp4', clipId: 'fb:123', title: 'The requested clip', filename: 'SyrinNext/clip.mp4', page: 'https://www.facebook.com/reel/123' };

test('backup and retained-data commands are restricted to the private extension page', async () => {
  const f = worker();
  assert.equal((await f.send({ type: 'SN_BACKUP_EXPORT' })).error, 'extension-page-required');
  const exported = await f.send({ type: 'SN_BACKUP_EXPORT' }, extSender);
  assert.equal(exported.ok, true);
  assert.equal(exported.backup.kind, 'full-backup');
  assert.equal((await f.send({ type: 'SN_BACKUP_RESTORE', backup: exported.backup })).error, 'extension-page-required');
  assert.equal(f.local.syrinRestoreRecovery, undefined);
  assert.equal((await f.send({ type: 'SN_DATA_DELETE', group: 'importedHistory' })).error, 'extension-page-required');
  assert.equal((await f.send({ type: 'SN_DATA_EXPORT' })).error, 'extension-page-required');
  assert.equal((await f.send({ type: 'SN_DATA_PREVIEW', group: 'importedHistory' }, extSender)).ok, true);
  assert.equal((await f.send({ type: 'SN_DATA_EXPORT' }, extSender)).ok, true);
});

test('external messages cannot forge verified Facebook block history records', async () => {
  const f = worker();
  const entry = { operationId: 'forged-block', key: 'alice', profile: 'https://www.facebook.com/alice', name: 'Alice', account: '1000', verified: true };
  assert.equal((await f.send({ type: 'SN_BLOCK_RECORD', entry })).ok, false);
  assert.equal((await f.send({ type: 'SN_BLOCK_RECORD', entry }, extSender)).ok, false);
  assert.equal(f.local.fbBlockHistory, undefined);
});

test('diagnostic sender scope determines the platform and private fields are discarded', async () => {
  const f = worker();
  const message = { type: 'SN_DIAGNOSTIC_RECORD', event: { code: 'DOWNLOAD_SOURCE_UNVERIFIED', platform: 'youtube', message: 'Private author', state: { readyState: 4, title: 'Private title' } } };
  assert.equal((await f.send(message)).ok, true);
  assert.deepEqual(f.local.actLog[0].state, { readyState: 4 });
  assert.equal(f.local.actLog[0].platform, 'facebook');
  assert.equal(JSON.stringify(f.local.actLog).includes('Private'), false);
  assert.equal((await f.send(message, { id: 'fixture-extension', url: 'https://unrelated.test/' })).error, 'supported-page-required');
  assert.equal((await f.send(message, { id: 'fixture-extension', url: 'https://www.facebook.com/reel/123', frameId: 1 })).error, 'supported-page-required');
  assert.equal(f.local.actLog.length, 1);
});

test('browser startup completes an interrupted settings restore', async () => {
  const f = worker();
  await f.chrome.storage.sync.set({ autoNext: true });
  const exported = await f.send({ type: 'SN_BACKUP_EXPORT' }, extSender);
  exported.backup.settings.autoNext = false;
  const set = f.chrome.storage.sync.set;
  f.chrome.storage.sync.set = async values => { if ('autoNext' in values) throw new Error('write interrupted'); return set(values); };
  assert.equal((await f.send({ type: 'SN_BACKUP_RESTORE', backup: exported.backup }, extSender)).error, 'restore-pending');
  f.chrome.storage.sync.set = set;
  await f.chrome.runtime.onStartup.listeners[0]();
  assert.equal((await f.chrome.storage.sync.get('autoNext')).autoNext, false);
  assert.equal(f.local.syrinRestorePending, null);
});

test('fresh install preserves existing Chrome Sync preferences while filling missing defaults', async () => {
  const f = worker({ sync: { autoNext: false, language: 'vi', endOffset: 1.5 } });
  await f.chrome.runtime.onInstalled.listeners[0]({ reason: 'install' });
  assert.equal(f.sync.autoNext, false);
  assert.equal(f.sync.language, 'vi');
  assert.equal(f.sync.endOffset, 1.5);
  assert.equal(f.sync.enabled, true);
  assert.equal(f.sync.adSkip, true);
});

test('retired remote subscriptions cannot fetch an arbitrary origin', async () => {
  const f = worker({ origins: ['https://www.facebook.com/*', 'https://www.youtube.com/*', 'https://lists.example.test/*'] });
  const saved = { key: 'fb:alice', author: 'Alice', platform: 'facebook', ts: 1 };
  await f.chrome.storage.local.set({ blockedAuthors: [saved] });
  await f.chrome.storage.sync.set({ remoteBlocklistUrl: 'https://lists.example.test/authors.json' });
  await f.chrome.runtime.onInstalled.listeners[0]({ reason: 'update' });
  assert.deepEqual(f.removedOrigins, ['https://lists.example.test/*']);
  assert.deepEqual(f.local.blockedAuthors, [saved]);
  assert.equal((await f.chrome.storage.sync.get('remoteBlocklistUrl')).remoteBlocklistUrl, 'https://lists.example.test/authors.json');
  const result = await f.send({ type: 'AUTONEXT_FETCH_REMOTE_BLOCKLIST', url: 'https://lists.example.test/authors.json' });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'unknown-operation');
});

test('download worker records start and updates completion from the Chrome event', async () => {
  const f = worker();
  assert.equal((await f.send(request)).id, 42);
  assert.equal(f.local.downloadJobs[0].state, 'in-progress');
  for (const listener of f.chrome.downloads.onChanged.listeners) listener({ id: 42, state: { current: 'complete' } });
  await f.flush();
  assert.equal(f.local.downloadJobs[0].state, 'complete');
  assert.equal(f.notifications.at(-1).job.clipId, 'fb:123');
});

test('download worker refuses an unapproved download permission without starting a transfer', async () => {
  const f = worker({ permission: false });
  assert.equal((await f.send(request)).error, 'permission-required');
  assert.deepEqual(f.started, []);
});

test('download worker rejects unsupported origins, spoofed TikTok CDNs, cross-platform URLs, credentials, bad filenames and foreign senders', async () => {
  const f = worker();
  const tiktokTab = tabSender(2, 'https://www.tiktok.com/@creator/video/123');
  assert.equal((await f.send({ ...request, url: 'https://unapproved.example/video.mp4' })).error, 'blocked-url');
  assert.equal((await f.send({ ...request, url: 'https://tiktokcdn-evil.com/video.mp4' }, tiktokTab)).error, 'blocked-url');
  assert.equal((await f.send({ ...request, url: 'https://rr1.googlevideo.com/video.mp4' })).error, 'blocked-url');
  assert.equal((await f.send({ ...request, url: 'https://user:pass@video.fbcdn.net/clip.mp4' })).error, 'blocked-url');
  assert.equal((await f.send({ ...request, url: 'https://video.fbcdn.net:8443/clip.mp4' })).error, 'blocked-url');
  assert.equal((await f.send({ ...request, filename: 'C:/evil.mp4' })).error, 'invalid-filename');
  assert.equal((await f.send({ ...request, filename: 'SyrinNext/page.html' })).error, 'invalid-filename');
  assert.equal((await f.send({ ...request, filename: 'SyrinNext/CON.mp4' })).error, 'invalid-filename');
  assert.equal((await f.send(request, { id: 'different-extension' })).error, 'unknown-sender');
  assert.deepEqual(f.started, []);
});

test('download worker reconciles transfers that finish or cancel before the job record is saved and on startup', async () => {
  const done = worker({ initialState: 'complete' });
  const completeResult = await done.send(request);
  assert.equal(completeResult.ok, true);
  assert.equal(completeResult.state, 'complete');
  assert.equal(done.local.downloadJobs[0].state, 'complete');

  const cancelled = worker({ initialState: 'interrupted', initialError: 'USER_CANCELED' });
  const cancelResult = await cancelled.send(request);
  assert.equal(cancelResult.ok, true);
  assert.equal(cancelResult.state, 'cancelled');
  assert.equal(cancelled.local.downloadJobs[0].state, 'cancelled');

  const restarted = worker({ initialState: 'complete', local: { downloadJobs: [{ id: 42, tabId: 1, clipId: 'fb:123', state: 'in-progress' }] } });
  await restarted.chrome.runtime.onStartup.listeners[0]();
  await restarted.flush();
  assert.equal(restarted.local.downloadJobs[0].state, 'complete');
});

test('privileged playlist, import, sync retry and download cancel commands require the extension page or owning tab', async () => {
  const f = worker();
  assert.equal((await f.send({ type: 'SN_START_PLAYLIST', pages: ['https://www.facebook.com/reel/123'], tabId: 1 })).error, 'extension-page-required');
  assert.equal((await f.send({ type: 'SN_STOP_PLAYLIST' })).error, 'extension-page-required');
  assert.equal((await f.send({ type: 'SN_LIBRARY_IMPORT', collections: { blockedKeywords: ['ad'] } })).error, 'extension-page-required');
  assert.equal((await f.send({ type: 'SN_SYNC_RETRY' })).error, 'extension-page-required');
  assert.equal((await f.send({ type: 'SN_CANCEL_DOWNLOAD', id: 42 })).error, 'extension-page-required');

  assert.equal((await f.send({ type: 'SN_START_PLAYLIST', pages: ['https://www.facebook.com/reel/123'], tabId: 1 }, extSender)).ok, true);
  const sessionId = f.local.favQueue.sessionId;
  const wrongTabStop = await f.send({ type: 'SN_STOP_PLAYLIST', sessionId }, tabSender(99, 'https://www.facebook.com/reel/999'));
  assert.equal(wrongTabStop.ok, false);
  assert.equal(f.local.favQueue.sessionId, sessionId);
  assert.equal((await f.send({ type: 'SN_STOP_PLAYLIST', sessionId }, tabSender(1))).ok, true);
  assert.equal(f.local.favQueue, undefined);
});

test('playlist stop rejects a later advance from the old session', async () => {
  const f = worker();
  const start = await f.send({ type: 'SN_START_PLAYLIST', pages: ['https://www.facebook.com/reel/123', 'https://www.facebook.com/reel/456'], tabId: 1 }, extSender);
  assert.equal(start.ok, true);
  const sessionId = f.local.favQueue.sessionId;
  await f.send({ type: 'SN_STOP_PLAYLIST' }, extSender);
  const advance = await f.send({ type: 'SN_ADVANCE_PLAYLIST', sessionId });
  assert.equal(advance.stale, true);
  assert.equal(f.local.favQueue, undefined);
  assert.deepEqual(f.navigations.map(value => value.url), ['https://www.facebook.com/reel/123']);
});

test('a stale playlist cannot stop or navigate a newer playlist', async () => {
  const f = worker();
  await f.send({ type: 'SN_START_PLAYLIST', pages: ['https://www.facebook.com/reel/123'], tabId: 1 }, extSender);
  const oldSession = f.local.favQueue.sessionId;
  await f.send({ type: 'SN_START_PLAYLIST', pages: ['https://www.facebook.com/reel/789'], tabId: 1 }, extSender);
  const currentSession = f.local.favQueue.sessionId;
  assert.equal((await f.send({ type: 'SN_STOP_PLAYLIST', sessionId: oldSession }, extSender)).stale, true);
  assert.equal((await f.send({ type: 'SN_ADVANCE_PLAYLIST', sessionId: oldSession })).stale, true);
  assert.equal(f.local.favQueue.sessionId, currentSession);
  assert.equal(f.tabs.get(1).url, 'https://www.facebook.com/reel/789');
});

test('profile blocking rejects inconsistent identities and non-Reel sources before opening a tab', async () => {
  const f = worker();
  const message = { type: 'SN_FB_BLOCK_PROFILE', operationId: 'block-test', account: '1000', target: { key: 'bob', name: 'Alice', url: 'https://www.facebook.com/alice' } };
  assert.equal((await f.send(message)).error, 'invalid-target');
  message.target.key = 'alice';
  assert.equal((await f.send(message, tabSender(1, 'https://www.facebook.com/alice'))).error, 'invalid-source');
  assert.equal(f.tabs.size, 1);
});

test('cancelling a profile request during settings lookup prevents opening its tab', async () => {
  const f = worker();
  const pending = f.send({ type: 'SN_FB_BLOCK_PROFILE', operationId: 'cancel-early', account: '1000', target: { key: 'alice', name: 'Alice', url: 'https://www.facebook.com/alice' } });
  const cancelled = await f.send({ type: 'SN_FB_CANCEL_BLOCK', operationId: 'cancel-early' });
  const result = await pending;
  assert.equal(cancelled.ok, true);
  assert.equal(result.error, 'cancelled');
  assert.equal(f.tabs.size, 1);
});

test('profile blocking reports profile-unavailable on load timeout and unverified when profile tab closes early', async t => {
  const timedOut = worker(); t.after(timedOut.clearTimers);
  const pendingTimeout = timedOut.send({ type: 'SN_FB_BLOCK_PROFILE', operationId: 'timeout-block', account: '1000', target: { key: 'alice', name: 'Alice', url: 'https://www.facebook.com/alice' } });
  await timedOut.flush();
  await timedOut.advance(20001);
  assert.equal((await pendingTimeout).error, 'profile-unavailable');
  assert.equal(timedOut.local.fbBlockHistory, undefined);

  const closedEarly = worker(); t.after(closedEarly.clearTimers);
  const pendingClose = closedEarly.send({ type: 'SN_FB_BLOCK_PROFILE', operationId: 'closed-block', account: '1000', target: { key: 'alice', name: 'Alice', url: 'https://www.facebook.com/alice' } });
  await closedEarly.flush();
  const profileTabId = [...closedEarly.tabs.keys()].find(id => id !== 1);
  assert.equal(typeof profileTabId, 'number');
  await closedEarly.chrome.tabs.remove(profileTabId);
  assert.equal((await pendingClose).error, 'unverified');
  assert.equal(closedEarly.local.fbBlockHistory, undefined);
});

test('a lost profile cancellation acknowledgement remains unverified and preserves the profile tab', async t => {
  const f = worker(); t.after(f.clearTimers);
  let rejectRun;
  const removedTabs = [];
  f.chrome.tabs.update = async (id, options) => {
    Object.assign(f.tabs.get(id), options);
    if (options.url) queueMicrotask(() => f.send({ type: 'SN_FB_PROFILE_READY' }, { id: 'fixture-extension', frameId: 0, url: options.url, tab: { id, url: options.url } }));
    return f.tabs.get(id);
  };
  f.chrome.tabs.sendMessage = async (_id, message) => {
    if (message.type === 'SN_FB_PROFILE_RUN') return new Promise((_resolve, reject) => { rejectRun = reject; });
    if (message.type === 'SN_FB_PROFILE_CANCEL') throw new Error('Frame disconnected');
    return { ok: true };
  };
  f.chrome.tabs.remove = async id => { removedTabs.push(id); f.tabs.delete(id); rejectRun?.(new Error('Frame closed')); };
  const pending = f.send({ type: 'SN_FB_BLOCK_PROFILE', operationId: 'uncertain-block', account: '1000', target: { key: 'alice', name: 'Alice', url: 'https://www.facebook.com/alice' } });
  await f.flush(); assert.equal(typeof rejectRun, 'function');
  await f.send({ type: 'SN_FB_CANCEL_BLOCK', operationId: 'uncertain-block' });
  assert.deepEqual(removedTabs, []);
  rejectRun(new Error('Frame disconnected'));
  assert.equal((await pending).error, 'unverified');
  assert.equal(f.local.fbBlockHistory, undefined);
});
