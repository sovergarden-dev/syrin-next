import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers/browser.mjs';

test('turning off cancels every remaining navigation strategy', async t => {
  const f = await fixture({ files: ['content.js'] }); t.after(f.close);
  const actions = [];
  for (const type of ['keydown', 'wheel', 'fixture-scroll', 'touchstart']) f.document.addEventListener(type, () => actions.push(type));
  const next = f.window.__autoNextApi.next();
  assert.deepEqual(actions, ['keydown']);
  await f.window.chrome.storage.sync.set({ enabled: false }); await f.flush();
  await f.advance(10000); await next;
  assert.deepEqual(actions, ['keydown']);
});

test('turning off tears down enabled background playback', async t => {
  const f = await fixture({ settings: { backgroundPlay: true } }); t.after(f.close);
  assert.equal(f.messages.filter(m => m.type === 'AUTONEXT_BGPLAY').at(-1)?.on, true);
  await f.window.chrome.storage.sync.set({ enabled: false }); await f.flush();
  assert.equal(f.messages.filter(m => m.type === 'AUTONEXT_BGPLAY').at(-1)?.on, false);
});

test('download refuses hydrated URLs belonging to another reel', async t => {
  const f = await fixture({ html: '<main role="main"><article><video></video></article></main><script type="application/json">{"id":"999","browser_native_hd_url":"https://video.fbcdn.net/other-clip.mp4"}</script>' }); t.after(f.close);
  f.prepareVideo(f.document.querySelector('video'), 'blob:current-clip');
  await f.send({ type: 'VIP_ACTION', action: 'download' });
  assert.deepEqual(f.fetches, []);
  assert.equal(f.messages.filter(m => m.type === 'AUTONEXT_DOWNLOAD').length, 0);
});

test('synced author removal does not resurrect the local filter', async t => {
  const f = await fixture({ settings: { blockedSync: ['fb:alice'] }, local: { blockedAuthors: [{ key: 'fb:alice', author: 'alice', platform: 'facebook', ts: 1 }] } }); t.after(f.close);
  await f.window.chrome.storage.sync.set({ blockedSync: [] }); await f.flush();
  assert.deepEqual(f.local.blockedAuthors, []);
});

test('active smart PiP follows a replaced video in lite mode', async t => {
  const f = await fixture(); t.after(f.close);
  const streams = [];
  let activeStream, frameReady = false;
  let closes = 0, captures = 0;
  const pendingTracks = [];
  const initialVideo = f.document.querySelector('video');
  initialVideo.captureStream = () => { captures++; return { id: initialVideo.currentSrc, getTracks: () => pendingTracks, getVideoTracks: () => pendingTracks }; };
  const pipDocument = f.document.implementation.createHTMLDocument('PiP');
  const create = pipDocument.createElement.bind(pipDocument);
  pipDocument.createElement = tag => {
    const element = create(tag);
    if (tag === 'video') Object.defineProperties(element, { srcObject: { get: () => activeStream, set(stream) { activeStream = stream; if (stream) streams.push(stream.id); } }, videoWidth: { get: () => activeStream && frameReady ? 400 : 0 } });
    return element;
  };
  f.window.documentPictureInPicture = { requestWindow: async () => ({ document: pipDocument, addEventListener() {}, close() { closes++; } }) };
  await f.send({ type: 'VIP_ACTION', action: 'pip' });
  assert.equal(closes, 0);
  assert.deepEqual(streams, []);
  pendingTracks.push({ readyState: 'live', stop() { this.readyState = 'ended'; } });
  await f.advance(1000);
  assert.equal(captures, 1);
  assert.deepEqual(streams, ['https://video.fbcdn.net/123.mp4']);
  await f.advance(1000);
  assert.equal(captures, 1);
  frameReady = true;
  const proxy = pipDocument.querySelector('video');
  const nextVideo = f.prepareVideo(f.document.createElement('video'), 'https://video.fbcdn.net/456.mp4');
  nextVideo.readyState = 0;
  f.document.querySelector('video').replaceWith(nextVideo);
  await f.window.chrome.storage.sync.set({ liteMode: true }); await f.flush();
  await f.advance(1000);
  assert.deepEqual(streams, ['https://video.fbcdn.net/123.mp4']);
  assert.equal(proxy.paused, false);
  nextVideo.readyState = 4;
  await f.advance(1000);
  assert.deepEqual(streams, ['https://video.fbcdn.net/123.mp4', 'https://video.fbcdn.net/456.mp4']);
  activeStream.getVideoTracks()[0].stop();
  await f.advance(1000);
  assert.equal(activeStream.getVideoTracks()[0].readyState, 'live');
});

