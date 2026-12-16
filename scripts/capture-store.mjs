import { chromium, expect } from '@playwright/test';
import { mkdtemp, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const extensionPath = path.resolve(process.env.SYRIN_EXTENSION_PATH || root);
const headless = process.env.SYRIN_HEADED !== '1';
const scratch = await mkdtemp(path.join(tmpdir(), 'syrin-next-store-'));
const output = path.join(root, 'store/screenshots');
await mkdir(output, { recursive: true });
const reelFixture = `<!doctype html><html><head><meta charset="utf-8"><title>Sample Reel</title><style>body{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#0e0d14;color:#f2eff9;font:15px/1.5 system-ui,sans-serif}article{width:380px;height:680px;border-radius:18px;background:linear-gradient(160deg,#25203a,#151320);border:1px solid #373244;position:relative;overflow:hidden;box-shadow:0 24px 64px rgb(0 0 0 / .45)}video{width:100%;height:100%;display:block;object-fit:cover;background:radial-gradient(circle at 50% 35%,#3b2d5c,#171522 70%)}.meta{position:absolute;left:18px;bottom:22px;right:18px}.meta a{color:#f2eff9;font-weight:700;text-decoration:none;display:inline-block;margin-bottom:4px}.meta p{margin:0;color:#c9c2d4;font-size:13px}</style></head><body><main role="main"><article><video muted playsinline></video><div class="meta"><a href="https://www.facebook.com/sample.creator">Sample Creator</a><p>Facebook Reels preview (synthetic fixture)</p></div></article></main></body></html>`;
let context;
const screenshots = [];
try {
  context = await chromium.launchPersistentContext(path.join(scratch, 'profile'), { channel: 'chromium', headless, viewport: { width: 1280, height: 800 }, timezoneId: 'Asia/Bangkok', ignoreDefaultArgs: ['--disable-extensions'], args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`] });
  await context.route(/^https?:\/\//, route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'www.facebook.com' && url.pathname === '/reel/123') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: reelFixture });
    return route.abort();
  });
  const worker = context.serviceWorkers().find(item => item.url().endsWith('/background.js')) || await context.waitForEvent('serviceworker', { predicate: item => item.url().endsWith('/background.js') });
  const extensionId = new URL(worker.url()).host;
  const page = context.pages()[0] || await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html`);
  await expect(page.locator('#enabled')).toBeVisible();
  for (const language of ['vi', 'en']) {
    await page.evaluate(language => chrome.storage.sync.set({ language }), language);
    await page.goto(`chrome-extension://${extensionId}/options.html`);
    await expect(page.locator('html')).toHaveAttribute('lang', language);
    await page.evaluate(() => window.scrollTo(0, 0));
    const settingsPath = path.join(output, `settings.${language}.png`);
    await page.screenshot({ path: settingsPath, animations: 'disabled' });
    screenshots.push(settingsPath);
    const backup = await page.evaluate(async language => {
      await chrome.storage.local.set({ favorites: [
        { id: 'fb:123', page: 'https://www.facebook.com/reel/123', title: language === 'vi' ? 'Clip mẫu 1' : 'Sample clip 1', note: language === 'vi' ? 'Ghi chú mẫu' : 'Sample note', ts: 1 },
        { id: 'fb:456', page: 'https://www.facebook.com/reel/456', title: language === 'vi' ? 'Clip mẫu 2' : 'Sample clip 2', note: '', ts: 2 }
      ] });
      return (await chrome.runtime.sendMessage({ type: 'SN_BACKUP_EXPORT' })).backup;
    }, language);
    await page.goto(`chrome-extension://${extensionId}/options.html#data`);
    await page.locator('#full-backup-file').setInputFiles({ name: 'SyrinNext-sample.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
    await expect(page.locator('#restore-preview')).toBeVisible();
    await expect(page.locator('#notice')).toHaveText('');
    await page.locator('#data').scrollIntoViewIfNeeded();
    const restorePath = path.join(output, `restore.${language}.png`);
    await page.screenshot({ path: restorePath, animations: 'disabled' });
    screenshots.push(restorePath);
    const popupPage = await context.newPage();
    await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
    await expect(popupPage.locator('html')).toHaveAttribute('lang', language);
    await popupPage.addStyleTag({ content: 'html{height:100%;display:grid;place-items:center;background:#0e0d14}body{border:1px solid var(--sn-border);border-radius:var(--sn-radius);box-shadow:var(--sn-shadow)}' });
    const popupPath = path.join(output, `popup.${language}.png`);
    await popupPage.screenshot({ path: popupPath, animations: 'disabled' });
    screenshots.push(popupPath);
    await popupPage.close();
    const hudPage = await context.newPage();
    await hudPage.goto('https://www.facebook.com/reel/123');
    await expect(hudPage.locator('[data-act="block"]')).toBeVisible();
    const hudPath = path.join(output, `hud.${language}.png`);
    await hudPage.screenshot({ path: hudPath, animations: 'disabled' });
    screenshots.push(hudPath);
    await hudPage.close();
  }
  const assets = [];
  for (const file of screenshots) {
    const bytes = await readFile(file);
    const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
    if (width !== 1280 || height !== 800) throw new Error(`Unexpected screenshot dimensions: ${file}`);
    assets.push({ file: path.relative(root, file).replaceAll('\\', '/'), width, height, sha256: createHash('sha256').update(bytes).digest('hex') });
  }
  await mkdir(path.join(root, 'artifacts'), { recursive: true });
  const captureManifest = JSON.parse(await readFile(path.join(extensionPath, 'manifest.json'), 'utf8'));
  await writeFile(path.join(root, 'artifacts/store-capture.json'), JSON.stringify({ at: new Date().toISOString(), browser: context.browser().version(), extensionPath, manifest: captureManifest.version_name || captureManifest.version, syntheticRecords: true, liveAccountUsed: false, assets }, null, 2) + '\n');
  console.log(`Captured ${assets.length} actual UI screenshots at 1280 x 800; no live account used.`);
} finally {
  if (context) {
    await context.unrouteAll({ behavior: 'ignoreErrors' }).catch(() => {});
    for (const openPage of context.pages()) await openPage.close().catch(() => {});
    await context.close().catch(() => {});
  }
  const resolved = await realpath(scratch), temporary = await realpath(tmpdir());
  if (path.dirname(resolved) !== temporary || !path.basename(resolved).startsWith('syrin-next-store-')) throw new Error('Unsafe temporary cleanup path');
  await rm(resolved, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
