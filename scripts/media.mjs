import { existsSync } from 'node:fs'
import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import sharp from 'sharp'
import gifenc from 'gifenc'
import { startPreview } from './preview.ts'
import { collection } from '../src/lib/collection.ts'
import { overviewPoster } from '../src/lib/poster.ts'
import { publication } from '../src/lib/publication.ts'

const output = 'docs/media/'
const catalog = collection()
const react = catalog.find((x) => x.slug === 'react')
if (!react) throw new Error('Missing React exhibit')
const channel =
  process.env.PW_CHANNEL ||
  (existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'chrome' : undefined)
const server = await startPreview()
let browser
const errors = []
try {
  await mkdir(output, { recursive: true })
  await copyFile('dist/notices.txt', output + 'notices.txt')
  const total = catalog.reduce((n, x) => n + x.git.snapshots.length, 0)
  for (const lang of ['en', 'zh']) {
    const cover = overviewPoster(lang)
    cover.foot = lang === 'en' ? 'English  /  简体中文' : '简体中文  /  English'
    const credit =
      lang === 'en'
        ? `${catalog.length} repositories  /  ${total} Git snapshots`
        : `${catalog.length} 个仓库  /  ${total} 个 Git 快照`
    await writeFile(output + 'cover-' + lang + '.png', await publication(cover, credit))
  }
  browser = await chromium.launch({ channel })
  const page = await browser.newPage({
    deviceScaleFactor: 1,
    locale: 'en-US',
    colorScheme: 'light',
    reducedMotion: 'reduce',
  })
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/*', (route) => {
    if (route.request().url().startsWith(server.url)) return route.continue()
    errors.push('Unexpected external resource')
    return route.abort()
  })
  async function visit(route, width, height, colorScheme = 'light') {
    await page.emulateMedia({ colorScheme })
    await page.setViewportSize({ width, height })
    await page.goto(server.url + route)
    await page
      .locator('astro-island[ssr]:not([client="visible"])')
      .first()
      .waitFor({ state: 'detached' })
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all(
        [...document.images].filter((img) => img.loading !== 'lazy').map((img) => img.decode()),
      )
    })
  }
  async function scrollTo(selector, margin = 0) {
    await page
      .locator(selector)
      .first()
      .evaluate(
        (el, offset) =>
          window.scrollTo({
            top: window.scrollY + el.getBoundingClientRect().top - offset,
            behavior: 'instant',
          }),
        margin,
      )
  }
  const capture = async (name) => {
    const image = await page.screenshot({ animations: 'disabled', type: 'png' })
    await writeFile(output + name + '.png', image)
    console.log(name, page.viewportSize())
  }
  await visit('', 1440, 997)
  await capture('museum')
  await visit('zh/', 1440, 995, 'dark')
  await capture('museum-zh')
  await visit('', 390, 895)
  await capture('mobile')
  await visit('project/react/', 1366, 1060)
  await capture('react')
  await visit('project/react/?view=compare', 1366, 1100)
  await scrollTo('#machine')
  await capture('compare')
  await visit('project/react/?view=compare&paths=both', 1250, 888)
  await page.locator('.path-results li').first().waitFor()
  await scrollTo('.paired-metrics', 18)
  await capture('paths')
  await visit('project/vue/#june-2018', 1320, 720)
  await page.locator('#june-2018 astro-island[ssr]').first().waitFor({ state: 'detached' })
  const june = await page.locator('#june-2018').boundingBox()
  await page.setViewportSize({ width: 1320, height: Math.ceil(june.height) + 84 })
  await scrollTo('#june-2018', 42)
  await capture('june')
  await visit('zh/project/react/', 1320, 1050, 'dark')
  await capture('react-zh')
  await visit('project/react/', 1340, 920)
  await scrollTo('#growth', 40)
  await page.locator('#growth astro-island[ssr]').first().waitFor({ state: 'detached' })
  await capture('activity')
  await visit('project/react/?month=2019-02#growth', 1340, 1074)
  await page.locator('.event-reading').waitFor()
  await scrollTo('#growth', 40)
  await capture('milestones')

  // Capture the actual play button's discrete stages at rest. Only rescale and
  // encode the frames. No mock browser chrome, DOM replacements or overlays.
  await visit('project/react/', 1260, 886)
  await scrollTo('.project-head')
  await page.locator('.play').click()
  await page.mouse.move(1, 1)
  const gif = gifenc.GIFEncoder()
  for (const [index, snapshot] of react.git.snapshots.entries()) {
    await page
      .locator('.stop')
      .nth(index)
      .and(page.locator('[aria-current="step"]'))
      .waitFor({ timeout: 6000 })
    await page.locator('.commit-ref[href$="' + snapshot.sha + '"]').waitFor()
    const image = await page.screenshot({ animations: 'disabled' })
    const { data, info } = await sharp(image)
      .resize({ width: 1050 })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    const palette = gifenc.quantize(data, 256)
    gif.writeFrame(gifenc.applyPalette(data, palette), info.width, info.height, {
      palette,
      delay: snapshot.id === 'early' || snapshot.id === 'now' ? 2300 : 1450,
    })
    console.log('Recorded', snapshot.id, snapshot.sha.slice(0, 7))
  }
  gif.finish()
  const animation = Buffer.from(gif.bytes())
  const meta = await sharp(animation, { animated: true }).metadata()
  if (meta.pages !== react.git.snapshots.length) throw new Error('Incomplete recording')
  await writeFile(output + 'time-machine.gif', animation)
  if (errors.length) throw new Error(errors.join('\n'))
} finally {
  await browser?.close()
  await server.close()
}