test('MediaStream PiP follows pause and resume and releases only its cloned tracks', async t => {
  const f = await fixture(); t.after(f.close);
  const sourceTrack = { readyState: 'live', stop() { this.readyState = 'ended'; } };
  const cloneTrack = { readyState: 'live', stop() { this.readyState = 'ended'; } };
  const stream = (id, track) => ({ id, getTracks: () => [track], getVideoTracks: () => [track] });
  const video = f.document.querySelector('video');
  video.srcObject = { ...stream('source-stream', sourceTrack), clone: () => stream('owned-copy', cloneTrack) };
  video.captureStream = () => stream('recaptured-source', sourceTrack);
  const pipDocument = f.document.implementation.createHTMLDocument('PiP');
  f.window.documentPictureInPicture = { requestWindow: async () => ({ document: pipDocument, addEventListener() {}, close() {} }) };
  await f.send({ type: 'VIP_ACTION', action: 'pip' });
  const proxy = pipDocument.querySelector('video');
  Object.defineProperty(proxy, 'videoWidth', { value: 320 });
  video.pause(); await f.advance(1000);
  assert.equal(proxy.paused, true);
  await video.play(); await f.advance(1000);
  assert.equal(proxy.paused, false);
  await f.send({ type: 'VIP_ACTION', action: 'pip' });
  assert.equal(sourceTrack.readyState, 'live');
  assert.equal(cloneTrack.readyState, 'ended');
  assert.equal(video.paused, false);
});

test('PiP follows video-track replacement inside the same MediaStream and releases an ended source', async t => {
  const f = await fixture(); t.after(f.close);
  const makeTrack = id => ({ id, enabled: true, readyState: 'live', stop() { this.readyState = 'ended'; } });
  const copies = [], first = makeTrack('first'); let current = first;
  const source = { id: 'same-stream', getTracks: () => [current], getVideoTracks: () => [current], clone() { const copy = makeTrack(current.id + '-copy'); copy.readyState = current.readyState; copy.enabled = current.enabled; copies.push(copy); return { id: copy.id, getTracks: () => [copy], getVideoTracks: () => [copy] }; } };
  const video = f.document.querySelector('video'); video.srcObject = source;
  const pipDocument = f.document.implementation.createHTMLDocument('PiP');
  f.window.documentPictureInPicture = { requestWindow: async () => ({ document: pipDocument, addEventListener() {}, close() {} }) };
  await f.send({ type: 'VIP_ACTION', action: 'pip' });
  const proxy = pipDocument.querySelector('video'); Object.defineProperty(proxy, 'videoWidth', { value: 320 });
  current = makeTrack('second'); await f.advance(1000);
  assert.equal(proxy.srcObject.id, 'second-copy');
  assert.equal(copies[0].readyState, 'ended');
  assert.equal(first.readyState, 'live');
  current.enabled = false; await f.advance(1000);
  assert.equal(proxy.srcObject.getVideoTracks()[0].enabled, false);
  current.stop(); await f.advance(1000);
  assert.equal(proxy.paused, true);
  assert.equal(proxy.srcObject.getVideoTracks()[0].readyState, 'ended');
  assert.equal(copies.length, 3);
  await f.advance(1000);
  assert.equal(copies.length, 3);
});

test('overlapping PiP opens are serialized and leaving Reels closes Document PiP cleanly', async t => {
  const f = await fixture(); t.after(f.close);
  let resolveWin, requests = 0, closes = 0;
  const pipDocument = f.document.implementation.createHTMLDocument('PiP');
  f.window.documentPictureInPicture = {
    requestWindow: () => { requests++; return new Promise(resolve => { resolveWin = resolve; }); }
  };
  const first = f.send({ type: 'VIP_ACTION', action: 'pip' });
  const second = f.send({ type: 'VIP_ACTION', action: 'pip' });
  assert.equal(requests, 1);
  resolveWin({ document: pipDocument, addEventListener() {}, close() { closes++; } });
  await Promise.all([first, second]);
  assert.equal(requests, 1);
  f.window.history.replaceState({}, '', '/');
  await f.advance(1500);
  assert.equal(closes, 1);
});

test('leaving native PiP never automatically reopens PiP on a replacement video', async t => {
  const f = await fixture(); t.after(f.close);
  let nativeRequests = 0;
  const firstVideo = f.document.querySelector('video');
  firstVideo.requestPictureInPicture = async () => { nativeRequests++; };
  await f.send({ type: 'VIP_ACTION', action: 'pip' });
  assert.equal(nativeRequests, 1);
  const nextVideo = f.prepareVideo(f.document.createElement('video'), 'https://video.fbcdn.net/456.mp4');
  nextVideo.requestPictureInPicture = async () => { nativeRequests++; };
  firstVideo.replaceWith(nextVideo);
  firstVideo.dispatchEvent(new f.window.Event('leavepictureinpicture', { bubbles: true }));
  await f.advance(1500);
  assert.equal(nativeRequests, 1);
});
