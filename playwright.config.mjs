import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  timeout: 60000,
  expect: { timeout: 10000 },
  use: { trace: 'retain-on-failure' },
  reporter: 'list',
  forbidOnly: !!process.env.CI,
  retries: 0,
  outputDir: 'test-results'
});
