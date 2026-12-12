import AxeBuilder from '@axe-core/playwright'
import { test, expect, open, ready, fits, button } from './setup'
import { entries } from '../../src/lib/collection'

for (const [route, theme] of [
  ['', 'light'],
  ['zh/', 'dark'],
  ['project/react/', 'light'],
  ['zh/project/vue/?stage=later2', 'light'],
  ['zh/project/vue/?view=compare&paths=both', 'dark'],
  ['project/react/?view=compare&paths=left', 'light'],
  ['explore/', 'dark'],
  ['?show=all#collection', 'light'],
  ['methodology/', 'light'],
] as const) {
  test(`accessibility of /${route} in ${theme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme })
    await open(page, route)
    if (route.includes('paths=')) await expect(page.locator('.path-results')).toBeVisible()
    const report = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    const violations = report.violations.map((v) => ({
      rule: v.id,
      count: v.nodes.length,
      nodes: v.nodes.slice(0, 3).map((n) => [n.target.join(' '), n.failureSummary]),
    }))
    expect(violations).toEqual([])
  })
}
for (const width of [320, 390, 768, 1024, 1440]) {
  test(`compact and wide layouts fit the viewport at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    for (const route of [
      '',
      'zh/',
      'project/react/',
      'zh/project/home-assistant/?view=compare',
      'project/react/?view=compare&paths=both',
      'project/ripgrep/?tab=tree',
      '?show=all#collection',
      'zh/explore/',
      'methodology/',
    ]) {
      await open(page, route)
      await fits(page)
    }
  })
}
test('all bilingual exhibits hydrate without remote calls or script failures', async ({ page }) => {
  test.setTimeout(150_000)
  for (const entry of entries) {
    for (const prefix of ['', 'zh/']) {
      await page.setViewportSize({ width: prefix ? 360 : 1300, height: 880 })
      await open(page, prefix + 'project/' + entry.slug + '/')
      await expect(page.locator('h1')).toHaveText(entry.name)
      await expect(page.locator('.snapshot-label')).toContainText(prefix ? '百星之前' : 'Before 100')
      await expect(
        page.locator('.notebook script,.notebook img,.notebook iframe,.notebook a'),
      ).toHaveCount(0)
      await fits(page)
      if (entry.matchedTo) {
        await expect(page.locator('.peer-link')).toHaveAttribute(
          'href',
          new RegExp('/project/' + entry.matchedTo + '/$'),
        )
      }
    }
  }
})
test('mobile navigation, individual time steps, expandable metrics and a touch seek', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    hasTouch: true,
    isMobile: browser.browserType().name() !== 'firefox',
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
    baseURL,
  })
  const page = await context.newPage()
  try {
    await open(page, 'project/react/')
    await button(page, 'Navigation menu').tap()
    await expect(page.locator('.nav-links')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('.nav-links')).not.toBeVisible()
    const details = page.locator('#snapshot-more')
    await expect(details).toBeHidden()
    await button(page, 'Languages & commit details').tap()
    await expect(details).toContainText('JavaScript')
    await button(page, 'Hide details').tap()
    const slider = page.locator('.scrubber')
    const bounds = await slider.boundingBox()
    await slider.tap({ position: { x: bounds!.width - 6, y: 18 } })
    await expect(page.locator('.snapshot-label')).toContainText('Latest')
    await button(page, 'Previous snapshot').tap()
    await expect(page.locator('.snapshot-label')).toContainText('v16.8.0')
    await button(page, 'Then vs. now').tap()
    await fits(page)
    await button(page, 'Navigation menu').tap()
    await page.getByRole('link', { name: 'Museum', exact: true }).tap()
    await ready(page)
    await expect(page.getByRole('combobox')).toBeInViewport()
  } finally {
    await context.close()
  }
})
