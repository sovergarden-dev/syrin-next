import { defineConfig } from '@playwright/test';

if (process.env.PLAYWRIGHT_DISABLE_SERVICE_WORKER_NETWORK == null) process.env.PLAYWRIGHT_DISABLE_SERVICE_WORKER_NETWORK = '1';

export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  timeout: 60000,
  expect: { timeout: 10000 },
  use: { trace: process.env.SYRIN_TRACE === '1' ? 'retain-on-failure' : 'off' },
  reporter: 'list',
  forbidOnly: !!process.env.CI,
  retries: 0,
  outputDir: 'test-results'
});
