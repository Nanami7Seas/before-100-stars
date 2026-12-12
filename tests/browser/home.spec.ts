import { test, expect, button, open, ready, fits } from './setup'
import { entries } from '../../src/lib/collection'

for (const route of ['', 'zh/'])
  test(
    'home page stays inside the static transfer and shift budgets /' + route,
    async ({ page, browserName }) => {
      const resources: string[] = []
      page.on('request', (req) => resources.push(new URL(req.url()).pathname))
      if (browserName === 'chromium')
        await page.addInitScript(() => {
          const state = window as Window & { shifts?: number[] }
          state.shifts = []
          new PerformanceObserver((list) => {
            for (const e of list.getEntries() as (PerformanceEntry & {
              hadRecentInput: boolean
              value: number
            })[])
              if (!e.hadRecentInput) state.shifts!.push(e.value)
          }).observe({ type: 'layout-shift', buffered: true })
        })
      await page.setViewportSize({ width: 390, height: 844 })
      await open(page, route)
      await expect(page.getByRole('combobox')).toBeInViewport()
      await expect(page.locator('.exhibit-card')).toHaveCount(6)
      await page.evaluate(() => Promise.all([...document.images].map((el) => el.decode())))
      expect(resources.some((path) => /\/(?:records|trees)\/|\bExplorer\.[^.]+\.js/.test(path))).toBe(
        false,
      )
      if (browserName === 'chromium') {
        const metrics = await page.evaluate(async () => {
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
          const loaded = ['navigation', 'resource'].flatMap((t) =>
            performance.getEntriesByType(t),
          ) as PerformanceResourceTiming[]
          return {
            bytes: loaded.reduce((sum, e) => sum + e.decodedBodySize, 0),
            transfer: loaded.reduce((sum, e) => sum + e.transferSize, 0),
            shifts: (window as Window & { shifts?: number[] }).shifts!.reduce((sum, v) => sum + v, 0),
          }
        })
        console.log('Home /' + route, metrics)
        expect(metrics.bytes).toBeGreaterThan(0)
        expect(metrics.transfer).toBeGreaterThan(0)
        expect(Math.max(metrics.bytes, metrics.transfer)).toBeLessThanOrEqual(1_000_000)
        expect(metrics.shifts).toBeLessThanOrEqual(0.1)
      }
    },
  )

test('the six featured exhibits link through the CRT and all 31 can be found by repository', async ({
  page,
}) => {
  await open(page)
  const query = page.getByRole('combobox', { name: /Search/ })
  for (const item of entries) {
    await query.fill(item.repo.toUpperCase())
    await expect(page.locator('.exhibit-card')).toHaveCount(1)
    await expect(page.getByRole('option').filter({ hasText: item.repo })).toHaveCount(1)
  }
  await query.fill('')
  await button(page, 'Next exhibit').click()
  await page.locator('.crt').click()
  await ready(page)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Vue')
  await open(page)
  await page.getByRole('link', { name: 'View all 31' }).click()
  await expect(page.locator('.exhibit-card')).toHaveCount(entries.length)
  await page.goBack()
  await expect(page.locator('.exhibit-card')).toHaveCount(6)
})

test('local names, former addresses and URL suggestions never need the API', async ({ page }) => {
  for (const [name, slug] of [
    ['react', 'react'],
    ['https://github.com/yyx990803/seed.git', 'vue'],
    ['FACEBOOK/React', 'react'],
    ['https://github.com/vuejs/vue/', 'vue'],
  ]) {
    await open(page)
    const q = page.getByRole('combobox', { name: /Search/ })
    await q.fill(name)
    await q.press('Enter')
    await ready(page)
    expect(new URL(page.url()).pathname.endsWith('/project/' + slug + '/')).toBe(true)
  }
  await open(page, 'zh/')
  const q = page.getByRole('combobox', { name: /搜索/ })
  await q.fill('type')
  await q.press('ArrowDown')
  await expect(q).toHaveAttribute('aria-activedescendant', 'match-0')
  const choice = await page.locator('#match-0 strong').innerText()
  await q.press('Enter')
  await ready(page)
  await expect(page.locator('h1')).toHaveText(choice)
})

test('only a submitted public address contacts GitHub, even on mobile or during composition', async ({
  page,
}) => {
  const owner = 'a'.repeat(39)
  const repo = owner + '/' + 'b'.repeat(100)
  const address = 'https://github.com/' + repo
  const requests: string[] = []
  await page.route('https://api.github.com/**', async (route) => {
    const request = route.request()
    requests.push(request.url())
    await route.fulfill({
      status: 404,
      headers: { 'Access-Control-Allow-Origin': '*' },
      json: { message: 'Not Found' },
    })
  })
  await page.setViewportSize({ width: 320, height: 844 })
  await open(page)
  const q = page.getByRole('combobox', { name: /Search/ })
  await q.fill('https://example.org/not/a-repo?token=sensitive')
  await q.press('Enter')
  await expect(page.locator('.request-hint')).toContainText('No match')
  expect(page.url()).not.toContain('sensitive')
  await q.fill(address)
  await expect(q).toHaveValue(address)
  await expect(page.locator('.request-hint')).toContainText('contact GitHub')
  await q.dispatchEvent('compositionstart')
  await q.press('Enter')
  await q.dispatchEvent('compositionend')
  expect(requests).toEqual([])
  await button(page, 'Explore').click()
  await expect(page.locator('.online-report')).toContainText('could not find')
  expect(requests).toEqual(['https://api.github.com/repos/' + repo])
  await fits(page)
  await button(page, 'Close').click()
  await expect(q).toBeFocused()
  await expect(q).toHaveValue('')
  await expect(page.locator('.online-report')).toHaveCount(0)
})

test('choosing a revision and then comparing keeps that revision, with one-click shortcuts for the earliest stops', async ({
  page,
}) => {
  await open(page, 'project/react/?stage=later1&tab=code')
  await button(page, 'Then vs. now').click()
  await expect(page.getByLabel('Left snapshot')).toHaveValue('later1')
  await button(page, 'First commit → Latest').click()
  await expect(page.getByLabel('Left snapshot')).toHaveValue('first')
  await expect(page.getByLabel('Right snapshot')).toHaveValue('now')
  await expect(page).toHaveURL(/tab=code&view=compare&left=first&right=now/)
  await button(page, 'Before 100 → Latest').click()
  await expect(page.getByLabel('Left snapshot')).toHaveValue('early')
  await expect(button(page, 'Source code')).toHaveAttribute('aria-pressed', 'true')
})
