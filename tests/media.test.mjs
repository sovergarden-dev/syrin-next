import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers/browser.mjs';

test('download metadata remains attached to the requested clip after navigation', async t => {
  const f = await fixture({ files: [] }); t.after(f.close);
  let resolveRequest; const requests = [], events = [];
  f.window.chrome.runtime.sendMessage = message => { requests.push(message); return new Promise(resolve => { resolveRequest = resolve; }); };
  let current = { id: 'fb:123', url: 'https://www.facebook.com/reel/123', title: 'First clip', author: 'alice', video: f.document.querySelector('video') };
  const media = f.window.SyrinMedia.create({ context: () => current, filename: item => item.title + '.mp4', notify: (state, job) => events.push({ state, job }) });
  const download = media.download();
  current = { ...current, id: 'fb:456', title: 'Second clip', author: 'bob' };
  resolveRequest({ ok: true, id: 42 }); await download;
  assert.equal(requests[0].clipId, 'fb:123');
  assert.equal(requests[0].filename, 'First clip.mp4');
  assert.equal(events.at(-1).job.title, 'First clip');
  assert.equal(events.some(event => event.state === 'complete'), false);
});

test('download is marked complete only after the corresponding Chrome completion message', async t => {
  const f = await fixture({ files: [] }); t.after(f.close);
  const completed = [];
  const media = f.window.SyrinMedia.create({ context: () => ({ id: 'fb:123', url: 'https://www.facebook.com/reel/123', title: 'Clip', video: f.document.querySelector('video') }), filename: () => 'clip.mp4', notify() {}, completed: id => completed.push(id) });
  f.window.chrome.runtime.sendMessage = async () => ({ ok: true, id: 42 });
  await media.download(); assert.deepEqual(completed, []);
  await f.send({ type: 'SN_DOWNLOAD_STATUS', job: { id: 42, clipId: 'fb:123', state: 'complete' } });
  await f.send({ type: 'SN_DOWNLOAD_STATUS', job: { id: 42, clipId: 'fb:123', state: 'complete' } });
  assert.deepEqual(completed, ['fb:123']);
});

test('source resolver accepts nested delivery fields only for the matching video ID', async t => {
  const f = await fixture({ files: [], html: '<article><video></video></article><script type="application/json">{"123":{"id":"456","browser_native_hd_url":"https://video.fbcdn.net/wrong.mp4"},"data":{"video":{"id":"123","videoDeliveryLegacyFields":{"browser_native_hd_url":"https://video.fbcdn.net/right.mp4"}}}}</script>' }); t.after(f.close);
  const video = f.prepareVideo(f.document.querySelector('video'), 'blob:fixture');
  const matching = f.window.SyrinMedia.source({ id: 'fb:123', url: 'https://www.facebook.com/reel/123', video }, true);
  assert.equal(matching.url, 'https://video.fbcdn.net/right.mp4');
  assert.equal(f.window.SyrinMedia.source({ id: 'fb:999', url: 'https://www.facebook.com/reel/999', video }, true), null);
});

test('progressive delivery selects HD only inside the requested video record', async t => {
  const data = { videos: [{ id: '456', progressive_urls: [{ progressive_url: 'https://video.fbcdn.net/wrong.mp4', failure_reason: null, metadata: { quality: 'HD' } }] }, { videoDeliveryResponseFragment: { id: '123', videoDeliveryResponseResult: { id: '123', progressive_urls: [{ progressive_url: 'https://video.fbcdn.net/failed.mp4', failure_reason: 'unavailable', metadata: { quality: 'HD' } }, { progressive_url: 'https://video.fbcdn.net/sd.mp4', failure_reason: null, metadata: { quality: 'SD' } }, { progressive_url: 'https://video.fbcdn.net/hd.mp4', failure_reason: null, metadata: { quality: 'HD' } }] } } }] };
  const f = await fixture({ files: [], html: '<article><video></video></article><script type="application/json">' + JSON.stringify(data) + '</script>' }); t.after(f.close);
  const video = f.prepareVideo(f.document.querySelector('video'), 'blob:fixture');
  assert.equal(f.window.SyrinMedia.source({ id: 'fb:123', url: 'https://www.facebook.com/reel/123', video }, true)?.url, 'https://video.fbcdn.net/hd.mp4');
  assert.equal(f.window.SyrinMedia.source({ id: 'fb:999', url: 'https://www.facebook.com/reel/999', video }, true), null);
});

