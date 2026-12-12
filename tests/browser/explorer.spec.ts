import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { test, expect, open, button, fits, ready } from './setup'
const uri = 'https://api.github.com/repos/Owner/Project'
const meta = {
  id: 321,
  full_name: 'Owner/Project',
  fork: false,
  private: false,
  archived: false,
  language: 'C',
  description: 'A public fixture',
  created_at: '2024-01-03T05:00:00Z',
  default_branch: 'main',
  stargazers_count: 3,
}
const sha = (c: string) => c.repeat(40)
const untrusted = '<img src="https://example.invalid/x"><script>alert(1)</script>'
const doc = Buffer.from(untrusted, 'utf8')
const tree = (c: string) => ({
  sha: sha(c),
  truncated: false,
  tree: [
    { type: 'blob', mode: '100644', path: 'README.md', sha: sha('f'), size: doc.length },
    ...(c === 'd' ? [{ type: 'blob', mode: '100644', path: 'a #.c', sha: sha('e'), size: 34 }] : []),
  ],
})
const revision = (first: boolean) => [
  {
    sha: sha(first ? 'a' : 'b'),
    parents: first ? [] : [{ sha: sha('a') }],
    commit: {
      message: first ? 'first' : 'latest',
      tree: { sha: sha(first ? 'c' : 'd') },
      committer: { date: first ? '2024-01-03T05:05:00Z' : '2025-01-03T05:00:00Z' },
    },
  },
]

async function serveHistory(page: Page, metadata = meta) {
  const uri = 'https://api.github.com/repos/' + metadata.full_name
  const requests: string[] = []
  await page.route('https://api.github.com/**', async (route) => {
    const req = route.request()
    requests.push(req.url())
    const headers: Record<string, string> = {
      'access-control-allow-origin': '*',
      'access-control-expose-headers': 'Link',
    }
    const url = req.url().slice(uri.length)
    let json: unknown
    if (!url) json = metadata
    if (url === '/commits?sha=main&per_page=1') {
      json = revision(false)
      headers['Link'] = '<' + uri + '/commits?sha=main&per_page=1&page=2>; rel="last"'
    }
    const commitPage = '/commits?sha=' + sha('b') + '&per_page=1&page='
    if (url === commitPage + '2') {
      json = revision(true)
      headers['Link'] =
        '<' + uri + commitPage + '3>; rel="next", <' + uri + commitPage + '2>; rel="last"'
    }
    if (url === commitPage + '3') json = []
    for (const c of ['c', 'd']) if (url === '/git/trees/' + sha(c) + '?recursive=1') json = tree(c)
    if (url === '/git/blobs/' + sha('f'))
      json = { sha: sha('f'), encoding: 'base64', content: doc.toString('base64'), size: doc.length }
    if (url === '/stargazers/history?per_page=30')
      json = [{ week: Date.parse('2023-12-31') / 1000, days: [0, 0, 0, 1, 0, 0, 0], total: 1 }]
    if (json === undefined) await route.fulfill({ status: 400, headers })
    else await route.fulfill({ json, headers })
  })
  return requests
}

test('a direct explorer link awaits confirmation, pins both revisions and treats repository text as inert', async ({
  page,
}) => {
  const requests = await serveHistory(page)
  await open(page, 'explore/?repo=Owner%2FProject')
  await expect(page.locator('.scan-field input')).toHaveValue('Owner/Project')
  expect(requests).toEqual([])
  await button(page, 'Explore').click()
  await expect(page.locator('.report')).toContainText('Owner/Project')
  await expect(page.locator('.lookup-evidence')).toContainText('dated archive record')
  await expect(page.locator('.inventory-row strong')).toHaveText([
    '1',
    '2',
    doc.length + ' B',
    doc.length + 34 + ' B',
  ])
  await expect(page.locator('.revision pre')).toHaveText([untrusted, untrusted])
  await expect(page.locator('.revision img,.revision script')).toHaveCount(0)
  await expect(page.locator('.lookup-history a')).toHaveCount(0)
  expect(requests.length).toBe(8)
  expect(requests[3]).toBe(uri + '/commits?sha=' + sha('b') + '&per_page=1&page=3')
  await expect(page.locator('.survivors')).toContainText('1 star from the creation week')
  await button(page, 'File tree').click()
  const current = page.locator('.revision').last()
  await current.getByRole('searchbox').fill('a #')
  await expect(current.locator('.file-paths a')).toHaveCount(1)
  await expect(current.locator('.file-paths a')).toHaveAttribute('href', /a%20%23\.c$/)
  await page.setViewportSize({ width: 375, height: 800 })
  await fits(page)
  await button(page, 'Share discovery').click()
  await expect(page.locator('dialog canvas')).toHaveAccessibleName('Project · 1 → 2 files')
  await expect(page.getByLabel('Share URL')).toHaveValue(/explore\/\?repo=Owner%2FProject/)
  await expect(button(page, 'Save PNG')).toBeEnabled()
})

