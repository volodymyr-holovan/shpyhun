import { defineConfig, devices } from '@playwright/test';

const PORT = 4174;

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: { timeout: 5_000 },
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    locale: 'uk-UA',
  },
  // The production build is what users get: CSP, service worker, one chunk.
  webServer: {
    command: `npx vite build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    // Online Mafia is hidden in release builds until it is finished; the tests build it in.
    env: { VITE_MAFIA_ONLINE: '1' },
    timeout: 120_000,
  },
  projects: [
    { name: 'android-chrome', use: { ...devices['Pixel 7'], channel: 'chrome' } },
    { name: 'iphone-webkit', use: { ...devices['iPhone 13'] } },
    { name: 'desktop-chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1366, height: 768 } } },
    { name: 'desktop-firefox', use: { ...devices['Desktop Firefox'] } },
  ],
});
