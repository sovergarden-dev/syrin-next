import { chromium, expect } from '@playwright/test';
import { mkdtemp, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const extensionPath = path.resolve(process.env.SYRIN_EXTENSION_PATH || root);
const scratch = await mkdtemp(path.join(tmpdir(), 'syrin-next-store-'));
const output = path.join(root, 'store/screenshots');
await mkdir(output, { recursive: true });
let context;
const screenshots = [];
try {
  context = await chromium.launchPersistentContext(path.join(scratch, 'profile'), { channel: 'chromium', headless: true, viewport: { width: 1280, height: 800 }, timezoneId: 'Asia/Bangkok', ignoreDefaultArgs: ['--disable-extensions'], args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`] });
  await context.route(/^https?:\/\//, route => route.abort());
  const page = context.pages()[0];
  await page.goto('chrome://extensions/');
  await page.getByRole('switch', { name: 'Developer mode', exact: true }).setChecked(true);
  await expect(page.getByRole('switch', { name: 'On, extension enabled', exact: true })).toBeChecked();
  const worker = context.serviceWorkers().find(item => item.url().endsWith('/background.js')) || await context.waitForEvent('serviceworker', { predicate: item => item.url().endsWith('/background.js') });
  const extensionId = new URL(worker.url()).host;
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
  }
  const assets = [];
  for (const file of screenshots) {
    const bytes = await readFile(file);
    const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
    if (width !== 1280 || height !== 800) throw new Error(`Unexpected screenshot dimensions: ${file}`);
    assets.push({ file: path.relative(root, file).replaceAll('\\', '/'), width, height, sha256: createHash('sha256').update(bytes).digest('hex') });
  }
  await mkdir(path.join(root, 'artifacts'), { recursive: true });
  await writeFile(path.join(root, 'artifacts/store-capture.json'), JSON.stringify({ at: new Date().toISOString(), browser: context.browser().version(), extensionPath, manifest: JSON.parse(await readFile(path.join(extensionPath, 'manifest.json'), 'utf8')).version_name, syntheticRecords: true, liveAccountUsed: false, assets }, null, 2) + '\n');
  console.log(`Captured ${assets.length} actual UI screenshots at 1280 x 800; no live account used.`);
} finally {
  await context?.close();
  const resolved = await realpath(scratch), temporary = await realpath(tmpdir());
  if (path.dirname(resolved) !== temporary || !path.basename(resolved).startsWith('syrin-next-store-')) throw new Error('Unsafe temporary cleanup path');
  await rm(resolved, { recursive: true });
}
