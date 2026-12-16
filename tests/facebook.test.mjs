import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers/browser.mjs';

async function profileFixture(t, { url = 'https://www.facebook.com/alice', success = true, wrongTarget = false, menuLabel = 'Chặn', includeConfirm = true, successText = 'Bạn đã chặn Alice', target = { key: 'alice', name: 'Alice', url: 'https://www.facebook.com/alice' }, dialogLink = null } = {}) {
  const f = await fixture({ url, html: '<main role="main"><h1>Alice</h1><button aria-label="Xem thêm lựa chọn trong phần cài đặt trang cá nhân">Options</button></main>', files: [] });
  t.after(f.close);
  f.document.cookie = 'c_user=1000; path=/';
  const actions = [];
  f.document.querySelector('button').addEventListener('click', () => {
    actions.push('menu');
    const menu = f.document.createElement('div'); menu.setAttribute('role', 'menu');
    menu.innerHTML = `<button role="menuitem">${menuLabel}</button>`; f.document.body.append(menu);
    menu.querySelector('button').addEventListener('click', () => {
      actions.push('block'); menu.remove();
      const dialog = f.document.createElement('div'); dialog.setAttribute('role', 'dialog');
      const header = wrongTarget ? '<a href="https://www.facebook.com/bob">Alice</a>' : dialogLink ? `<a href="${dialogLink}">Alice</a>` : '<h2>Chặn Alice?</h2>';
      dialog.innerHTML = `${header}<button data-cancel>Hủy</button>${includeConfirm ? '<div role="button" tabindex="0" data-confirm>Xác nhận</div>' : ''}`;
      f.document.body.append(dialog);
      dialog.querySelector('[data-cancel]').addEventListener('click', () => dialog.remove());
      const confirm = dialog.querySelector('[data-confirm]');
      const complete = () => {
        actions.push('confirm');
        if (success) dialog.innerHTML = `<p>${successText}</p>`;
      };
      if (confirm) {
        confirm.addEventListener('click', complete);
        confirm.addEventListener('keydown', event => { if (!event.defaultPrevented && (event.key === 'Enter' || event.key === ' ')) complete(); });
      }
    });
  });
  const request = { operationId: 'profile-test', target, account: '1000', profileUrl: url };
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

for (const key of ['Enter', ' ']) {
  test(`keyboard ${key === ' ' ? 'Space' : key} submission marks confirmation submitted and verifies proof`, async t => {
    const f = await profileFixture(t, { successText: 'You’ve blocked Alice. You can unblock them anytime.' });
    const pending = f.start(); await f.flush();
    const confirm = f.document.querySelector('[data-confirm]');
    confirm.dispatchEvent(new f.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    const result = await pending;
    assert.equal(result.ok, true);
    assert.equal(result.submitted, true);
    assert.deepEqual(f.actions, ['menu', 'block', 'confirm']);
  });
}

test('keyboard submission after an account switch is blocked and reports target-changed', async t => {
  const f = await profileFixture(t);
  const pending = f.start(); await f.flush();
  f.document.cookie = 'c_user=2000; path=/';
  f.document.querySelector('[data-confirm]').dispatchEvent(new f.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  const result = await pending;
  assert.equal(result.error, 'target-changed');
  assert.equal(result.submitted, false);
  assert.deepEqual(f.actions, ['menu', 'block']);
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
  const result = await pending;
  assert.equal(result.ok, false);
  assert.equal(result.error, 'unverified');
  assert.deepEqual(f.actions, ['menu', 'block']);
});

test('redirected numeric profile to vanity URL still matches its target in confirmation', async t => {
  const f = await profileFixture(t, { url: 'https://www.facebook.com/alice', target: { key: 'id:100012345', name: 'Alice', url: 'https://www.facebook.com/profile.php?id=100012345' }, dialogLink: 'https://www.facebook.com/alice' });
  const pending = f.start(); await f.flush();
  f.document.querySelector('[data-confirm]').click();
  const result = await pending;
  assert.equal(result.ok, true);
  assert.equal(result.submitted, true);
});

for (const menuLabel of ['Block messages', 'Chặn tin nhắn']) {
  test(`profile blocking rejects non-account menu item "${menuLabel}"`, async t => {
    const f = await profileFixture(t, { menuLabel });
    const result = await f.start();
    assert.equal(result.ok, false);
    assert.equal(result.error, 'block-unavailable');
    assert.deepEqual(f.actions, ['menu']);
  });
}

test('profile blocking reports confirmation-unavailable and confirmation-expired explicitly', async t => {
  const missing = await profileFixture(t, { includeConfirm: false });
  assert.equal((await missing.start()).error, 'confirmation-unavailable');

  const expired = await profileFixture(t);
  const pending = expired.start(); await expired.flush();
  await expired.advance(120001);
  const result = await pending;
  assert.equal(result.error, 'confirmation-expired');
  assert.equal(result.submitted, false);
});

test('profile URL parsing and Reel target extraction handle /reels, /people, punctuation handles and verified badges', async t => {
  const f = await fixture({ url: 'https://www.facebook.com/reel/123', html: '<main role="main"><article data-reel-id="123"><a href="https://www.facebook.com/alice_creator-1/reels/" aria-label="Avatar link"></a><a href="https://www.facebook.com/alice_creator-1/reels/">Alice Creator<span class="sr-only">Verified account</span></a><video></video></article></main>', files: ['content.js'] });
  t.after(f.close);
  assert.deepEqual({ ...f.window.SyrinNext.facebookProfile('https://www.facebook.com/alice_creator-1/reels/') }, { key: 'alice_creator-1', url: 'https://www.facebook.com/alice_creator-1' });
  assert.deepEqual({ ...f.window.SyrinNext.facebookProfile('https://www.facebook.com/people/Alice-Creator/100012345/') }, { key: 'id:100012345', url: 'https://www.facebook.com/profile.php?id=100012345' });
  assert.equal(f.window.SyrinNext.facebookProfile('https://user:pass@www.facebook.com/alice'), null);
  assert.equal(f.window.SyrinNext.facebookProfile('https://www.facebook.com:8443/alice'), null);
  const extracted = f.window.SyrinFacebook.target(f.window.__autoNextApi.context());
  assert.equal(extracted.key, 'alice_creator-1');
  assert.equal(extracted.name, 'Alice Creator');

  const ambiguous = await fixture({ html: '<main role="main"><article data-reel-id="123"><a href="https://www.facebook.com/alice">Alice</a><a href="https://www.facebook.com/bob">Bob</a><video></video></article></main>', files: ['content.js'] });
  t.after(ambiguous.close);
  ambiguous.document.cookie = 'c_user=1000; path=/';
  const controller = ambiguous.window.SyrinFacebook.create({ api: ambiguous.window.__autoNextApi });
  assert.equal((await controller.block()).error, 'ambiguous-target');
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
