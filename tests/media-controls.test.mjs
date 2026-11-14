import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers/browser.mjs';

test('legacy auto-PiP settings never open a window when the tab is hidden', async t => {
  const f = await fixture({ settings: { autoPip: true } }); t.after(f.close);
  let requests = 0;
  f.document.querySelector('video').requestPictureInPicture = async () => { requests++; };
  Object.defineProperty(f.document, 'visibilityState', { value: 'hidden', configurable: true });
  Object.defineProperty(f.document, 'hidden', { value: true, configurable: true });
  f.document.dispatchEvent(new f.window.Event('visibilitychange'));
  for (const { fn } of f.intervals.values()) fn();
  await f.flush();
  assert.equal(requests, 0);
});

test('synthetic navigation cannot authorize unmuting, but real user activation can', async t => {
  const f = await fixture({ html: '<article><a href="/alice">Alice</a><video muted></video><button aria-label="Unmute">Unmute</button></article>', local: { userUnmuted: true, userVolume: 0.6 } }); t.after(f.close);
  const activation = { hasBeenActive: false };
  Object.defineProperty(f.window.navigator, 'userActivation', { value: activation });
  const video = f.document.querySelector('video'); video.muted = true;
  let clicks = 0;
  f.document.querySelector('button[aria-label="Unmute"]').addEventListener('click', () => { clicks++; video.muted = false; });
  video.dispatchEvent(new f.window.PointerEvent('pointerdown', { bubbles: true }));
  const tick = [...f.intervals.values()].find(interval => interval.ms === 800).fn;
  tick();
  assert.equal(clicks, 0);
  assert.equal(video.muted, true);
  activation.hasBeenActive = true;
  tick();
  assert.equal(clicks, 1);
  assert.equal(video.muted, false);
});
