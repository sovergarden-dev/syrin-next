import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers/browser.mjs';

test('a sponsored label in a neighboring reel cannot skip the current reel', async t => {
  const f = await fixture({ settings: { adSkip: true }, files: ['content.js'], html: '<main><article><a href="/alice">Alice</a><video></video></article><article><span>Sponsored</span><video></video></article></main>' }); t.after(f.close);
  let moves = 0; f.document.addEventListener('keydown', () => moves++);
  await f.advance(3500);
  assert.equal(moves, 0);
  const current = f.document.querySelector('article');
  current.insertAdjacentHTML('beforeend', '<div data-ad-preview="message"><span>Sponsored</span></div><div role="comment"><span>Được tài trợ</span></div>');
  f.document.querySelectorAll('article')[1].append(f.document.createTextNode('Sponsored'));
  await f.flush(); await f.advance(1500);
  assert.equal(moves, 0);
});

for (const change of ['insert', 'text', 'visibility']) {
  test(`a late sponsored label triggers one navigation after ${change}`, async t => {
    const f = await fixture({ settings: { autoNext: false, adSkip: true }, files: ['content.js'] }); t.after(f.close);
    const article = f.document.querySelector('article');
    const label = f.document.createElement('span');
    if (change === 'text') { label.textContent = 'Loading'; article.append(label); }
    if (change === 'visibility') { label.textContent = 'Sponsored'; label.style.display = 'none'; article.append(label); }
    let moves = 0;
    f.document.addEventListener('keydown', () => { moves++; label.remove(); f.window.history.replaceState({}, '', '/reel/456'); });
    await f.flush(); await f.advance(5000);
    assert.equal(moves, 0);
    if (change === 'insert') { label.textContent = 'Sponsored'; article.append(label); }
    if (change === 'text') label.firstChild.data = 'Sponsored';
    if (change === 'visibility') label.style.display = '';
    await f.flush(); await f.advance(1500);
    assert.equal(moves, 1);
    await f.advance(4000);
    assert.equal(moves, 1);
  });
}

