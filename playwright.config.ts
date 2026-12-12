import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'

const localChrome =
  process.platform === 'win32' && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe')
const engine = process.env.PW_BROWSER ?? 'chromium'
if (engine !== 'chromium' && engine !== 'firefox' && engine !== 'webkit')
  throw new Error('Unsupported PW_BROWSER')

export default defineConfig({
  testDir: 'tests/browser',
  outputDir: 'test-results/' + engine,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  workers: process.env.CI ? 2 : 3,
  timeout: 45_000,
  expect: { timeout: 7000 },
  reporter: [['list']],
  use: {
    browserName: engine,
    channel:
      engine === 'chromium' ? process.env.PW_CHANNEL || (localChrome ? 'chrome' : undefined) : undefined,
    viewport: { width: 1366, height: 920 },
    locale: 'en-US',
    timezoneId: 'Asia/Shanghai',
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    actionTimeout: 6000,
  },
  globalSetup: './tests/browser/start.ts',
})
