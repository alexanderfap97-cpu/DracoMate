import {defineConfig, devices} from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: [['list'], ['html', {open: 'never'}]],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://127.0.0.1:4173',
    trace: 'on-first-retry',
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? {executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage']} : {},
  },
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command: 'npm run preview -- --port 4173 --host 127.0.0.1',
        url: 'http://127.0.0.1:4173',
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
      },
  projects: [
    {
      name: 'desktop-1440',
      use: {...devices['Desktop Chrome'], viewport: {width: 1440, height: 900}},
    },
    {
      name: 'tablet-768',
      use: {...devices['iPad Mini'], defaultBrowserType:'chromium', viewport: {width: 768, height: 1024}},
    },
    {
      name: 'mobile-430',
      use: {...devices['Pixel 7'], viewport: {width: 430, height: 932}},
    },
    {
      name: 'mobile-390',
      use: {...devices['iPhone 13'], defaultBrowserType:'chromium', viewport: {width: 390, height: 844}},
    },
    {
      name: 'mobile-360',
      use: {viewport: {width: 360, height: 740}, hasTouch: true, isMobile: true},
    },
    {
      name: 'mobile-320',
      use: {viewport: {width: 320, height: 568}, hasTouch: true, isMobile: true},
    },
  ],
});