test('late ad detection follows a replacement container and respects master disable', async t => {
  const f = await fixture({ settings: { autoNext: false, adSkip: true }, files: ['content.js'] }); t.after(f.close);
  await f.advance(5000);
  const old = f.document.querySelector('article'), replacement = f.document.createElement('article');
  replacement.append(f.document.querySelector('video')); old.replaceWith(replacement);
  let moves = 0;
  f.document.addEventListener('keydown', () => { moves++; replacement.querySelector('span')?.remove(); f.window.history.replaceState({}, '', '/reel/456'); });
  await f.flush(); await f.advance(1000);
  old.innerHTML = '<span>Sponsored</span>';
  await f.flush(); await f.advance(500);
  assert.equal(moves, 0);
  await f.window.chrome.storage.sync.set({ enabled: false });
  replacement.insertAdjacentHTML('beforeend', '<span>Sponsored</span>');
  await f.flush(); await f.advance(2000);
  assert.equal(moves, 0);
  await f.window.chrome.storage.sync.set({ enabled: true }); await f.advance(5000);
  assert.equal(moves, 1);
  replacement.insertAdjacentHTML('beforeend', '<span>Sponsored</span>');
  await f.flush(); await f.advance(1500);
  assert.equal(moves, 2);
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

for (const [label, markup] of [
  ['split spans with hidden decoy', '<span class="ad"><span>S</span><span style="display:none">x</span><span>pon</span><span style="opacity:0">y</span><span>sored</span></span>'],
  ['aria-label badge', '<a href="https://www.facebook.com/ads/about" aria-label="Sponsored">Ad</a>'],
  ['trailing dot Vietnamese label', '<span>Được tài trợ ·</span>'],
  ['Vietnamese advertisement label', '<span>Quảng cáo</span>']
]) {
  test(`sponsored detection skips ${label}`, async t => {
    const f = await fixture({ settings: { autoNext: false, adSkip: true }, files: ['content.js'], html: `<main><article><a href="/alice">Alice</a>${markup}<video></video></article></main>` }); t.after(f.close);
    let moves = 0;
    f.document.addEventListener('keydown', () => { moves++; f.window.history.replaceState({}, '', '/reel/456'); });
    await f.advance(2000);
    assert.equal(moves, 1);
  });
}

test('hidden visibility or zero-opacity sponsored decoys never trigger a skip', async t => {
  const f = await fixture({ settings: { autoNext: false, adSkip: true }, files: ['content.js'], html: '<main><article><span style="visibility:hidden">Sponsored</span><span style="opacity:0">Được tài trợ</span><video></video></article></main>' }); t.after(f.close);
  let moves = 0; f.document.addEventListener('keydown', () => moves++);
  await f.advance(4000);
  assert.equal(moves, 0);
});

test('sponsored skip retries after post-auto-next cooldown and is not blocked by MSE stalled at readyState 4', async t => {
  const f = await fixture({ settings: { autoNext: true, adSkip: true }, files: ['content.js'] }); t.after(f.close);
  let moves = 0;
  f.document.addEventListener('keydown', () => {
    moves++;
    if (moves === 1) {
      f.window.history.replaceState({}, '', '/reel/456');
      f.document.querySelector('article').insertAdjacentHTML('beforeend', '<span id="ad-label">Sponsored</span>');
      f.document.querySelector('video').dispatchEvent(new f.window.Event('stalled'));
    } else {
      f.document.querySelector('#ad-label')?.remove();
      f.window.history.replaceState({}, '', '/reel/789');
    }
  });
  const video = f.document.querySelector('video'); video.ended = true; video.currentTime = 10;
  video.dispatchEvent(new f.window.Event('ended'));
  await f.advance(400);
  assert.equal(moves, 1);
  await f.advance(4000);
  assert.equal(moves, 2);
});

test('action holds suppress ad-skip navigation and phantom toasts until released', async t => {
  const f = await fixture({ settings: { autoNext: false, adSkip: true }, files: ['content.js'], html: '<main><article><span>Sponsored</span><video></video></article></main>' }); t.after(f.close);
  const toasts = []; f.window.__anToast = msg => toasts.push(msg);
  let moves = 0; f.document.addEventListener('keydown', () => { moves++; f.window.history.replaceState({}, '', '/reel/456'); });
  const release = f.window.__autoNextApi.hold('controls');
  await f.advance(4000);
  assert.equal(moves, 0);
  assert.deepEqual(toasts, []);
  release();
  await f.advance(2000);
  assert.equal(moves, 1);
});

test('exhausted navigation strategies halt per clip instead of looping navigation-failed forever', async t => {
  const f = await fixture({ settings: { autoNext: true, adSkip: false }, files: ['content.js'] }); t.after(f.close);
  const video = f.document.querySelector('video'); video.ended = true; video.currentTime = 10;
  video.dispatchEvent(new f.window.Event('ended'));
  await f.advance(15000);
  assert.equal(f.window.__autoNextApi.status(), 'navigation-failed');
  const firstFailReports = f.messages.filter(m => m.type === 'SN_DIAGNOSTIC_RECORD' && m.event?.code === 'NAVIGATION_FAILED').length;
  assert.equal(firstFailReports, 1);
  await f.advance(15000);
  assert.equal(f.messages.filter(m => m.type === 'SN_DIAGNOSTIC_RECORD' && m.event?.code === 'NAVIGATION_FAILED').length, 1);
});

test('Vietnamese skip badge for local skip list never says blocked on Facebook', async t => {
  const f = await fixture({ settings: { autoNext: true, showSkipBadge: true, language: 'vi' }, local: { blockedAuthors: [{ key: 'fb:alice', author: 'alice', platform: 'facebook', ts: 1 }] }, files: ['content.js'] }); t.after(f.close);
  await f.advance(1500);
  const host = f.document.querySelector('[data-syrin-badge]');
  assert.notEqual(host, null);
  const badgeText = (host.shadowRoot?.textContent || host.textContent || '').toLowerCase();
  assert.equal(badgeText.includes('danh sách chặn'), false);
  assert.equal(badgeText.includes('bỏ qua'), true);
});
