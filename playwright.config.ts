import { defineConfig, devices } from '@playwright/test';

const port = process.env.QR_SNIP_TEST_PORT ?? '43174';
const baseURL = 'http://127.0.0.1:' + port;

export default defineConfig({
  testDir: './e2e/tests',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: process.env.CI ? [['line'], ['html', { open: 'never' }]] : 'list',
  outputDir: 'test-results',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  webServer: {
    command: 'node e2e/server.mjs',
    url: baseURL + '/e2e/fixtures/gallery.html',
    env: { QR_SNIP_TEST_PORT: port },
    reuseExistingServer: false,
    timeout: 15_000,
  },
  projects: [
    {
      name: 'chromium-harness',
      testIgnore: /extension\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], permissions: ['clipboard-read', 'clipboard-write'] },
    },
    {
      name: 'firefox-harness',
      testIgnore: /extension\.spec\.ts/,
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'chromium-extension',
      testMatch: /extension\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