test('diagnostic exports omit viewing URLs, author names and message text', async t => {
  const f = await fixture({ files: [], local: { actLog: [{ t: 1000, k: 'warn', site: 'facebook', m: 'Private Author https://www.facebook.com/reel/secret' }, { t: 2000, code: 'DOWNLOAD_SOURCE_UNVERIFIED', platform: 'facebook', state: { readyState: 4, paused: false, account: 'secret' } }, { t: 3000, k: 'Private Author', site: 'https://www.facebook.com/reel/secret' }, { t: 'invalid', code: 'NAVIGATION_FAILED' }] } }); t.after(f.close);
  const report = JSON.parse(await f.window.SyrinUI.diagnostics());
  assert.deepEqual(report.events, [{ at: '1970-01-01T00:00:01.000Z', kind: 'warn', platform: 'facebook' }, { at: '1970-01-01T00:00:02.000Z', code: 'DOWNLOAD_SOURCE_UNVERIFIED', platform: 'facebook', state: { readyState: 4, paused: false } }]);
  assert.equal(JSON.stringify(report).includes('Private Author'), false);
  assert.equal(JSON.stringify(report).includes('/reel/secret'), false);
});

test('Relay nested progressive delivery and secondary video_id fields resolve only for the matching video', async t => {
  const data = { relay: { id: 'relay-node-1', video_id: '123', videoDeliveryResponseFragment: { videoDeliveryResponseResult: { progressive_urls: [{ progressive_url: 'https://video.fbcdn.net/relay-sd.mp4', failure_reason: null, metadata: { quality: 'SD' } }, { progressive_url: 'https://video.fbcdn.net/relay-hd.mp4', failure_reason: null, metadata: { quality: 'HD' } }] } } } };
  const f = await fixture({ files: [], html: '<article><video></video></article><script type="application/json">' + JSON.stringify(data) + '</script>' }); t.after(f.close);
  const video = f.prepareVideo(f.document.querySelector('video'), 'blob:fixture');
  assert.equal(f.window.SyrinMedia.source({ id: 'fb:123', url: 'https://www.facebook.com/reel/123', video }, true)?.url, 'https://video.fbcdn.net/relay-hd.mp4');
  assert.equal(f.window.SyrinMedia.source({ id: 'fb:999', url: 'https://www.facebook.com/reel/999', video }, true), null);
});

test('download suppresses started notification when Chrome reports an already-terminal state', async t => {
  const f = await fixture({ files: [] }); t.after(f.close);
  const states = [], completed = [];
  const media = f.window.SyrinMedia.create({ context: () => ({ id: 'fb:123', url: 'https://www.facebook.com/reel/123', title: 'Clip', video: f.document.querySelector('video') }), filename: () => 'clip.mp4', notify: state => states.push(state), completed: id => completed.push(id) });
  f.window.chrome.runtime.sendMessage = async () => ({ ok: true, id: 42, state: 'complete' });
  await media.download();
  assert.equal(states.includes('started'), false);
  assert.equal(states.includes('complete'), true);
  assert.deepEqual(completed, ['fb:123']);
});

test('cleared dlDone synced via storage.onChanged is not resurrected by a subsequent download', async t => {
  const f = await fixture({ local: { dlDone: { 'fb:old': 1 } } }); t.after(f.close);
  const originalSend = f.window.chrome.runtime.sendMessage;
  f.window.chrome.runtime.sendMessage = async message => (message?.type === 'AUTONEXT_DOWNLOAD' ? { ok: true, id: 77, state: 'complete' } : originalSend(message));
  await f.window.chrome.storage.local.set({ dlDone: {} });
  await f.flush();
  await f.send({ type: 'VIP_ACTION', action: 'download' });
  await f.flush();
  assert.deepEqual(Object.keys(f.local.dlDone), ['fb:123']);
});
