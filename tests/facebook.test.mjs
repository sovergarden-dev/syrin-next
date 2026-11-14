import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers/browser.mjs';

async function profileFixture(t, { success = true, wrongTarget = false } = {}) {
  const f = await fixture({ url: 'https://www.facebook.com/alice', html: '<main><h1>Alice</h1><button aria-label="Xem thêm lựa chọn trong phần cài đặt trang cá nhân">Options</button></main>', files: [] });
  t.after(f.close);
  f.document.cookie = 'c_user=1000; path=/';
  const actions = [];
  f.document.querySelector('button').addEventListener('click', () => {
    actions.push('menu');
    const menu = f.document.createElement('div'); menu.setAttribute('role', 'menu');
    menu.innerHTML = '<button role="menuitem">Chặn</button>'; f.document.body.append(menu);
    menu.querySelector('button').addEventListener('click', () => {
      actions.push('block'); menu.remove();
      const dialog = f.document.createElement('div'); dialog.setAttribute('role', 'dialog');
      dialog.innerHTML = `${wrongTarget ? '<a href="https://www.facebook.com/bob">Alice</a>' : '<h2>Chặn Alice?</h2>'}<button data-cancel>Hủy</button><button data-confirm>Xác nhận</button>`;
      f.document.body.append(dialog);
      dialog.querySelector('[data-cancel]').addEventListener('click', () => dialog.remove());
      dialog.querySelector('[data-confirm]').addEventListener('click', () => {
        actions.push('confirm');
        if (success) dialog.innerHTML = '<p>Bạn đã chặn Alice</p>';
      });
    });
  });
  const request = { operationId: 'profile-test', target: { key: 'alice', name: 'Alice', url: 'https://www.facebook.com/alice' }, account: '1000', profileUrl: 'https://www.facebook.com/alice' };
  return { ...f, actions, request, start: () => f.window.SyrinFacebook.blockProfile(request) };
}

test('profile blocking waits for the native confirmation and verifies its target', async t => {
  const f = await profileFixture(t);
  const pending = f.start(); await f.flush();
  assert.deepEqual(f.actions, ['menu', 'block']);
  f.document.querySelector('[data-confirm]').click();
  const result = await pending;
  assert.equal(result.ok, true);
  assert.equal(result.submitted, true);
  assert.deepEqual(f.actions, ['menu', 'block', 'confirm']);
});

test('cancelling the native confirmation performs no block request', async t => {
  const f = await profileFixture(t);
  const pending = f.start(); await f.flush();
  f.document.querySelector('[data-cancel]').click();
  const result = await pending;
  assert.equal(result.error, 'cancelled'); assert.equal(result.submitted, false);
  assert.deepEqual(f.actions, ['menu', 'block']);
});

test('profile blocking refuses another profile with the same displayed name', async t => {
  const f = await profileFixture(t, { wrongTarget: true });
  const pending = f.start(); await f.flush(); await f.advance(15001);
  assert.equal((await pending).ok, false);
  assert.deepEqual(f.actions, ['menu', 'block']);
});

test('a changed account cannot submit the native confirmation', async t => {
  const f = await profileFixture(t);
  const pending = f.start(); await f.flush();
  f.document.cookie = 'c_user=2000; path=/';
  f.document.querySelector('[data-confirm]').click();
  const result = await pending;
  assert.equal(result.error, 'target-changed'); assert.equal(result.submitted, false);
  assert.deepEqual(f.actions, ['menu', 'block']);
});

test('submitting a block is not success without a target-specific result', async t => {
  const f = await profileFixture(t, { success: false });
  const pending = f.start(); await f.flush();
  f.document.querySelector('[data-confirm]').click(); await f.flush(); await f.advance(15001);
  const result = await pending;
  assert.equal(result.error, 'unverified'); assert.equal(result.submitted, true);
});

test('cancelling after submission reports an unverified result', async t => {
  const f = await profileFixture(t, { success: false });
  const pending = f.start(); await f.flush();
  f.document.querySelector('[data-confirm]').click(); await f.flush();
  assert.equal(f.window.SyrinFacebook.cancelProfile(f.request.operationId).submitted, true);
  assert.equal((await pending).error, 'unverified');
});

test('the source Reel holds playback until its profile operation is cancelled', async t => {
  const f = await fixture({ files: ['content.js'] }); t.after(f.close);
  f.document.cookie = 'c_user=1000; path=/';
  const requests = []; let finish;
  f.window.chrome.runtime.sendMessage = message => {
    requests.push(message);
    if (message.type === 'SN_FB_BLOCK_PROFILE') return new Promise(resolve => { finish = resolve; });
    if (message.type === 'SN_FB_CANCEL_BLOCK') finish({ ok: false, error: 'cancelled' });
    return Promise.resolve({ ok: true });
  };
  const controller = f.window.SyrinFacebook.create({ api: f.window.__autoNextApi });
  const pending = controller.block(); await f.flush();
  assert.equal(f.document.querySelector('video').paused, true);
  assert.equal(f.window.__autoNextApi.status(), 'blocking');
  controller.checkContext(); await f.flush();
  assert.equal(requests.length, 1);
  assert.equal(controller.busy, true);
  controller.cancel();
  assert.equal((await pending).error, 'cancelled');
  assert.equal(requests[1].operationId, requests[0].operationId);
  assert.equal(f.document.querySelector('video').paused, false);
  assert.equal(f.window.__autoNextApi.status(), 'ready');
});

test('a source without an authenticated viewer does not open a profile operation', async t => {
  const f = await fixture({ files: ['content.js'] }); t.after(f.close);
  const controller = f.window.SyrinFacebook.create({ api: f.window.__autoNextApi });
  assert.equal((await controller.block()).error, 'account-unavailable');
  assert.equal(f.messages.some(message => message.type === 'SN_FB_BLOCK_PROFILE'), false);
  assert.equal(f.document.querySelector('video').paused, false);
});