test('a different API root links back to the archived first-parent root on a small screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await serveHistory(page, { ...meta, id: 9967895, full_name: 'YahooArchive/express-yui' })
  await open(page, 'zh/explore/?repo=YahooArchive%2Fexpress-yui')
  await button(page, '探索').click()
  const note = page.locator('.lookup-history')
  await expect(note).toContainText('一个仓库可能有多个起点')
  await expect(page.locator('.revision-id .mono').first()).toHaveText('aaaaaaaa')
  await expect(note.locator('a')).toHaveText('62338f3e')
  await fits(page)
  await note.locator('a').click()
  await ready(page)
  await expect(page).toHaveURL(/zh\/project\/express-yui\/\?stage=first#machine$/)
  await expect(page.locator('.hash-label')).toHaveText('62338f3')
})

test('invalid input stays local, a quota error is actionable and an empty project still works', async ({
  page,
}) => {
  let count = 0
  await page.route('https://api.github.com/**', async (route) => {
    count++
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-expose-headers': 'X-RateLimit-Remaining, X-RateLimit-Reset',
    }
    if (count === 1)
      return route.fulfill({
        headers: { ...headers, 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1797053160' },
        status: 403,
        body: 'rate limit',
      })
    return route.fulfill({ headers, json: count === 2 ? { ...meta, stargazers_count: 0 } : [] })
  })
  await open(page, 'explore/')
  const field = page.getByLabel('Public GitHub repository')
  await field.fill('https://github.com.example.net/private/repo')
  await button(page, 'Explore').click()
  await expect(field).toHaveAttribute('aria-invalid', 'true')
  await expect(page.locator('.lookup-warning')).toContainText('Enter owner/repo')
  expect(count).toBe(0)
  await field.fill('https://github.com/Owner/Project.git')
  await button(page, 'Explore').click()
  await expect(page.locator('.lookup-warning')).toContainText('05:26:00 UTC')
  await button(page, 'Try again').click()
  await expect(page.locator('.report')).toContainText('empty repository')
  await expect(page.locator('.survivors')).toContainText('No current stars')
  expect(count).toBe(3)
})

test('cancelling a slow lookup cannot erase the next repository', async ({ page }) => {
  const started = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const done = Promise.withResolvers<void>()
  await page.route('https://api.github.com/**', async (route) => {
    const headers = { 'access-control-allow-origin': '*' }
    if (route.request().url().endsWith('Lost/Project')) {
      started.resolve()
      await release.promise
      try {
        await route.fulfill({ headers, status: 404 })
      } finally {
        done.resolve()
      }
      return
    }
    await route.fulfill({
      headers,
      json: route.request().url() === uri ? { ...meta, stargazers_count: 0 } : [],
    })
  })
  await open(page, 'zh/explore/')
  const field = page.getByLabel('公开 GitHub 仓库')
  await field.fill('Lost/Project')
  await button(page, '探索').click()
  await started.promise
  await button(page, '取消').click()
  await expect(page.locator('.lookup-warning')).toContainText('已取消查询')
  await field.fill('Owner/Project')
  await button(page, '探索').click()
  await expect(page.locator('.report')).toContainText('Owner/Project')
  release.resolve()
  await done.promise
  await expect(page.locator('.report')).toContainText('Owner/Project')
  await expect(page.locator('.lookup-warning')).toHaveCount(0)
})

test('a matching repository can use the offline museum instead', async ({ page }) => {
  await open(page, 'explore/')
  await button(page, 'react/react').click()
  await page.locator('.report-curated').click()
  await expect(page).toHaveURL(/project\/react\/$/)
})

test('the previous address offers a local exhibit and the current address without sending a request', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await open(page, 'explore/?repo=facebook%2FReact')
  await expect(page.locator('.report-curated')).toHaveAttribute('href', /project\/react\/$/)
  await fits(page)
  await button(page, 'Use current address react/react').click()
  await expect(page.getByLabel('Public GitHub repository')).toHaveValue('react/react')
  await expect(page.locator('.online-report')).toHaveCount(0)
  await expect(page).toHaveURL(/explore\/$/)
})

