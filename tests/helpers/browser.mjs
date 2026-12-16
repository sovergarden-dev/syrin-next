import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { webcrypto } from 'node:crypto';

const root = new URL('../../', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.json', root), 'utf8'));
const copy = value => structuredClone(value);

export async function fixture({ url = 'https://www.facebook.com/reel/123', html = '<main role="main"><article data-reel-id="123"><a href="https://www.facebook.com/alice">Alice</a><video></video></article></main>', settings = {}, local = {}, files = ['content.js', 'features.js'] } = {}) {
  const dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  const changes = [], runtime = [], messages = [], writes = [], fetches = [], intervals = new Map();
  const sync = { enabled: true, hud: false, adSkip: false, showSkipBadge: false, ...settings };
  const disk = { lastBlockSyncAt: 1_000_000, ...copy(local) };
  const session = {};
  let now = 1_000_000, nextTimer = 1;
  const timers = new Map();
  const area = (name, data) => ({
    get(keys, callback) {
      const result = keys == null ? copy(data) : typeof keys === 'string' ? { [keys]: copy(data[keys]) } : Array.isArray(keys) ? Object.fromEntries(keys.map(k => [k, copy(data[k])])) : Object.fromEntries(Object.entries(keys).map(([k, v]) => [k, copy(k in data ? data[k] : v)]));
      if (callback) queueMicrotask(() => callback(result));
      return Promise.resolve(result);
    },
    async set(values, callback) {
      const event = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { oldValue: copy(data[key]), newValue: copy(value) }]));
      Object.assign(data, copy(values));
      writes.push({ area: name, values: copy(values) });
      queueMicrotask(() => changes.forEach(listener => listener(copy(event), name)));
      callback?.();
    },
    async remove(keys) {
      const event = {};
      for (const key of Array.isArray(keys) ? keys : [keys]) { event[key] = { oldValue: copy(data[key]) }; delete data[key]; }
      queueMicrotask(() => changes.forEach(listener => listener(copy(event), name)));
    }
  });
  w.TextEncoder = TextEncoder;
  w.TextDecoder = TextDecoder;
  Object.defineProperty(w, 'crypto', { value: webcrypto });
  w.chrome = {
    runtime: {
      id: 'syrin-next-fixture', lastError: null,
      getURL: path => `chrome-extension://syrin-next-fixture/${path}`,
      getManifest: () => ({ name: manifest.name, version: manifest.version }),
      onMessage: { addListener: fn => runtime.push(fn), removeListener: fn => { const index = runtime.indexOf(fn); if (index >= 0) runtime.splice(index, 1); } },
      sendMessage(message, callback) {
        messages.push(copy(message));
        const promise = ['SN_COLLECTION_EDIT', 'SN_SYNC_PULL', 'SN_SYNC_RETRY', 'SN_BLOCK_RECORD', 'SN_LIBRARY_IMPORT', 'SN_DIAGNOSTIC_RECORD', 'SN_DATA_PREVIEW', 'SN_DATA_DELETE', 'SN_DATA_EXPORT', 'SN_DATA_CLEAR_LOG'].includes(message.type) ? w.SyrinStore.execute(message) : Promise.resolve(message.type === 'SN_TAB_ID' ? { ok: true, tabId: 1 } : { ok: true });
        if (callback) promise.then(callback);
        return promise;
      }
    },
    storage: {
      sync: area('sync', sync), local: area('local', disk), session: area('session', session),
      onChanged: { addListener: fn => changes.push(fn), removeListener: fn => { const index = changes.indexOf(fn); if (index >= 0) changes.splice(index, 1); } }
    },
    permissions: { contains: async () => true, request: async () => true }
  };
  w.fetch = async url => { fetches.push(String(url)); return { ok: false, status: 404 }; };
  w.setTimeout = (fn, ms = 0) => { const id = nextTimer++; timers.set(id, { fn, due: now + Math.max(0, Number(ms) || 0) }); return id; };
  w.clearTimeout = id => timers.delete(id);
  w.setInterval = (fn, ms = 0) => { const step = Math.max(1, Number(ms) || 1); const id = nextTimer++; intervals.set(id, { fn, ms: step, due: now + step }); return id; };
  w.clearInterval = id => intervals.delete(id);
  const NativeDate = w.Date;
  w.Date = class extends NativeDate { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } };
  w.PointerEvent = w.MouseEvent;
  w.Touch = class { constructor(options) { Object.assign(this, options); } };
  w.scrollTo = () => {};
  w.Element.prototype.scrollBy = function () { this.dispatchEvent(new w.Event('fixture-scroll', { bubbles: true })); };
  w.Element.prototype.getBoundingClientRect = function () {
    if (this.hidden || this.style.display === 'none') return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
    const width = this.tagName === 'VIDEO' ? 400 : this.tagName === 'BODY' || this.tagName === 'HTML' ? 1200 : 450;
    return { left: 100, top: 0, right: 100 + width, bottom: 600, width, height: 600 };
  };
  w.Element.prototype.getClientRects = function () { return [this.getBoundingClientRect()]; };
  Object.defineProperties(w.HTMLElement.prototype, { offsetWidth: { get() { return this.getBoundingClientRect().width; } }, offsetHeight: { get() { return this.getBoundingClientRect().height; } } });
  w.HTMLMediaElement.prototype.play = function () { Object.defineProperty(this, 'paused', { value: false, writable: true, configurable: true }); this.dispatchEvent(new w.Event('playing')); return Promise.resolve(); };
  w.HTMLMediaElement.prototype.pause = function () { Object.defineProperty(this, 'paused', { value: true, writable: true, configurable: true }); this.dispatchEvent(new w.Event('pause')); };
  w.HTMLMediaElement.prototype.load = () => {};
  const prepareVideo = (video, src = 'https://video.fbcdn.net/123.mp4') => {
    for (const [key, value] of Object.entries({ paused: false, ended: false, readyState: 4, duration: 10, currentTime: 5, currentSrc: src, videoWidth: 400 })) Object.defineProperty(video, key, { value, writable: true, configurable: true });
    video.captureStream = () => {
      const make = () => {
        const tracks = video.readyState >= 2 ? [{ kind: 'video', id: video.currentSrc + ':v', enabled: true, readyState: 'live', stop() { this.readyState = 'ended'; } }] : [];
        return { id: video.currentSrc, getTracks: () => tracks, getVideoTracks: () => tracks, clone: make };
      };
      return make();
    };
    return video;
  };
  w.document.querySelectorAll('video').forEach(video => prepareVideo(video));
  const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
  const advance = async ms => {
    const end = now + ms;
    for (let count = 0; count < 10000; count++) {
      const dueTimer = [...timers].filter(([, timer]) => timer.due <= end).sort((a, b) => a[1].due - b[1].due)[0];
      const dueInterval = [...intervals].filter(([, interval]) => interval.due <= end).sort((a, b) => a[1].due - b[1].due)[0];
      if (!dueTimer && !dueInterval) break;
      if (dueTimer && (!dueInterval || dueTimer[1].due <= dueInterval[1].due)) {
        const [id, timer] = dueTimer; timers.delete(id); now = timer.due; timer.fn(); await flush();
      } else {
        const [, interval] = dueInterval; now = interval.due; interval.due += interval.ms; interval.fn(); await flush();
      }
      if (count === 9999) throw new Error('Fixture timer runaway');
    }
    now = end; await flush();
  };
  const send = async message => { for (const listener of runtime) listener(message, { tab: { id: 1 } }, () => {}); await flush(); };
  const load = async name => { w.eval(await readFile(new URL(name, root), 'utf8')); await flush(); };
  for (const name of ['shared.js', 'ui.js', 'storage.js', 'facebook.js', 'media.js', ...files]) await load(name);
  changes.push(w.SyrinStore.onChanged);
  await flush();
  return { window: w, document: w.document, sync, local: disk, session, changes, messages, writes, fetches, intervals, prepareVideo, flush, advance, send, load, close: () => dom.window.close() };
}
