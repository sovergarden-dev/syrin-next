import { test, expect, chromium } from '@playwright/test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';

const extensionPath = path.resolve(process.env.SYRIN_EXTENSION_PATH || '.');
const headless = process.env.SYRIN_HEADED !== '1';
const targetManifest = JSON.parse(await readFile(path.join(extensionPath, 'manifest.json'), 'utf8'));
const pinnedId = targetManifest.key ? createHash('sha256').update(Buffer.from(targetManifest.key, 'base64')).digest('hex').slice(0, 32).replace(/[0-9a-f]/g, digit => String.fromCharCode(97 + parseInt(digit, 16))) : null;
let context, extension, extensionId, scratch, unexpectedRequests, phases;

async function phase(name, action) {
  const start = performance.now();
  try { return await test.step(name, action); }
  finally { phases.push({ name, milliseconds: Math.round(performance.now() - start) }); }
}
const facebook = `<!doctype html><html><head><title>Fixture Reel</title><style>body{background:#242424;color:white;font:16px system-ui;margin:0}main{display:flex;justify-content:center}article{width:440px;height:750px;position:relative}video{display:block;width:400px;height:600px;background:#302d40}button{padding:12px}a{color:white}[role=menu],[role=dialog]{position:fixed;left:40px;top:40px;padding:24px;background:#333;z-index:10000}</style></head><body><main role="main"><article><a href="https://www.facebook.com/alice">Alice</a><video></video><button aria-label="More options">Options</button></article></main><script>
document.querySelector('button').onclick=()=>{const menu=document.createElement('div');menu.setAttribute('role','menu');menu.innerHTML='<button role="menuitem">Lưu thước phim</button><button role="menuitem">Báo cáo thước phim</button>';document.body.append(menu);};
document.addEventListener('keydown',event=>{if(event.key==='ArrowDown'){document.body.dataset.next=String(Number(document.body.dataset.next||0)+1);history.replaceState({},'', '/reel/456');}});
</script></body></html>`;

const profile = `<!doctype html><html><body><main><h1>Alice</h1><button aria-label="Xem thêm lựa chọn trong phần cài đặt trang cá nhân">Options</button></main><script>
history.replaceState({}, '', '/alice/');
document.querySelector('button').onclick=()=>{const menu=document.createElement('div');menu.setAttribute('role','menu');menu.innerHTML='<button role="menuitem">Chặn</button>';document.body.append(menu);menu.querySelector('button').onclick=()=>{menu.remove();const dialog=document.createElement('div');dialog.setAttribute('role','dialog');dialog.innerHTML='<h2>Chặn Alice?</h2><button id="cancel">Hủy</button><button id="confirm">Xác nhận</button>';document.body.append(dialog);dialog.querySelector('#cancel').onclick=()=>dialog.remove();dialog.querySelector('#confirm').onclick=()=>{document.body.dataset.blocked='alice';dialog.innerHTML='<p>Bạn đã chặn Alice</p>';};};};
</script></body></html>`;

test.beforeEach(async () => {
  unexpectedRequests = [];
  phases = [];
  context = null; extension = null;
  scratch = await mkdtemp(path.join(tmpdir(), 'syrin-next-browser-'));
  await openFixture(path.join(scratch, 'profile'));
});

