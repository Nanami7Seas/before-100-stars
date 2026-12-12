import { test, expect, open, ready, fits, button, switchLanguage } from './setup'
import { entries } from '../../src/lib/collection'
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'

test('exhibit carousel, search, history, filters and locale use real evidence', async ({ page }) => {
  await open(page)
  const cards = page.locator('.exhibit-card')
  await expect(cards.locator('h3')).toHaveText([
    'React',
    'Vue',
    'Svelte',
    'Deno',
    'Ollama',
    'Home Assistant',
  ])
  await page.getByRole('link', { name: 'View all 31' }).click()
  await expect(cards).toHaveCount(entries.length)
  const crt = page.locator('.crt')
  await expect(crt).toHaveAccessibleName(/React\s*1\s*star/i)
  await expect(crt).toHaveAttribute('href', /project\/react\/$/)
  await button(page, 'Next exhibit').click()
  await expect(crt).toHaveAccessibleName(/Vue/i)
  await button(page, 'Previous exhibit').click()
  await page.keyboard.press('/')
  const query = page.getByRole('combobox', { name: /Search/ })
  await expect(query).toBeFocused()
  await query.fill('facebook/react')
  await expect(cards).toHaveCount(1)
  await query.press('Escape')
  await button(page, 'Filters').click()
  await page.getByLabel('Snapshot year').selectOption('2014')
  await expect(page.getByText('No matching exhibits')).toBeVisible()
  await button(page, 'Clear search and filters').click()
  await page.getByLabel('Snapshot year').selectOption('2013')
  await page.getByLabel('Early source language').selectOption('JavaScript')
  await button(page, 'Web').click()
  await button(page, 'List view').click()
  await page.getByLabel('Sort exhibits').selectOption('fewest')
  expect(new URL(page.url()).searchParams.get('view')).toBe('list')
  await expect(page.locator('.list .exhibit-card').filter({ hasText: 'React' }).first()).toBeVisible()
  await switchLanguage(page, '简体中文')
  await expect(button(page, '列表视图')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel('快照年份')).toHaveValue('2013')
  await expect(button(page, 'Web 开发')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('.exhibit-card[href$="/project/react/"]').click()
  await ready(page)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('React')
  await page.goBack()
  await ready(page)
  await expect(page.getByLabel('早期源码语言')).toHaveValue('JavaScript')
  await button(page, '查看全部馆藏').click()
  await expect(cards).toHaveCount(entries.length)
})

test('the contemporary shelf connects two one-star records and shares the original comparison', async ({
  page,
}) => {
  await open(page)
  await page.getByRole('link', { name: 'View all 31' }).click()
  await button(page, 'Contemporaries').click()
  const peers = entries.filter((x) => x.matchedTo)
  expect(peers.length).toBeGreaterThanOrEqual(6)
  await expect(page.locator('.exhibit-card')).toHaveCount(peers.length)
  await expect(page).toHaveURL(/category=peers/)
  await page.reload()
  await ready(page)
  await page.locator('.exhibit-card[href$="/project/express-yui/"]').click()
  await ready(page)
  const room = page.locator('#contemporary')
  await expect(room).toContainText('225 seconds apart')
  await expect(room).toContainText('2 star events for Express YUI and 1,499 for React')
  await page.locator('.peer-link').click()
  await ready(page)
  await expect(page.locator('h1')).toHaveText('React')
  await room.scrollIntoViewIfNeeded()
  await room.locator('astro-island[ssr]').first().waitFor({ state: 'detached' })
  await button(page, 'Share comparison').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('canvas')).toHaveAccessibleName(/225 seconds apart · 1,499 \/ 2/)
  await expect(dialog.getByLabel('Share URL')).toHaveValue(/project\/react\/#contemporary$/)
  await expect(button(page, 'Save PNG')).toBeEnabled()
  const download = page.waitForEvent('download')
  await button(page, 'Save PNG').click()
  const file = await download
  expect(file.suggestedFilename()).toBe('before-100-stars-react-and-express-yui.png')
  const metadata = await sharp(await file.path()).metadata()
  expect([metadata.width, metadata.height]).toEqual([1200, 630])
  await page.keyboard.press('Escape')
  await open(page, 'zh/project/mistral/')
  await expect(room).toContainText('无法可靠比较')
})

test('four June readings lead to three distinct commits, a share card and the paired Vue view', async ({
  page,
}) => {
  await open(page, 'project/react/#june-2018')
  const note = page.locator('#june-2018')
  await expect(note.locator('strong')).toHaveText(['98,163', '104,015', '97,602', '104,285'])
  await expect(note.locator('code')).toHaveText(['945fc1b', 'da5c87b', '52719cc', '52719cc'])
  await expect(note.locator('time')).toHaveText(['03:41:36', '21:35:24', '03:05:09', '21:39:26'])
  await note.scrollIntoViewIfNeeded()
  await note.locator('astro-island[ssr]').first().waitFor({ state: 'detached' })
  await button(page, 'Share finding').click()
  const sheet = page.getByRole('dialog')
  await expect(sheet.getByLabel('Share URL')).toHaveValue(/project\/react\/#june-2018$/)
  await expect(sheet.locator('canvas')).toHaveAccessibleName(/97,602 → 104,285/)
  await expect(button(page, 'Save PNG')).toBeEnabled()
  const [card] = await Promise.all([page.waitForEvent('download'), button(page, 'Save PNG').click()])
  expect(card.suggestedFilename()).toBe('before-100-stars-vue-june-2018.png')
  expect((await sharp(await card.path()).metadata()).width).toBe(1200)
  await page.keyboard.press('Escape')
  await note.getByRole('link', { name: 'Compare Vue' }).click()
  await ready(page)
  await expect(page.locator('.pair-reading')).toHaveText(['97,602', '104,285'])
  await expect(page.locator('.reading-note')).toContainText('same commit')
  await expect(page.locator('.path-counts button')).toHaveText([
    '0 Left only',
    '526 Shared paths',
    '0 Right only',
  ])
  await page.locator('.path-counts button').first().click()
  await expect(page.locator('#path-list')).toContainText('No paths match')
  await page.setViewportSize({ width: 320, height: 840 })
  await switchLanguage(page, '简体中文')
  await fits(page)
  await note.locator('td a').last().click()
  await ready(page)
  await expect(page.locator('.snapshot-data .star-count')).toContainText('104,285')
  await expect(page.locator('.reading-note')).toContainText('97,602')
  await button(page, '上一个快照').click()
  await expect(page.locator('.snapshot-data .star-count')).toContainText('97,602')
  await expect(page.locator('.reading-note')).toContainText('104,285')
})

test('a timeline label opens its exact evidence and keeps it available after reload', async ({
  page,
}) => {
  await open(page, 'project/mermaid/?stage=later1')
  await expect(page.locator('.star-count')).toContainText('10,048')
  await page.locator('.snapshot-label a').click()
  await expect(page).toHaveURL(/#proof-later1$/)
  const record = page.locator('#proof-later1')
  await expect(record).toHaveJSProperty('open', true)
  await expect(record).toContainText('2017-01-06-3.json.gz')
  await expect(record).toContainText('7f0d4ff')
  await button(page, 'Share').click()
  await expect(page.getByLabel('Share URL')).toHaveValue(/mermaid\/\?stage=later1#proof-later1$/)
  await page.keyboard.press('Escape')
  await page.reload()
  await ready(page)
  await expect(record).toHaveJSProperty('open', true)
  await expect(page.locator('#proof-early')).toHaveJSProperty('open', false)
})

test('a pointer drag through the archive preserves the chosen snapshot in the URL', async ({ page }) => {
  await open(page, 'project/react/')
  const slider = page.locator('.scrubber')
  await slider.scrollIntoViewIfNeeded()
  const box = (await slider.boundingBox())!
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + 12, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width - 12, y, { steps: 16 })
  await page.mouse.up()
  await expect(page.locator('.snapshot-label')).toContainText('Latest')
  await expect(slider).toHaveValue('7')
  await expect(page).toHaveURL(/stage=now/)
  await page.reload()
  await ready(page)
  await expect(page.locator('.snapshot-label')).toContainText('Latest')
})

test('a surprise respects the filtered collection and saved color preference', async ({ page }) => {
  await open(page, '?q=facebook%2Freact')
  await button(page, 'Dark mode').click()
  await button(page, 'Surprise me').click()
  await ready(page)
  await expect(page).toHaveURL(/project\/react\/$/)
  await expect(button(page, 'Dark mode')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})

test('a known empty file is distinguished from an unapproved excerpt', async ({ page }) => {
  await open(page, 'project/express-yui/?stage=first&tab=readme')
  await expect(page.locator('.file-bytes')).toHaveText('0 B')
  await expect(page.locator('.no-artifact')).toContainText('The file was empty.')
  await open(page, 'project/express-grunt/?stage=early&tab=readme')
  await expect(page.locator('.no-artifact')).toContainText('available at the original source only')
})

test('a primary source, a commit, a first root and an actual release stay distinct', async ({
  page,
}) => {
  await open(page, 'project/react/')
  await expect(page.locator('.star-count')).toHaveText(/1\s*star/)
  await expect(page.locator('.readouts')).toContainText('9,788')
  await expect(page.locator('.notebook')).toContainText('HelloMessage')
  await expect(
    page.locator('.notebook img, .notebook a, .notebook script, .notebook iframe'),
  ).toHaveCount(0)
  await button(page, 'Raw').click()
  await expect(page.locator('.archive-scroll').first()).toContainText('HelloMessage')
  await button(page, 'Reader').click()
  await page.getByRole('button', { name: 'Expand README.md' }).click()
  await expect(page.getByRole('dialog')).toContainText('HelloMessage')
  await page.keyboard.press('Escape')
  await expect(button(page, 'Expand README.md')).toBeFocused()
  await button(page, 'License').click()
  await expect(page.getByRole('dialog')).toContainText(/copyright/i)
  await button(page, 'Close').click()
  await expect(button(page, 'License')).toBeFocused()
  await button(page, 'Previous snapshot').click()
  await expect(page.locator('.missing-count')).toBeVisible()
  await expect(page.locator('.readouts')).toContainText('Commits1')
  await button(page, 'Next snapshot').click()
  await page.getByRole('button', { name: /1,125 stars/ }).click()
  await expect(page.locator('.star-count')).toContainText('1,125')
  await page.locator('.scrubber').press('ArrowRight')
  await expect(page.locator('.star-count')).toContainText('9,794')
  await page.locator('.scrubber').press('ArrowRight')
  await expect(page.locator('.star-count')).toContainText('98,163')
  await page.locator('.scrubber').press('ArrowRight')
  await expect(page.locator('.star-count')).toContainText('104,015')
  await page.getByRole('button', { name: /v16\.8\.0/ }).click()
  await button(page, 'Source code').click()
  await expect(page.locator('.path-out').first()).toHaveAttribute('href', /ReactHooks\.js$/)
  await page.reload()
  await ready(page)
  await expect(page.locator('.snapshot-label')).toContainText('v16.8.0')
  await expect(button(page, 'Source code')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#proof-early > summary').click()
  await expect(page.locator('#proof-early')).toContainText('repository.stargazers = 1')
  await expect(page.locator('#proof-early')).toContainText('21:05:58 UTC')
  const downloaded = page.waitForEvent('download')
  await page.locator('.sources-title a').click()
  const evidence = JSON.parse(await readFile(await (await downloaded).path(), 'utf8'))
  expect(evidence.stars.line).toBe(893)
  expect(evidence.stars.repoId).toEqual(evidence.current.id)
})

test('playback advances, pauses, resumes and stops at the final real frame', async ({ page }) => {
  await page.clock.install()
  await open(page, 'project/react/')
  await button(page, 'Play history').click()
  await expect(page.locator('.snapshot-label')).toContainText('First commit')
  await page.clock.runFor(2700)
  await expect(page.locator('.snapshot-label')).toContainText('Before 100')
  await button(page, 'Pause').click()
  await page.clock.runFor(5000)
  await expect(page.locator('.snapshot-label')).toContainText('Before 100')
  await button(page, 'Resume history').click()
  await page.clock.runFor(2700)
  await expect(page.locator('.star-count')).toContainText('1,125')
  for (let i = 0; i < 5; i++) await page.clock.runFor(2700)
  await expect(page.locator('.snapshot-label')).toContainText('Latest')
  await expect(button(page, 'Next snapshot')).toBeDisabled()
  await expect(button(page, 'Play history')).toHaveAttribute('aria-pressed', 'false')
})

test('browse a nested tree, use full path search, recover a missing sidecar', async ({ page }) => {
  await open(page, 'project/react/?tab=tree')
  const files = page.locator('.files')
  await files.locator('.folder').filter({ hasText: /^src/ }).first().click()
  await expect(files.locator('.path')).toContainText('src/')
  await button(page, 'Parent directory').click()
  await page.getByRole('searchbox').fill('src/core/React.js')
  await files.locator('.local-doc').filter({ hasText: 'src/core/React.js' }).click()
  await expect(button(page, 'Source code')).toHaveAttribute('aria-pressed', 'true')
  await page.route('**/trees/*.json', (route) => route.fulfill({ status: 503, body: 'offline' }), {
    times: 1,
  })
  await page.getByRole('button', { name: /^Latest / }).click()
  await button(page, 'File tree').click()
  await expect(page.locator('.file-status')).toContainText('Only root entries')
  await button(page, 'Try again').click()
  await expect(files.locator('.folder').first()).toBeEnabled()
  await page.getByRole('searchbox').fill('packages/react/src/ReactHooks.js')
  await expect(files.locator('.file-row').first()).toContainText('ReactHooks.js')
  await page.getByRole('searchbox').fill('filename-not-in-the-repository')
  await expect(files).toContainText('No matching files')
})

test('split view swaps revisions and preserves the selected tab on a Chinese deep link', async ({
  page,
}) => {
  await open(page, 'project/react/')
  await button(page, 'Then vs. now').click()
  await expect(page.locator('.pair-pane')).toHaveCount(2)
  await page.getByLabel('Left snapshot').selectOption('first')
  await page.getByLabel('Adjust split').press('ArrowRight')
  await expect(page.getByLabel('Adjust split')).toHaveValue('51')
  await button(page, 'Swap snapshots').click()
  await expect(page.getByLabel('Right snapshot')).toHaveValue('first')
  await button(page, 'Source code').click()
  await switchLanguage(page, '简体中文')
  await expect(page.getByLabel('左侧快照')).toHaveValue('now')
  await expect(page.getByLabel('右侧快照')).toHaveValue('first')
  await expect(button(page, '源代码')).toHaveAttribute('aria-pressed', 'true')
  await button(page, '回到时间轴').click()
  await expect(page.locator('.tape')).toBeVisible()
  await page.goBack()
  await expect(page.locator('.pair-head')).toBeVisible()
})

test('path overlap is reversible, searchable and shareable down to the active pair', async ({
  page,
}) => {
  await open(page, 'project/react/?view=compare&left=early&right=release')
  const buttons = page.locator('.path-counts button')
  await expect(buttons).toHaveText(['311 Left only', '6 Shared paths', '1,065 Right only'])
  await buttons.nth(1).click()
  const paths = page.locator('.path-results')
  await expect(paths.locator('li')).toHaveCount(6)
  await page.getByLabel('Filter paths').fill('readme.md')
  await expect(paths.locator('bdi')).toHaveText('README.md')
  await expect(paths.locator('a').first()).toHaveAttribute(
    'href',
    /\/blob\/27eb172[a-f0-9]+\/README.md$/,
  )
  await expect(paths.locator('a').last()).toHaveAttribute('href', /\/blob\/d1326f4[a-f0-9]+\/README.md$/)
  await button(page, 'Swap snapshots').click()
  await expect(buttons).toHaveText(['1,065 Left only', '6 Shared paths', '311 Right only'])
  await expect(paths.locator('li')).toHaveCount(6)
  await buttons.nth(2).click()
  await expect(page).toHaveURL(/paths=right/)
  await expect(paths.locator('bdi')).toHaveCount(80)
  await paths.locator('button').click()
  await expect(paths.locator('bdi')).toHaveCount(160)
  await button(page, 'Share').click()
  await expect(page.getByLabel('Share URL')).toHaveValue(
    /view=compare&left=release&right=early&paths=right$/,
  )
  await expect(page.getByRole('dialog').locator('canvas')).toHaveAccessibleName(/6 shared paths/)
  await expect(button(page, 'Save PNG')).toBeEnabled()
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 320, height: 790 })
  await switchLanguage(page, '简体中文')
  await expect(buttons.nth(2)).toHaveAttribute('aria-expanded', 'true')
  await fits(page)
  await buttons.nth(2).click()
  await expect(paths).not.toBeVisible()
  await expect(page).not.toHaveURL(/paths=/)
})

test('file path comparison keeps the working side when a large index needs a retry', async ({
  page,
}) => {
  const hits = new Map<string, number>()
  await page.route('**/trees/*.json', async (route) => {
    const key = route.request().url()
    hits.set(key, (hits.get(key) || 0) + 1)
    if (hits.size === 1 && hits.get(key) === 1) return route.fulfill({ status: 503, body: 'missing' })
    await route.fallback()
  })
  await open(page, 'project/typescript/?view=compare&paths=both')
  await expect(page.locator('#path-list')).toContainText('could not be verified')
  await expect(page.locator('.path-results')).toHaveCount(0)
  await button(page, 'Try again').click()
  await expect(page.locator('.path-results')).toBeVisible()
  expect([...hits.values()].sort()).toEqual([1, 2])
  await button(page, 'Time machine').click()
  await expect(page).not.toHaveURL(/paths=/)
})

test('the activity chart exposes keyboard selection, tables, months and milestones', async ({
  page,
}) => {
  await open(page, 'project/react/')
  await page.getByRole('link', { name: 'Growth', exact: true }).click()
  await page.locator('#growth astro-island[ssr]').waitFor({ state: 'detached' })
  await expect(page.locator('.plot-figures strong')).toHaveText('1,499')
  const timeline = page.getByRole('slider', { name: /Explore recorded/ })
  await timeline.press('Home')
  await expect(timeline).toHaveAttribute('aria-valuetext', /Day 1 · /)
  await page.locator('.events-table summary').click()
  await expect(page.locator('.events-table table').first().locator('tbody tr')).toHaveCount(30)
  await button(page, 'By month').click()
  await expect(page.locator('.chart-hint')).toContainText('Apr 2025')
  await expect(page.locator('.events-table table').last()).toContainText('10,000')
  await expect(page.locator('.plot-note a').last()).toHaveAttribute(
    'href',
    /^https:\/\/play\.clickhouse\.com\//,
  )
})

test('a dated story leads to the correct archived month and sources in both languages', async ({
  page,
}) => {
  await open(page, 'project/react/')
  const jump = page.locator('.month-jump[href="?month=2019-02#growth"]')
  await expect(jump).toContainText('2,613 star events that month')
  await jump.click()
  await ready(page)
  await expect(page.locator('.event-reading')).toContainText('React 16.8 makes Hooks stable')
  await expect(page.locator('.plot-selection')).toContainText('2,613')
  await expect(button(page, 'Feb 2019')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.plot .marked')).toHaveCount(4)
  await button(page, 'Jun 2013').click()
  await expect(page.locator('.plot-selection')).toContainText('523')
  await expect(page).toHaveURL(/month=2013-06#growth$/)
  await switchLanguage(page, '简体中文')
  await expect(page.locator('.event-reading')).toContainText('Pete Hunt')
  await expect(page.locator('.plot-selection')).toContainText('523')
  await page.setViewportSize({ width: 320, height: 844 })
  await fits(page)
  await button(page, '30 天').click()
  await expect(page).not.toHaveURL(/month=/)
  await expect(page.locator('.event-reading')).toHaveCount(0)
})

test('the plot preserves fractional tick values, ties and uncovered months', async ({ page }) => {
  await open(page, 'project/express-yui/?month=2013-07#growth')
  await expect(page.locator('.y-labels span')).toHaveText(['3', '1.5', '0'])
  await expect(page.locator('.timeline li')).toHaveCount(5)
  await expect(page.locator('.month-jump')).toHaveCount(3)
  await button(page, '30 days').click()
  const slider = page.getByRole('slider', { name: /Explore recorded/ })
  await expect(page.locator('.plot-selection')).toContainText('Day 13 · Peak')
  await slider.press('End')
  await expect(page.locator('.plot-selection')).toContainText('Day 30 · Peak')
  await open(page, 'project/custompacket/?month=2013-04#growth')
  await expect(button(page, '30 days')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.plot-figures strong')).toHaveText('1')
  await expect(page.locator('.plot-figures strong + span')).toHaveText('recorded star event')
})

test('a failed PNG encode can be retried and a stale card cannot replace the active one', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const encode = HTMLCanvasElement.prototype.toBlob
    let calls = 0
    HTMLCanvasElement.prototype.toBlob = function (callback, ...args) {
      if (!this.closest('.poster-frame')) return encode.call(this, callback, ...args)
      calls++
      if (calls === 1) {
        window.addEventListener('finish-old-image', () => callback(null), { once: true })
        this.setAttribute('data-started', 'yes')
      } else if (calls === 2) callback(null)
      else encode.call(this, callback, ...args)
    }
  })
  await open(page, 'project/react/?stage=later1')
  await button(page, 'Share').click()
  const modal = page.getByRole('dialog')
  const save = button(page, 'Save PNG')
  await expect(modal.locator('canvas')).toHaveAttribute('data-started', 'yes')
  await expect(save).toBeDisabled()
  await expect(button(page, 'This snapshot')).toHaveAttribute('aria-pressed', 'true')
  await modal.getByRole('button', { name: 'Then vs. now' }).click()
  await expect(modal.getByLabel('Share URL')).toHaveValue(/react\/\?view=compare&left=early&right=now$/)
  await expect(modal).toContainText('Image unavailable')
  await expect(save).toBeDisabled()
  await button(page, 'Try again').click()
  await expect(save).toBeEnabled()
  await button(page, 'This snapshot').click()
  await expect(save).toBeEnabled()
  await page.evaluate(() => window.dispatchEvent(new Event('finish-old-image')))
  await expect(modal.locator('canvas')).toHaveAccessibleName(/1,125 stars/)
  await expect(save).toBeEnabled()
  const download = page.waitForEvent('download')
  await save.click()
  expect((await download).suggestedFilename()).toBe('before-100-stars-react-later1.png')
})

test('download a real poster, preserve stage link, switch to an embeddable badge', async ({
  page,
  context,
  browserName,
}) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-write', 'clipboard-read'])
  else
    await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await open(page, 'project/react/?stage=later1&tab=readme')
  await button(page, 'Share').click()
  const modal = page.getByRole('dialog')
  await expect(modal).toBeVisible()
  await button(page, 'This snapshot').click()
  await expect(modal.locator('canvas')).toHaveAccessibleName(/1,125 stars/)
  await expect(button(page, 'Save PNG')).toBeEnabled()
  const download = page.waitForEvent('download')
  await button(page, 'Save PNG').click()
  const file = await download
  expect(file.suggestedFilename()).toBe('before-100-stars-react-later1.png')
  const metadata = await sharp(await file.path()).metadata()
  expect([metadata.width, metadata.height, metadata.format]).toEqual([1200, 630, 'png'])
  await button(page, 'Copy link').click()
  if (browserName === 'chromium')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
      /react\/\?stage=later1&tab=readme$/,
    )
  else {
    await expect(modal.getByLabel('Share URL')).toHaveValue(/react\/\?stage=later1&tab=readme$/)
    await expect(modal).toContainText('Copy the selected text with your keyboard')
  }
  await modal.getByRole('button', { name: '30 days' }).click()
  await expect(modal.locator('canvas')).toHaveAccessibleName(/1,499 star events/)
  await expect(modal.getByLabel('Share URL')).toHaveValue(/project\/react\/#growth$/)
  await expect(button(page, 'Save PNG')).toBeEnabled()
  await button(page, 'README badge').click()
  await expect(page.getByLabel('Markdown')).toHaveValue(
    /\(.*\/badges\/react\.svg\)\]\(.*\/project\/react\/\)$/,
  )
  expect(
    await modal.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth),
  ).toBeGreaterThan(150)
  await page.keyboard.press('Escape')
  await expect(modal).not.toBeVisible()
  await expect(button(page, 'Share')).toBeFocused()
  await button(page, 'Then vs. now').click()
  await page.getByLabel('Left snapshot').selectOption('first')
  await page.getByLabel('Right snapshot').selectOption('release')
  await button(page, 'Share').click()
  await expect(modal.locator('canvas')).toHaveAccessibleName(/317 → 1,071/)
  await expect(modal.getByLabel('Share URL')).toHaveValue(/left=first&right=release/)
  await fits(page)
})

test('evidence guide, language and all primary sections work without an upstream API', async ({
  page,
}) => {
  await open(page, 'methodology/')
  const record = page.locator('.evidence-example')
  await expect(record).toContainText('repository.stargazers')
  await expect(record).toContainText('893')
  await page.locator('#coverage summary').click()
  await expect(page.locator('#coverage')).toContainText('Mistral (OpenStack)')
  const file = page.waitForEvent('download')
  await page.locator('#coverage a[download]').click()
  const manifest = JSON.parse(await readFile(await (await file).path(), 'utf8'))
  expect(manifest.emptyHours).toContain('2014-04-29T19:00:00.000Z')
  expect(manifest.observedHours + manifest.emptyHours.length).toBe(111000)
  await page.locator('a[href="#source-lines"]').click()
  await expect(page.locator('#source-lines')).toBeInViewport()
  await switchLanguage(page, '简体中文')
  await expect(page).toHaveURL(/zh\/methodology\/#source-lines$/)
  await expect(page.locator('#source-lines')).toBeInViewport()
  await expect(page.locator('.methods-body nav a')).toHaveCount(9)
  await page.locator('a[href$="notices.txt"]').click()
  await expect(page.locator('body')).toContainText('SIL OPEN FONT LICENSE')
})
