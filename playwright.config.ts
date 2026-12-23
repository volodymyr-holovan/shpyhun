import { defineConfig, devices } from '@playwright/test';

// Another port (E2E_PORT=4175) gets its own build folder, so two runs can go side by side.
const PORT = Number(process.env.E2E_PORT ?? 4174);
const OUT = PORT === 4174 ? 'dist' : `node_modules/.tmp/dist-${PORT}`;

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: PORT === 4174 ? 'test-results' : `test-results-${PORT}`,
  timeout: 60_000,
  // An upper bound only: several online phones run at once, and a loaded machine answers late.
  expect: { timeout: 10_000 },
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
    command: `npx vite build --outDir ${OUT} --emptyOutDir && npx vite preview --outDir ${OUT} --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    // A made-up public address: what shared links start with.
    env: { VITE_PUBLIC_URL: 'https://games.example/shpyhun/' },
    timeout: 120_000,
  },
  projects: [
    { name: 'android-chrome', use: { ...devices['Pixel 7'], channel: 'chrome' } },
    { name: 'iphone-webkit', use: { ...devices['iPhone 13'] } },
    { name: 'desktop-chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1366, height: 768 } } },
    { name: 'desktop-firefox', use: { ...devices['Desktop Firefox'] } },
  ],
});