async function openFixture(profilePath) {
  context = await phase('launch fresh Chromium profile', () => chromium.launchPersistentContext(profilePath, { channel: 'chromium', headless, ignoreDefaultArgs: ['--disable-extensions'], viewport: { width: 1280, height: 900 }, args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`] }));
  const manager = context.pages()[0] || await context.newPage();
  await manager.goto('about:blank');
  await context.route(/^https?:\/\//, route => {
    const url = new URL(route.request().url());
    if (url.hostname !== 'www.facebook.com' || !/^\/(?:alice\/?|reel\/\d+\/?)$/.test(url.pathname)) {
      unexpectedRequests.push(url.origin + url.pathname);
      return route.abort();
    }
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: url.pathname.startsWith('/alice') ? profile : facebook });
  });
  await context.addCookies([{ name: 'c_user', value: '1000', domain: 'www.facebook.com', path: '/', secure: true }]);
  const isExtensionWorker = candidate => candidate.url().startsWith('chrome-extension://') && candidate.url().endsWith('/background.js');
  await phase('connect extension page to background message API', async () => {
    const worker = context.serviceWorkers().find(isExtensionWorker) || await context.waitForEvent('serviceworker', { predicate: isExtensionWorker });
    extensionId = new URL(worker.url()).host;
    extension = await context.newPage();
    await extension.goto(`chrome-extension://${extensionId}/privacy.html`);
    await expect.poll(() => extension.evaluate(() => chrome.runtime.sendMessage({ type: 'SN_TAB_ID' }))).toMatchObject({ ok: true, tabId: expect.any(Number) });
  });
  await phase('verify installation defaults through Chrome storage', async () => {
    await expect.poll(() => extension.evaluate(async () => (await chrome.storage.sync.get('enabled')).enabled)).toBe(true);
  });
  await extension.evaluate(() => chrome.storage.sync.set({ language: 'vi' }));
  await manager.bringToFront();
}

async function closeFixture() {
  await phase('request shutdown without depending on worker debugging', async () => {
    let timer;
    try {
      await Promise.race([extension?.evaluate(() => chrome.storage.sync.set({ enabled: false })).catch(() => {}), new Promise(resolve => { timer = setTimeout(resolve, 2000); })]);
    } finally { clearTimeout(timer); }
  });
  await phase('close owned context independently of worker state', async () => {
    if (!context) return;
    await context.unrouteAll({ behavior: 'ignoreErrors' }).catch(() => {});
    await Promise.all(context.pages().map(page => page.close().catch(() => {})));
    await context.close();
  });
  context = null; extension = null;
}

test.afterEach(async ({}, info) => {
  try {
    if (info.status !== info.expectedStatus && extension) {
      let timer;
      try {
        const state = await Promise.race([
          extension.evaluate(async () => ({ tabs: (await chrome.tabs.query({})).map(tab => ({ id: tab.id, url: tab.url, status: tab.status, active: tab.active })), local: await chrome.storage.local.get(['fbBlockHistory', 'actLog']) })).catch(error => ({ error: error.message })),
          new Promise(resolve => { timer = setTimeout(() => resolve({ unavailable: 'Extension-page observation exceeded 2000 ms' }), 2000); })
        ]);
        await info.attach('failure-state', { body: JSON.stringify(state, null, 2), contentType: 'application/json' });
      } finally { clearTimeout(timer); }
    }
    await closeFixture();
  } finally {
    const resolved = path.resolve(scratch || '.');
    if (scratch && path.dirname(resolved) === path.resolve(tmpdir()) && path.basename(resolved).startsWith('syrin-next-browser-')) {
      try { await rm(resolved, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
    }
    const timingPath = info.outputPath('phase-timings.json');
    await writeFile(timingPath, JSON.stringify({ headless, phases, unexpectedRequests }, null, 2));
    await info.attach('phase-timings', { path: timingPath, contentType: 'application/json' });
  }
  expect(unexpectedRequests).toEqual([]);
});

test('settings and popup render the Syrin Next identity in both languages', async ({}, info) => {
  const identity = await extension.evaluate(() => ({ id: chrome.runtime.id, key: chrome.runtime.getManifest().key || null }));
  expect(identity.id).toMatch(/^[a-p]{32}$/);
  expect(identity.key).toBe(targetManifest.key || null);
  if (pinnedId) expect(identity.id).toBe(pinnedId);
  const page = context.pages()[0];
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto(`chrome-extension://${extensionId}/options.html`);
  await expect(page.locator('main > #notice')).toHaveCount(1);
  await expect(page.locator('header #notice')).toHaveCount(0);
  await expect(page.locator('#language')).toBeVisible();
  await page.locator('#language').selectOption('en');
  await expect(page.getByRole('heading', { name: 'Syrin Next settings' })).toBeVisible();
  await page.screenshot({ path: info.outputPath('settings-en.png'), fullPage: true });
  await page.locator('#language').selectOption('vi');
  await expect(page.getByRole('heading', { name: 'Cài đặt Syrin Next' })).toBeVisible();
  await expect(page.locator('#help')).toHaveAttribute('href', 'help.html#vi');
  await expect(page.locator('[data-settings="viewing"] input')).toHaveCount(4);
  await expect(page.locator('#autoPip')).toHaveCount(0);
  await expect(page.locator('#holdFast')).not.toBeVisible();
  await page.getByRole('link', { name: 'Nâng cao', exact: true }).click();
  await expect(page.locator('#holdFast')).toBeVisible();
  await page.locator('#advanced > summary').click();
  await page.screenshot({ path: info.outputPath('settings-vi.png'), fullPage: true });
  await page.goto(`chrome-extension://${extensionId}/popup.html`);
  await page.setViewportSize({ width: 380, height: 600 });
  await expect(page.getByRole('heading', { name: 'Syrin Next', exact: true })).toBeVisible();
  await expect(page.locator('#autoNext')).toBeChecked();
  expect(await page.locator('body').evaluate(body => body.getBoundingClientRect().height)).toBeLessThanOrEqual(600);
  await page.screenshot({ path: info.outputPath('popup-vi.png') });
  expect(errors).toEqual([]);
  await page.close();
});

test('the on-video toolbar opens the native profile confirmation and records only confirmed blocks', async ({}, info) => {
  test.setTimeout(90000);
  await extension.evaluate(() => chrome.storage.sync.set({ autoNext: false, adSkip: false }));
  const page = context.pages()[0]; const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('https://www.facebook.com/reel/123');
  const block = page.locator('[data-act="block"]');
  await expect(block).toBeVisible();
  await expect(page.locator('[data-act="toggle"] .toggle-label')).toHaveText('Tự lướt');
  const more = page.locator('[data-act="more"]');
  await more.click();
  await expect(page.locator('[data-act="vol-down"]')).toBeVisible();
  await expect(page.locator('[data-act="vol-up"]')).toBeVisible();
  await expect(page.locator('[data-act="vol"]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('#syrin-more')).toBeHidden();
  await expect(more).toBeFocused();
  await page.screenshot({ path: info.outputPath('hud.png') });
  const [cancelledProfile] = await phase('open cancellable native profile tab', () => Promise.all([context.waitForEvent('page', { timeout: 20000 }), block.click()]));
  await expect(cancelledProfile).toHaveURL('https://www.facebook.com/alice/');
  await expect(cancelledProfile.locator('body')).toContainText('Chặn Alice?');
  await expect(cancelledProfile.locator('body')).not.toHaveAttribute('data-blocked');
  await cancelledProfile.screenshot({ path: info.outputPath('block-confirmation.png') });
  const cancelledTabId = await extension.evaluate(async () => (await chrome.tabs.query({ url: 'https://www.facebook.com/alice/' }))[0].id);
  await cancelledProfile.getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect.poll(() => extension.evaluate(async id => chrome.tabs.get(id).then(() => false, () => true), cancelledTabId)).toBe(true);
  await expect(page.locator('[data-syrin-toast] .sn-toast')).toContainText('Đã hủy thao tác chặn.');
  await expect(block).toBeFocused();
  expect(await extension.evaluate(async () => (await chrome.storage.local.get({ fbBlockHistory: [] })).fbBlockHistory.length)).toBe(0);
  const [confirmedProfile] = await phase('open confirmed native profile tab', () => Promise.all([context.waitForEvent('page', { timeout: 20000 }), block.click()]));
  await expect(confirmedProfile.getByRole('dialog')).toContainText('Chặn Alice?');
  const confirmedTabId = await extension.evaluate(async () => (await chrome.tabs.query({ url: 'https://www.facebook.com/alice/' }))[0].id);
  await confirmedProfile.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  await expect.poll(() => extension.evaluate(async id => chrome.tabs.get(id).then(() => false, () => true), confirmedTabId)).toBe(true);
  await expect.poll(() => extension.evaluate(async () => (await chrome.storage.local.get({ fbBlockHistory: [] })).fbBlockHistory.length)).toBe(1);
  await extension.evaluate(() => chrome.storage.sync.set({ backgroundPlay: true }));
  await expect.poll(() => page.evaluate(() => !!window.__syrinBackgroundPlay)).toBe(true);
  await extension.evaluate(() => chrome.storage.sync.set({ enabled: false }));
  await expect.poll(() => page.evaluate(() => !!window.__syrinBackgroundPlay)).toBe(false);
  await extension.evaluate(() => chrome.storage.sync.set({ enabled: true, backgroundPlay: false }));
  expect(errors).toEqual([]);
  await page.close();
});

test('real Document PiP follows a replacement media stream while lite mode is enabled', async () => {
  const page = context.pages()[0];
  await page.goto('https://www.facebook.com/reel/789');
  await expect(page.locator('[data-act="pip"]')).toBeVisible();
  const getTab = () => extension.evaluate(async () => (await chrome.tabs.query({ url: 'https://www.facebook.com/reel/78*' }))[0]?.id);
  const tabId = await getTab();
  await extension.evaluate(async tabId => chrome.scripting.executeScript({ target: { tabId }, func: async () => {
    const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 480;
    const ctx = canvas.getContext('2d'); let count = 0;
    const draw = () => { ctx.fillStyle = '#6949a8'; ctx.fillRect(0, 0, 320, 480); ctx.fillStyle = 'white'; ctx.fillText(String(count++), 50, 50); };
    draw(); window.fixtureDraw = setInterval(draw, 100);
    const video = document.querySelector('video'); video.muted = true; video.srcObject = canvas.captureStream(10); await video.play();
  } }), tabId);
  await page.locator('[data-act="pip"]').click();
  const pipState = () => extension.evaluate(async tabId => (await chrome.scripting.executeScript({ target: { tabId }, func: () => {
    const video = window.documentPictureInPicture?.window?.document.querySelector('video');
    return video?.srcObject ? { id: video.srcObject.id, width: video.videoWidth, paused: video.paused, live: video.srcObject.getVideoTracks().length > 0 && video.srcObject.getVideoTracks().every(track => track.readyState === 'live') } : null;
  } }))[0].result, tabId);
  await expect.poll(pipState).toMatchObject({ width: 320, live: true });
  await page.evaluate(() => document.querySelector('video').pause());
  await expect.poll(pipState).toMatchObject({ paused: true });
  await page.evaluate(() => document.querySelector('video').play());
  await expect.poll(pipState).toMatchObject({ paused: false });
  const first = await pipState();
  await extension.evaluate(() => chrome.storage.sync.set({ liteMode: true }));
  await extension.evaluate(async tabId => chrome.scripting.executeScript({ target: { tabId }, func: async () => {
    clearInterval(window.fixtureDraw);
    const old = document.querySelector('video');
    const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 480;
    const ctx = canvas.getContext('2d'); let count = 0;
    const draw = () => { ctx.fillStyle = '#295f60'; ctx.fillRect(0, 0, 320, 480); ctx.fillStyle = 'white'; ctx.fillText(String(count++), 80, 80); };
    draw(); window.fixtureDraw = setInterval(draw, 100);
    const video = document.createElement('video'); video.muted = true; video.srcObject = canvas.captureStream(10); old.replaceWith(video); history.replaceState({}, '', '/reel/790'); await video.play();
  } }), tabId);
  await expect.poll(async () => (await pipState())?.id).not.toBe(first.id);
  await expect.poll(pipState).toMatchObject({ width: 320, live: true });
  await extension.evaluate(async tabId => chrome.scripting.executeScript({ target: { tabId }, func: () => { window.documentPictureInPicture.window.close(); clearInterval(window.fixtureDraw); } }), tabId);
  await phase('observe Document PiP closure', () => expect.poll(pipState).toBe(null));
  await expect.poll(() => page.evaluate(() => {
    const video = document.querySelector('video');
    return { paused: video.paused, live: video.srcObject.getVideoTracks().length > 0 && video.srcObject.getVideoTracks().every(track => track.readyState === 'live') };
  })).toEqual({ paused: false, live: true });
  await extension.evaluate(() => chrome.storage.sync.set({ liteMode: false }));
  await page.close();
});

test('real Chrome storage preserves legacy records and accepts chunked long-ID snapshots', async () => {
  const result = await extension.evaluate(async () => {
    const favorite = { id: 'fb:123', page: 'https://www.facebook.com/reel/123', title: 'Legacy favorite', note: 'Keep this note' };
    await chrome.storage.local.set({ syrinDataVersion: 0, favorites: [favorite], blockedAuthors: [{ key: 'fb:alice', author: 'alice', platform: 'facebook' }] });
    const favorites = Array.from({ length: 400 }, (_, index) => {
      const id = String(7000000000000000000n + BigInt(index));
      return { id: `tt:${id}`, page: `https://www.tiktok.com/@creator/video/${id}`, title: `Clip ${index}` };
    });
    const saved = await chrome.runtime.sendMessage({ type: 'SN_COLLECTION_EDIT', collection: 'favorites', upserts: favorites, remove: [] });
    const local = await chrome.storage.local.get(['favorites', 'syrinLegacyBackup']);
    const sync = await chrome.storage.sync.get(null);
    return { saved, favorites: local.favorites.length, backupNote: local.syrinLegacyBackup.favorites[0].note, chunks: Object.entries(sync).filter(([key]) => key.startsWith('syrinSyncData_')).map(([key, value]) => new TextEncoder().encode(key + JSON.stringify(value)).length) };
  });
  expect(result.saved).toMatchObject({ ok: true, synced: true });
  expect(result.favorites).toBe(401);
  expect(result.backupNote).toBe('Keep this note');
  expect(result.chunks.length).toBeGreaterThan(1);
  expect(Math.max(...result.chunks)).toBeLessThanOrEqual(8192);
});

test('a full backup moves to a fresh profile only after preview confirmation and retains recovery data', async ({}, info) => {
  test.setTimeout(90000);
  await extension.evaluate(async () => {
    await chrome.storage.sync.set({ autoNext: false, endOffset: 1.5, language: 'vi' });
    await chrome.storage.local.set({ favorites: [{ id: 'fb:123', page: 'https://www.facebook.com/reel/123', title: 'Mục từ bản sao', note: 'Ghi chú tiếng Việt 🎬', ts: 10 }], userVolume: 0.6, fbBlockHistory: [{ operationId: 'fixture-history', key: 'alice', profile: 'https://www.facebook.com/alice', name: 'Alice', at: 20, account: '1000', verified: true }] });
  });
  const source = context.pages()[0];
  await source.goto(`chrome-extension://${extensionId}/options.html#data`);
  const downloadEvent = source.waitForEvent('download');
  await source.locator('#export-full-backup').click();
  const download = await downloadEvent;
  const backupPath = path.join(scratch, 'portable.json');
  await download.saveAs(backupPath);
  const saved = JSON.parse(await readFile(backupPath, 'utf8'));
  expect(saved).toMatchObject({ product: 'Syrin Next', kind: 'full-backup', format: 1, settings: { autoNext: false } });
  await phase('close the source profile before restoring into a fresh profile', closeFixture);
  await openFixture(path.join(scratch, 'restore-target'));
  await extension.evaluate(() => chrome.storage.local.set({ favorites: [{ id: 'fb:456', page: 'https://www.facebook.com/reel/456', title: 'Mục đang có', note: 'Giữ nguyên', ts: 5 }] }));
  const target = context.pages()[0];
  await target.goto(`chrome-extension://${extensionId}/options.html#data`);
  await target.locator('#full-backup-file').setInputFiles(backupPath);
  await expect(target.locator('#restore-preview')).toBeVisible();
  await expect(target.locator('#restore-summary')).toContainText('1 yêu thích');
  await expect(target.locator('#cancel-restore')).toBeFocused();
  expect(await extension.evaluate(async () => (await chrome.storage.sync.get('autoNext')).autoNext)).toBe(true);
  await target.locator('#language').selectOption('en');
  await expect(target.locator('#restore-summary')).toContainText(/1 favorite\b/);
  await expect(target.locator('#restore-preview')).toBeVisible();
  await target.locator('#language').selectOption('vi');
  await expect(target.locator('#restore-summary')).toContainText('1 yêu thích');
  await target.locator('#cancel-restore').click();
  await expect(target.locator('#restore-preview')).toBeHidden();
  expect(await extension.evaluate(async () => (await chrome.storage.local.get('favorites')).favorites.map(item => item.id))).toEqual(['fb:456']);
  await target.locator('#full-backup-file').setInputFiles({ name: 'unsupported.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...saved, format: 99 })) });
  await expect(target.locator('#notice')).toContainText('File không phải bản sao đầy đủ');
  await expect(target.locator('#restore-preview')).toBeHidden();
  await target.locator('#import-file').setInputFiles(backupPath);
  await expect(target.locator('#restore-preview')).toBeVisible();
  await expect(target.locator('#notice')).toHaveText('');
  await target.screenshot({ path: info.outputPath('restore-preview-vi.png'), fullPage: true });
  await target.locator('#apply-restore').click();
  await expect(target.locator('#notice')).toContainText('Đã khôi phục');
  const restored = await extension.evaluate(async () => ({ sync: await chrome.storage.sync.get(['autoNext', 'endOffset']), local: await chrome.storage.local.get(['favorites', 'userVolume', 'fbBlockHistory', 'fbImportedBlockHistory']) }));
  expect(restored.sync).toEqual({ autoNext: false, endOffset: 1.5 });
  expect(restored.local.favorites.map(item => [item.id, item.note])).toEqual([['fb:456', 'Giữ nguyên'], ['fb:123', 'Ghi chú tiếng Việt 🎬']]);
  expect(restored.local.userVolume).toBe(0.6);
  expect(restored.local.fbBlockHistory).toBeUndefined();
  expect(restored.local.fbImportedBlockHistory).toHaveLength(1);
  expect(restored.local.fbImportedBlockHistory[0]).toMatchObject({ verified: false, imported: true, account: '1000' });
  await target.getByRole('link', { name: 'Nhật ký chặn Facebook', exact: true }).click();
  await expect(target.locator('#block-history')).toContainText('Lịch sử nhập lại');
  await target.getByRole('link', { name: 'Dữ liệu & chẩn đoán', exact: true }).click();
  const recoveryEvent = target.waitForEvent('download');
  await target.locator('#export-restore-recovery').click();
  const recoveryPath = path.join(scratch, 'recovery.json');
  await (await recoveryEvent).saveAs(recoveryPath);
  const recovery = JSON.parse(await readFile(recoveryPath, 'utf8'));
  expect(recovery.settings.autoNext).toBe(true);
  expect(recovery.collections.favorites.map(item => item.id)).toEqual(['fb:456']);
});

test('local cleanup exports before deletion, preserves confirmed blocks and protects incomplete restores', async ({}, info) => {
  await extension.evaluate(() => chrome.storage.local.set({
    fbImportedBlockHistory: [{ operationId: 'imported', key: 'alice', profile: 'https://www.facebook.com/alice', name: 'Alice', at: 20, account: '1000', imported: true, verified: false }],
    fbBlockHistory: [{ operationId: 'confirmed', key: 'bob', profile: 'https://www.facebook.com/bob', name: 'Bob', at: 10, account: '1000', verified: true }],
    favorites: [{ id: 'fb:123', page: 'https://www.facebook.com/reel/123', title: 'Keep', ts: 1 }],
    seenIds: ['fb:123'], dlDone: { 'fb:123': 10 },
    syrinRestoreRecovery: { kind: 'full-backup', settings: { enabled: true } }
  }));
  const page = context.pages()[0];
  await page.goto(`chrome-extension://${extensionId}/options.html#data`);
  await page.locator('#retained-data > summary').click();
  await expect(page.locator('#cleanup-summary')).toHaveText('1 mục trong nhóm đã chọn.');
  const exported = page.waitForEvent('download');
  await page.locator('#export-retained').click();
  const file = path.join(scratch, 'before-cleanup.json');
  await (await exported).saveAs(file);
  expect(JSON.parse(await readFile(file, 'utf8')).blockHistory).toHaveLength(2);
  await page.locator('#delete-retained').click();
  await expect(page.getByRole('dialog')).toContainText('Không thể hoàn tác');
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Hủy', exact: true })).toBeFocused();
  await page.getByRole('dialog').getByRole('button', { name: 'Hủy', exact: true }).click();
  expect(await extension.evaluate(async () => (await chrome.storage.local.get('fbImportedBlockHistory')).fbImportedBlockHistory)).toHaveLength(1);
  await page.locator('#delete-retained').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await extension.evaluate(async () => {
    const { fbImportedBlockHistory } = await chrome.storage.local.get('fbImportedBlockHistory');
    await chrome.storage.local.set({ fbImportedBlockHistory: [...fbImportedBlockHistory, { ...fbImportedBlockHistory[0], operationId: 'newer-import' }] });
  });
  await page.getByRole('dialog').getByRole('button', { name: 'Xóa nhóm đã chọn', exact: true }).click();
  await expect(page.locator('#notice')).toContainText('Dữ liệu đã thay đổi');
  expect(await extension.evaluate(async () => (await chrome.storage.local.get('fbImportedBlockHistory')).fbImportedBlockHistory)).toHaveLength(2);
  await page.locator('#delete-retained').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Xóa nhóm đã chọn', exact: true }).click();
  await expect(page.locator('#notice')).toHaveText('Đã xóa nhóm dữ liệu đã chọn trên máy.');
  const data = await extension.evaluate(() => chrome.storage.local.get(['fbImportedBlockHistory', 'fbBlockHistory', 'favorites', 'syrinRestoreRecovery']));
  expect(data.fbImportedBlockHistory).toBeUndefined();
  expect(data.fbBlockHistory[0].operationId).toBe('confirmed');
  expect(data.favorites[0].title).toBe('Keep');
  expect(data.syrinRestoreRecovery.kind).toBe('full-backup');
  await page.locator('#cleanup-group').selectOption('restoreBackup');
  await extension.evaluate(() => chrome.storage.local.set({ syrinRestorePending: { kind: 'full-backup' } }));
  await expect(page.locator('#delete-retained')).toBeDisabled();
  await expect(page.locator('#cleanup-summary')).toContainText('Hoàn tất hoặc dừng');
  await page.locator('#clear-seen').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').locator('button.danger, button').last().click();
  await expect.poll(() => extension.evaluate(() => chrome.storage.local.get(['seenIds', 'dlDone']))).toEqual({ seenIds: [], dlDone: {} });
  await page.locator('#language').selectOption('en');
  await expect(page.locator('#cleanup-summary')).toContainText('Complete or cancel');
  await page.screenshot({ path: info.outputPath('local-cleanup-en.png'), fullPage: true });
});

test('private library editing, reordering and playback stay in the extension page', async () => {
  await extension.evaluate(async () => {
    await chrome.storage.sync.set({ advancedLibrary: false, autoNext: false, adSkip: false });
    await chrome.storage.local.set({ favorites: [{ id: 'fb:123', page: 'https://www.facebook.com/reel/123', title: 'First favorite' }, { id: 'fb:456', page: 'https://www.facebook.com/reel/456', title: 'Second favorite' }] });
  });
  const options = context.pages()[0];
  await options.goto(`chrome-extension://${extensionId}/options.html#library`);
  const favorite = options.locator('[data-favorite-id="fb:123"]');
  await favorite.getByRole('button', { name: 'Ghi chú', exact: true }).click();
  const noteDialog = options.getByRole('dialog');
  await expect(noteDialog).toBeVisible();
  await noteDialog.locator('input, textarea').first().fill('Private library note');
  await noteDialog.locator('button').last().click();
  await expect(favorite).toContainText('Private library note');
  await extension.evaluate(() => chrome.storage.sync.set({ advancedLibrary: true }));
  await options.reload();
  await expect(favorite.getByRole('button', { name: 'Lên', exact: true })).toBeVisible();
  await favorite.getByRole('button', { name: 'Lên', exact: true }).click();
  await expect(options.locator('#favorite-list .item').first()).toHaveAttribute('data-favorite-id', 'fb:123');
  const reel = await context.newPage(); await reel.goto('https://www.facebook.com/reel/123');
  await expect(reel.locator('[data-act="fav"]')).toHaveCount(1);
  const tabId = await extension.evaluate(async () => (await chrome.tabs.query({ url: 'https://www.facebook.com/reel/123' }))[0].id);
  await options.locator('#library > summary').click();
  await extension.evaluate(tabId => chrome.tabs.sendMessage(tabId, { type: 'VIP_ACTION', action: 'favlist' }), tabId);
  await expect(options.locator('#source-tab')).toBeVisible();
  await expect(options.locator('#source-tab')).toHaveValue(String(tabId));
  const visibleToWebsite = await reel.evaluate(() => {
    const texts = [];
    function read(root) { texts.push(root.textContent || ''); for (const element of root.querySelectorAll('*')) if (element.shadowRoot) read(element.shadowRoot); }
    read(document.documentElement); return texts.join('\n');
  });
  expect(visibleToWebsite).not.toContain('Private library note');
  await options.bringToFront();
  await options.getByRole('button', { name: 'Phát tất cả', exact: true }).click();
  await expect.poll(() => extension.evaluate(async () => (await chrome.storage.local.get('favQueue')).favQueue?.active)).toBe(true);
  const queue = await extension.evaluate(async () => (await chrome.storage.local.get('favQueue')).favQueue);
  expect(queue.ownerTabId).toBe(tabId);
  expect(queue.pages).toEqual(['https://www.facebook.com/reel/123', 'https://www.facebook.com/reel/456']);
  await options.bringToFront();
  await options.getByRole('button', { name: 'Dừng playlist', exact: true }).click();
  await expect.poll(() => extension.evaluate(async () => (await chrome.storage.local.get('favQueue')).favQueue)).toBeUndefined();
  await options.close(); await reel.close();
});
