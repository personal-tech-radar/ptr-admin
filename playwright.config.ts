import { defineConfig, devices } from '@playwright/test';

const stackMode = process.env['PLAYWRIGHT_STACK_MODE'] === '1';
const baseURL =
  process.env['PLAYWRIGHT_BASE_URL'] ??
  (stackMode ? 'http://localhost:4301' : 'http://localhost:4200');

export default defineConfig({
  testDir: './e2e',
  reporter: 'list',
  use: {
    baseURL,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile-chromium', use: { ...devices['iPhone 13'], browserName: 'chromium' } },
  ],
  webServer: stackMode
    ? undefined
    : {
        command: 'CI=true npm start',
        url: `${baseURL}/login`,
        reuseExistingServer: true,
        timeout: 120_000,
      },
});
