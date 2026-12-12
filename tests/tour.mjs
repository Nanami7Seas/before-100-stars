// Extended release check. Drive the actual controls for every exhibit in both
// languages, including large file indexes.
import { strict as assert } from 'node:assert'
import { existsSync, readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { startPreview } from '../scripts/preview.ts'
import { collection } from '../src/lib/collection.ts'
import { common, number } from '../src/lib/words.ts'

const projects = collection()
const server = await startPreview()
const channel =
  process.env.PW_CHANNEL ||
  (existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'chrome' : undefined)
let browser
const errors = []
const paths = (s) =>
  new Set(s.treePartial ? JSON.parse(readFileSync('data/trees/' + s.sha + '.json', 'utf8')) : s.tree)

async function tour(lang, width) {
  const page = await browser.newPage({
    viewport: { width, height: 930 },
    reducedMotion: 'reduce',
    colorScheme: lang === 'zh' ? 'dark' : 'light',
  })
  page.setDefaultTimeout(10000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + response.url())
  })
  await page.route('**/*', (route) => {
    if (route.request().url().startsWith(server.url)) return route.continue()
    errors.push('Unexpected request ' + route.request().url())
    return route.abort()
  })
  const machine = page.locator('#machine')
  let stages = 0,
    pairs = 0
  async function fits(context) {
    const excess = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    assert.equal(excess, 0, context + ' overflows by ' + excess + ' px')
  }
  try {
    for (const project of projects) {
      const prefix = lang === 'zh' ? 'zh/' : ''
      const name = lang + ' ' + project.slug
      const response = await page.goto(server.url + prefix + 'project/' + project.slug + '/')
      assert.equal(response.status(), 200, name)
      await page
        .locator('astro-island[ssr]:not([client="visible"])')
        .first()
        .waitFor({ state: 'detached' })
      await page.evaluate(() => document.fonts.ready)
      const snapshots = project.git.snapshots
      for (const [index, s] of snapshots.entries()) {
        const step = name + ' ' + s.id
        await machine.locator('.scrubber').fill(String(index))
        await machine.locator('.snapshot-label a[href="#proof-' + s.id + '"]').waitFor()
        assert.ok(
          (await machine.locator('.commit-ref').getAttribute('href')).endsWith('/commit/' + s.sha),
          step,
        )
        assert.deepEqual(
          await machine.locator('.readouts dd').allTextContents(),
          [s.files, s.lines, s.contributors, s.commits].map(number),
          step,
        )
        for (const tab of ['readme', 'code', 'tree']) {
          const label =
            tab === 'readme' ? 'README' : tab === 'code' ? common.source[lang] : common.tree[lang]
          const control = machine
            .getByRole('button', { name: label, exact: true })
            .and(machine.locator('.artifact-tabs button'))
          await control.click()
          assert.equal(await control.getAttribute('aria-pressed'), 'true', step + ' ' + tab)
          const pane = machine.locator('.archive-scroll')
          if (tab === 'tree') {
            await pane.locator('.files').waitFor()
            await pane.locator('.file-status[role="status"]').waitFor({ state: 'detached' })
            if (s.files) assert.ok(await pane.locator('.file-row').count(), step + ' file rows')
          } else {
            const available = !!s[tab]?.text?.trim()
            assert.equal(await pane.locator('.no-artifact').count(), available ? 0 : 1, step + ' ' + tab)
            assert.equal(
              await pane.locator('script,img,object,embed,iframe,style,svg:not(.lucide)').count(),
              0,
              step + ' unexpected active content',
            )
            if (available)
              assert.ok((await pane.innerText()).trim().length, step + ' ' + tab + ' empty text')
          }
          await fits(step + ' ' + tab)
        }
        stages++
      }
      await machine.locator('.artifact-tabs button').first().click()
      await machine.locator('.room-nav button').nth(1).click()
      const files = snapshots.map(paths)
      const selects = machine.locator('.pair-choice select')
      for (const [i, a] of snapshots.entries()) {
        for (let j = i + 1; j < snapshots.length; j++) {
          const b = snapshots[j]
          const key = name + ' ' + a.id + ' / ' + b.id
          await selects.first().selectOption(a.id)
          await selects.last().selectOption(b.id)
          const n = files[i].intersection(files[j]).size
          assert.deepEqual(
            await machine.locator('.path-counts b').allTextContents(),
            [a.files - n, n, b.files - n].map(number),
            key,
          )
          const captions = await machine.locator('.pair-caption').allTextContents()
          assert.ok(
            captions[0].includes(a.sha.slice(0, 7)) && captions[1].includes(b.sha.slice(0, 7)),
            key,
          )
          await fits(key)
          pairs++
        }
      }
      assert.deepEqual(errors, [], name)
      console.log(name, snapshots.length, 'snapshots checked')
    }
    return { lang, width, stages, panes: stages * 3, pairs }
  } finally {
    await page.close()
  }
}

try {
  browser = await chromium.launch({ channel })
  const results = await Promise.all([tour('en', 1280), tour('zh', 360)])
  console.table(results)
} finally {
  await browser?.close()
  await server.close()
}
