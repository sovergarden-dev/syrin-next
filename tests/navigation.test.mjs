import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers/browser.mjs';

test('a sponsored label in a neighboring reel cannot skip the current reel', async t => {
  const f = await fixture({ settings: { adSkip: true }, files: ['content.js'], html: '<main><article><a href="/alice">Alice</a><video></video></article><article><span>Sponsored</span><video></video></article></main>' }); t.after(f.close);
  let moves = 0; f.document.addEventListener('keydown', () => moves++);
  await f.advance(3500);
  assert.equal(moves, 0);
});

for (const autoNext of [false, true]) for (const adSkip of [false, true]) {
  test(`end-of-clip and sponsored navigation are independent with autoNext=${autoNext}, adSkip=${adSkip}`, async t => {
    const ad = await fixture({ settings: { autoNext, adSkip }, files: ['content.js'], html: '<main><article><a href="/alice">Alice</a><span>Sponsored</span><video></video></article></main>' }); t.after(ad.close);
    const normal = await fixture({ settings: { autoNext, adSkip }, files: ['content.js'] }); t.after(normal.close);
    let adMoves = 0, endMoves = 0;
    ad.document.addEventListener('keydown', () => { adMoves++; ad.window.history.replaceState({}, '', '/reel/456'); });
    normal.document.addEventListener('keydown', () => { endMoves++; normal.window.history.replaceState({}, '', '/reel/456'); });
    await ad.advance(1000);
    const video = normal.document.querySelector('video'); video.ended = true; video.currentTime = 10;
    video.dispatchEvent(new normal.window.Event('ended')); await normal.advance(400);
    assert.equal(adMoves, adSkip ? 1 : 0);
    assert.equal(endMoves, autoNext ? 1 : 0);
  });
}

test('ad-only navigation responds to its switch, master disable and timed suspension', async t => {
  const f = await fixture({ settings: { autoNext: false, adSkip: false }, files: ['content.js'], html: '<article><span>Sponsored</span><video loop></video></article>' }); t.after(f.close);
  let moves = 0;
  f.document.addEventListener('keydown', () => { moves++; f.window.history.replaceState({}, '', '/reel/' + (123 + moves)); });
  await f.advance(4000);
  await f.window.chrome.storage.sync.set({ adSkip: true }); await f.advance(1100);
  assert.equal(moves, 1);
  assert.equal(f.window.__autoNextApi.status(), 'ads-only');
  assert.equal(f.document.querySelector('video').loop, true);
  await f.window.chrome.storage.sync.set({ enabled: false }); await f.advance(4000);
  assert.equal(moves, 1);
  await f.window.chrome.storage.local.set({ snoozeUntil: f.window.Date.now() + 5000 });
  await f.window.chrome.storage.sync.set({ enabled: true }); await f.advance(4000);
  assert.equal(moves, 1);
  assert.equal(f.window.__autoNextApi.status(), 'snoozed');
  await f.advance(2500);
  assert.equal(moves, 2);
});

test('overlapping ended signals navigate only once', async t => {
  const f = await fixture({ files: ['content.js'] }); t.after(f.close);
  let moves = 0;
  f.document.addEventListener('keydown', () => { moves++; f.window.history.replaceState({}, '', '/reel/456'); });
  const video = f.document.querySelector('video'); video.ended = true; video.currentTime = 10;
  video.dispatchEvent(new f.window.Event('ended')); video.dispatchEvent(new f.window.Event('ended'));
  await f.advance(300);
  assert.equal(moves, 1);
});

test('a buffering clip is held until playback resumes or actually ends', async t => {
  const f = await fixture({ files: ['content.js'] }); t.after(f.close);
  let moves = 0;
  f.document.addEventListener('keydown', () => { moves++; f.window.history.replaceState({}, '', '/reel/456'); });
  const video = f.document.querySelector('video'); video.readyState = 2;
  await f.advance(30000);
  assert.equal(moves, 0);
  assert.equal(f.window.__autoNextApi.status(), 'buffering');
  video.readyState = 4; video.currentTime = 6;
  await f.advance(1000);
  assert.equal(f.window.__autoNextApi.status(), 'ready');
  video.currentTime = 10; video.ended = true; video.dispatchEvent(new f.window.Event('ended'));
  await f.advance(400);
  assert.equal(moves, 1);
});

test('manual navigation remains available when automatic navigation is paused', async t => {
  const f = await fixture({ settings: { autoNext: false }, files: ['content.js'] }); t.after(f.close);
  let moves = 0;
  f.document.addEventListener('keydown', () => { moves++; f.window.history.replaceState({}, '', '/reel/456'); });
  const pending = f.window.__autoNextApi.next(); await f.advance(300); await pending;
  assert.equal(moves, 1);
  assert.equal(f.window.__autoNextApi.status(), 'off');
});

test('disabling restores the original video loop behavior', async t => {
  const f = await fixture({ files: ['content.js'], html: '<article><video loop></video></article>' }); t.after(f.close);
  const video = f.document.querySelector('video');
  assert.equal(video.loop, false);
  await f.window.chrome.storage.sync.set({ enabled: false }); await f.flush();
  assert.equal(video.loop, true);
});

test('re-enabling automation immediately restores the ready status', async t => {
  const f = await fixture({ files: ['content.js'] }); t.after(f.close);
  await f.window.chrome.storage.sync.set({ enabled: false }); await f.flush();
  assert.equal(f.window.__autoNextApi.status(), 'off');
  await f.window.chrome.storage.sync.set({ enabled: true }); await f.flush();
  assert.equal(f.window.__autoNextApi.status(), 'ready');
});