test('reload only prefills the address, submitting reuses this tab, and Refresh forces a new lookup', async ({
  page,
}) => {
  const requests = await serveHistory(page)
  await open(page, 'explore/?repo=Owner%2FProject')
  await button(page, 'Explore').click()
  await expect(page.locator('.lookup-time')).toContainText('Cached for 10 min')
  expect(requests).toHaveLength(8)
  await page.reload()
  await ready(page)
  const field = page.getByLabel('Public GitHub repository')
  await expect(field).toHaveValue('Owner/Project')
  await expect(page.locator('.online-report')).toHaveCount(0)
  await button(page, 'Explore').click()
  await expect(page.locator('.lookup-time')).toContainText('From this tab’s cache')
  await expect(page.locator('.revision pre')).toHaveText([untrusted, untrusted])
  expect(requests).toHaveLength(8)
  await button(page, 'Refresh').click()
  await expect(page.locator('.lookup-time')).toContainText('Fetched from GitHub')
  expect(requests).toHaveLength(16)
  await field.fill('Another/Project')
  await expect(page.locator('.online-report')).toHaveCount(0)
  await expect(page).toHaveURL(/explore\/$/)
  await page.goBack()
  await expect(field).toHaveValue('Owner/Project')
  await expect(page.locator('.online-report')).toHaveCount(0)
  await field.fill('owner/project')
  await button(page, 'Explore').click()
  await expect(page.locator('.lookup-time')).toContainText('From this tab’s cache')
  await button(page, 'Close').click()
  await expect(page.locator('.online-report')).toHaveCount(0)
  await expect(field).toBeFocused()
  expect(requests).toHaveLength(16)
})

test('editing during a lookup discards the old response and never starts an unsubmitted request', async ({
  page,
}) => {
  const started = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const done = Promise.withResolvers<void>()
  const requested: string[] = []
  await page.route('https://api.github.com/**', async (route) => {
    requested.push(route.request().url())
    started.resolve()
    await release.promise
    try {
      await route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: meta })
    } finally {
      done.resolve()
    }
  })
  await open(page, 'explore/')
  const field = page.getByLabel('Public GitHub repository')
  await field.fill('Owner/Project')
  await button(page, 'Explore').click()
  await started.promise
  await field.fill('Other/Repo')
  await expect(page.locator('.online-report')).toHaveCount(0)
  release.resolve()
  await done.promise
  await expect(page.locator('.online-report')).toHaveCount(0)
  await expect(field).toHaveValue('Other/Repo')
  expect(requested).toEqual([uri])
})

test('a report opened from home is accessible, shareable, and survives a blocked refresh', async ({
  page,
}) => {
  const requests = await serveHistory(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  const q = page.getByRole('combobox', { name: /Search/ })
  await q.fill(meta.full_name)
  expect(requests).toEqual([])
  await q.press('Enter')
  await expect(page.getByRole('heading', { name: meta.full_name })).toBeVisible()
  await expect(page.locator('.revision')).toHaveCount(2)
  await fits(page)
  expect(requests).toHaveLength(8)
  const report = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(report.violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary])).toEqual([])
  await button(page, 'Share discovery').click()
  await expect(page.getByLabel('Share URL')).toHaveValue(/explore\/\?repo=Owner%2FProject$/)
  await expect(button(page, 'Save PNG')).toBeEnabled()
  await page.keyboard.press('Escape')
  await page.route('https://api.github.com/**', (route) =>
    route.fulfill({
      status: 403,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-expose-headers': 'X-RateLimit-Remaining, X-RateLimit-Reset',
        'x-ratelimit-remaining': '0',
        'x-ratelimit-reset': '1797053160',
      },
    }),
  )
  await button(page, 'Refresh').click()
  await expect(page.locator('.lookup-warning')).toContainText('05:26:00 UTC')
  await expect(page.locator('.lookup-time')).toContainText('previous report')
  await expect(page.locator('.revision')).toHaveCount(2)
  await button(page, 'Close').click()
  await q.fill(meta.full_name)
  await q.press('Enter')
  await expect(page.locator('.lookup-time')).toContainText('From this tab’s cache')
})

test('when both revisions have one file the poster shows the byte change', async ({ page }) => {
  await serveHistory(page)
  await page.route('**/git/trees/*', async (route) => {
    const first = route.request().url().includes(sha('c'))
    const json = {
      sha: sha(first ? 'c' : 'd'),
      truncated: false,
      tree: [
        {
          path: 'one.txt',
          type: 'blob',
          mode: '100644',
          sha: sha(first ? 'e' : 'f'),
          size: first ? 12 : 13,
        },
      ],
    }
    await route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json })
  })
  await open(page, 'explore/?repo=Owner%2FProject')
  await button(page, 'Explore').click()
  await expect(page.locator('.inventory-row strong')).toHaveText(['1', '1', '12 B', '13 B'])
  await button(page, 'Share discovery').click()
  await expect(page.locator('dialog canvas')).toHaveAccessibleName('Project · 12 B → 13 B')
  await expect(button(page, 'Save PNG')).toBeEnabled()
})
