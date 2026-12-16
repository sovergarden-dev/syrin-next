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
  await f.advance(1000);
  assert.equal(clicks, 0);
  assert.equal(video.muted, true);
  activation.hasBeenActive = true;
  await f.advance(1000);
  assert.equal(clicks, 1);
  assert.equal(video.muted, false);
});

test('untrusted synthetic keydown events cannot persist page volume changes', async t => {
  const f = await fixture({ local: { userUnmuted: true, userVolume: 0.5 } }); t.after(f.close);
  const video = f.document.querySelector('video');
  await f.advance(2000);
  const beforeWrites = f.writes.filter(w => w.area === 'local' && 'userVolume' in w.values).length;
  f.document.dispatchEvent(new f.window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
  video.volume = 0.2;
  video.dispatchEvent(new f.window.Event('volumechange'));
  await f.flush();
  assert.equal(f.writes.filter(w => w.area === 'local' && 'userVolume' in w.values).length, beforeWrites);
  assert.equal(f.local.userVolume, 0.5);
});

test('HUD uses split volume buttons and docks with .vertical and .edge-left classes near left edge', async t => {
  const f = await fixture({ settings: { hud: true, language: 'vi' }, local: { hudPos_facebook: { left: 10, top: 200, ax: 20, ay: 215 } } }); t.after(f.close);
  Object.defineProperty(f.window.navigator, 'userActivation', { value: { hasBeenActive: true } });
  const hudHost = [...f.document.documentElement.children].find(el => el.shadowRoot?.querySelector('[data-act="toggle"]'));
  assert.notEqual(hudHost, undefined);
  const shadow = hudHost.shadowRoot;
  assert.equal(shadow.querySelector('[data-act="vol"]'), null);
  const down = shadow.querySelector('[data-act="vol-down"]');
  const up = shadow.querySelector('[data-act="vol-up"]');
  assert.equal(down?.tagName, 'BUTTON');
  assert.equal(up?.tagName, 'BUTTON');
  const video = f.document.querySelector('video');
  video.volume = 0.5;
  down.click(); await f.flush();
  assert.equal(f.local.userVolume, 0.4);
  up.click(); await f.flush();
  assert.equal(f.local.userVolume, 0.5);
  const wrap = shadow.querySelector('.wrap');
  assert.equal(wrap.classList.contains('vertical'), true);
  assert.equal(wrap.classList.contains('edge-left'), true);
});
