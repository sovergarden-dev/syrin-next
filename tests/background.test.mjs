import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

function worker({ permission = true, initialState = 'in_progress', origins = [] } = {}) {
  const event = () => ({ listeners: [], addListener(fn) { this.listeners.push(fn); }, removeListener(fn) { this.listeners = this.listeners.filter(value => value !== fn); } });
  const local = {}, sync = {}, started = [], notifications = [];
  const removedOrigins = [];
  const changed = event();
  const tabs = new Map([[1, { id: 1, url: 'https://www.facebook.com/reel/123' }]]);
  const navigations = []; let nextTab = 2;
  const area = (data, name) => ({
    async get(keys) { if (keys == null) return structuredClone(data); if (typeof keys === 'string') return { [keys]: structuredClone(data[keys]) }; if (Array.isArray(keys)) return Object.fromEntries(keys.map(key => [key, structuredClone(data[key])])); return structuredClone({ ...keys, ...data }); },
    async set(values) { const changes = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { oldValue: data[key], newValue: value }])); Object.assign(data, structuredClone(values)); queueMicrotask(() => changed.listeners.forEach(fn => fn(changes, name))); },
    async remove(keys) { for (const key of Array.isArray(keys) ? keys : [keys]) delete data[key]; }
  });
  const chrome = {
    runtime: { id: 'fixture-extension', onMessage: event(), onInstalled: event(), onStartup: event(), openOptionsPage: async () => {} },
    storage: { local: area(local, 'local'), sync: area(sync, 'sync'), onChanged: changed },
    action: { setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {} },
    tabs: { onUpdated: event(), onActivated: event(), onRemoved: event(), query: async () => [...tabs.values()], get: async id => { if (!tabs.has(id)) throw new Error('missing-tab'); return tabs.get(id); }, create: async options => { const tab = { id: nextTab++, ...options }; tabs.set(tab.id, tab); return tab; }, update: async (id, options) => { Object.assign(tabs.get(id), options); navigations.push({ id, ...options }); return tabs.get(id); }, remove: async id => tabs.delete(id), sendMessage: async (id, message) => notifications.push(message) },
    scripting: { getRegisteredContentScripts: async () => [], registerContentScripts: async () => {}, unregisterContentScripts: async () => {} },
    permissions: { contains: async () => permission, getAll: async () => ({ origins }), remove: async request => { removedOrigins.push(...request.origins); origins = origins.filter(origin => !request.origins.includes(origin)); return true; }, onAdded: event(), onRemoved: event() },
    downloads: { onChanged: event(), download: async options => { started.push(options); return 42; }, search: async () => [{ id: 42, state: initialState }], cancel: async () => {} }
  };
  const context = vm.createContext({ chrome, URL, TextEncoder, TextDecoder, crypto: webcrypto, AbortSignal, console, setTimeout, clearTimeout, fetch: async () => { throw new Error('Network is disabled in this fixture'); } });
  context.importScripts = (...files) => files.forEach(file => vm.runInContext(fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'), context, { filename: file }));
  vm.runInContext(fs.readFileSync(new URL('../background.js', import.meta.url), 'utf8'), context, { filename: 'background.js' });
  const send = (message, sender = { id: 'fixture-extension', tab: { id: 1, url: 'https://www.facebook.com/reel/123' } }) => new Promise(resolve => chrome.runtime.onMessage.listeners[0](message, sender, resolve));
  const flush = async () => { for (let i = 0; i < 50; i++) await Promise.resolve(); };
  return { chrome, local, started, notifications, send, flush, tabs, navigations, removedOrigins };
}

const request = { type: 'AUTONEXT_DOWNLOAD', url: 'https://video.fbcdn.net/clip.mp4', clipId: 'fb:123', title: 'The requested clip', filename: 'SyrinNext/clip.mp4', page: 'https://www.facebook.com/reel/123' };

test('backup and retained-data commands are restricted to the private extension page', async () => {
  const f = worker();
  assert.equal((await f.send({ type: 'SN_BACKUP_EXPORT' })).error, 'extension-page-required');
  const sender = { id: 'fixture-extension', url: 'chrome-extension://fixture-extension/options.html', frameId: 0 };
  const exported = await f.send({ type: 'SN_BACKUP_EXPORT' }, sender);
  assert.equal(exported.ok, true);
  assert.equal(exported.backup.kind, 'full-backup');
  assert.equal((await f.send({ type: 'SN_BACKUP_RESTORE', backup: exported.backup })).error, 'extension-page-required');
  assert.equal(f.local.syrinRestoreRecovery, undefined);
  assert.equal((await f.send({ type: 'SN_DATA_DELETE', group: 'importedHistory' })).error, 'extension-page-required');
  assert.equal((await f.send({ type: 'SN_DATA_PREVIEW', group: 'importedHistory' }, sender)).ok, true);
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
  const sender = { id: 'fixture-extension', url: 'chrome-extension://fixture-extension/options.html', frameId: 0 };
  await f.chrome.storage.sync.set({ autoNext: true });
  const exported = await f.send({ type: 'SN_BACKUP_EXPORT' }, sender);
  exported.backup.settings.autoNext = false;
  const set = f.chrome.storage.sync.set;
  f.chrome.storage.sync.set = async values => { if ('autoNext' in values) throw new Error('write interrupted'); return set(values); };
  assert.equal((await f.send({ type: 'SN_BACKUP_RESTORE', backup: exported.backup }, sender)).error, 'restore-pending');
  f.chrome.storage.sync.set = set;
  await f.chrome.runtime.onStartup.listeners[0]();
  assert.equal((await f.chrome.storage.sync.get('autoNext')).autoNext, false);
  assert.equal(f.local.syrinRestorePending, null);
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

test('download worker rejects unsupported media origins and foreign senders', async () => {
  const f = worker();
  assert.equal((await f.send({ ...request, url: 'https://unapproved.example/video.mp4' })).error, 'blocked-url');
  assert.equal((await f.send(request, { id: 'different-extension' })).error, 'unknown-sender');
  assert.deepEqual(f.started, []);
});

test('download worker reconciles transfers that finish before the job record is saved', async () => {
  const f = worker({ initialState: 'complete' });
  const result = await f.send(request);
  assert.equal(result.ok, true);
  assert.equal(f.local.downloadJobs[0].state, 'complete');
});

test('playlist stop rejects a later advance from the old session', async () => {
  const f = worker();
  const start = await f.send({ type: 'SN_START_PLAYLIST', pages: ['https://www.facebook.com/reel/123', 'https://www.facebook.com/reel/456'], tabId: 1 });
  assert.equal(start.ok, true);
  const sessionId = f.local.favQueue.sessionId;
  await f.send({ type: 'SN_STOP_PLAYLIST' });
  const advance = await f.send({ type: 'SN_ADVANCE_PLAYLIST', sessionId });
  assert.equal(advance.stale, true);
  assert.equal(f.local.favQueue, undefined);
  assert.deepEqual(f.navigations.map(value => value.url), ['https://www.facebook.com/reel/123']);
});

test('a stale playlist cannot stop or navigate a newer playlist', async () => {
  const f = worker();
  await f.send({ type: 'SN_START_PLAYLIST', pages: ['https://www.facebook.com/reel/123'], tabId: 1 });
  const oldSession = f.local.favQueue.sessionId;
  await f.send({ type: 'SN_START_PLAYLIST', pages: ['https://www.facebook.com/reel/789'], tabId: 1 });
  const currentSession = f.local.favQueue.sessionId;
  assert.equal((await f.send({ type: 'SN_STOP_PLAYLIST', sessionId: oldSession })).stale, true);
  assert.equal((await f.send({ type: 'SN_ADVANCE_PLAYLIST', sessionId: oldSession })).stale, true);
  assert.equal(f.local.favQueue.sessionId, currentSession);
  assert.equal(f.tabs.get(1).url, 'https://www.facebook.com/reel/789');
});

test('profile blocking rejects inconsistent identities and non-Reel sources before opening a tab', async () => {
  const f = worker();
  const message = { type: 'SN_FB_BLOCK_PROFILE', operationId: 'block-test', account: '1000', target: { key: 'bob', name: 'Alice', url: 'https://www.facebook.com/alice' } };
  assert.equal((await f.send(message)).error, 'invalid-target');
  message.target.key = 'alice';
  assert.equal((await f.send(message, { id: 'fixture-extension', tab: { id: 1, url: 'https://www.facebook.com/alice' } })).error, 'invalid-source');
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

test('a lost profile cancellation acknowledgement remains unverified', async () => {
  const f = worker(); let rejectRun;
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
  f.chrome.tabs.remove = async id => { f.tabs.delete(id); rejectRun?.(new Error('Frame closed')); };
  const pending = f.send({ type: 'SN_FB_BLOCK_PROFILE', operationId: 'uncertain-block', account: '1000', target: { key: 'alice', name: 'Alice', url: 'https://www.facebook.com/alice' } });
  await f.flush(); assert.equal(typeof rejectRun, 'function');
  await f.send({ type: 'SN_FB_CANCEL_BLOCK', operationId: 'uncertain-block' });
  assert.equal((await pending).error, 'unverified');
  assert.equal(f.local.fbBlockHistory, undefined);
});
