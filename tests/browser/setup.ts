import { test as base, expect, type Page } from '@playwright/test'
export { expect }
export const test = base.extend<{ checked: void }>({
  baseURL: async ({}, use) => {
    await use(process.env.B100_TEST_SITE)
  },
  checked: [
    async ({ page, baseURL }, use) => {
      const unexpected: string[] = []
      const origin = new URL(baseURL!).origin
      page.on('pageerror', (e) => unexpected.push(e.message))
      await page.route('**/*', async (route) => {
        const url = new URL(route.request().url())
        if (url.origin !== origin) {
          unexpected.push(url.origin)
          return route.abort()
        }
        await route.continue()
      })
      await use()
      expect(unexpected, 'No uncaught errors or non-local requests').toEqual([])
    },
    { auto: true },
  ],
})
export async function open(page: Page, route = '') {
  const response = await page.goto('./' + route)
  expect(response?.status()).toBe(200)
  await ready(page)
}
export async function ready(page: Page) {
  await page.waitForLoadState('load')
  await page.locator('astro-island[ssr]:not([client="visible"])').first().waitFor({ state: 'detached' })
  await page.evaluate(() => document.fonts.ready)
}
export function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}
export async function fits(page: Page) {
  const widths = await page.evaluate(() => [
    document.documentElement.clientWidth,
    document.documentElement.scrollWidth,
  ])
  expect(widths[1], page.url()).toBeLessThanOrEqual(widths[0])
}
export async function switchLanguage(page: Page, to: 'English' | '简体中文') {
  await page.locator('.languages summary').click()
  await page.getByRole('link', { name: to, exact: true }).click()
  await ready(page)
  await expect(page.locator('html')).toHaveAttribute('lang', to === 'English' ? 'en' : 'zh-CN')
}
