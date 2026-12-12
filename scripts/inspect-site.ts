import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import sharp from 'sharp'
import { collection } from '../src/lib/collection.ts'
import { verifySiteInventory } from './verify.ts'

const live = process.env.SITE_URL ? new URL(process.env.SITE_URL) : undefined
const base = (live?.pathname || '/').replace(/\/?$/, '/')
const origin = live?.origin || 'https://local.invalid'
const address = (path: string) => (live?.origin || '') + base + path
const root = 'dist'
const files = new Map<string, number>()
for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
  if (entry.isDirectory()) continue
  const path = join(entry.parentPath, entry.name)
  assert.ok(entry.isFile(), 'Expected a regular file in the static site: ' + path)
  files.set(relative(root, path).split(sep).join('/'), statSync(path).size)
}
const bytes = verifySiteInventory(files)
const read = (path: string) => readFileSync(join(root, path), 'utf8')
const json = (path: string) => JSON.parse(read(path))
const exhibits = collection()
const routes = ['', 'methodology/', 'explore/', ...exhibits.map((x) => 'project/' + x.slug + '/')]
const pages = routes.flatMap((path) => [path, 'zh/' + path])
const docs = new Map<string, string>(
  [...pages.map((p) => p + 'index.html'), '404.html'].map((file) => [file, read(file)]),
)
const images = new Set<string>()

function resolve(href: string, file: string) {
  const url = new URL(href.replaceAll('&amp;', '&'), origin + base + file)
  if (url.origin !== origin) return null
  assert.ok(url.pathname.startsWith(base), `Outside base ${base}: ${file} → ${href}`)
  const path = url.pathname.slice(base.length) + (url.pathname.endsWith('/') ? 'index.html' : '')
  assert.ok(files.has(path), `Broken link: ${file} → ${href}`)
  if (url.hash && docs.has(path))
    assert.ok(
      docs.get(path)!.includes('id="' + url.hash.slice(1) + '"'),
      `Missing section: ${file} → ${href}`,
    )
  return path
}

let internal = 0
for (const [file, html] of docs) {
  // Astro emits quoted attributes. Inspect actual tags only, never escaped source snippets.
  for (const [_, attribute] of html.matchAll(/<(?:a|link|script|img|astro-island)\b([^>]+)>/g)) {
    const href = attribute.match(/\s(?:href|src|component-url|renderer-url)="([^"]+)"/)?.[1]
    if (href && resolve(href, file)) internal++
  }
  if (file === '404.html') {
    assert.match(html, /<meta name="robots" content="noindex"/)
    continue
  }
  const page = file.slice(0, -'index.html'.length)
  const en = page.replace(/^zh\//, '')
  assert.ok(html.includes('<html lang="' + (page === en ? 'en' : 'zh-CN') + '"'), file)
  if (live) {
    assert.ok(html.includes('rel="canonical" href="' + address(page) + '"'), file)
    assert.ok(html.includes('hreflang="zh-Hans" href="' + address('zh/' + en) + '"'), file)
    assert.ok(html.includes('hreflang="en" href="' + address(en) + '"'), file)
    assert.ok(html.includes('hreflang="x-default" href="' + address(en) + '"'), file)
  } else assert.doesNotMatch(html, /rel="canonical"|hreflang=/, 'Preview has no public origin')
  assert.ok(html.includes('property="og:url" content="' + address(page) + '"'), file)
  assert.match(html, /<meta name="description" content="[^"]+"/)
  assert.match(html, /<title>[^<]+<\/title>/)
  const image = html.match(/property="og:image" content="([^"]+)"/)?.[1]
  assert.ok(image?.startsWith(address('og/')), file)
  const path = resolve(image!, file)
  assert.ok(path, file)
  images.add(path)
}
for (const path of images) {
  const meta = await sharp(join(root, path)).metadata()
  assert.deepEqual([meta.format, meta.width, meta.height], ['png', 1200, 630], path)
}
for (const exhibit of exhibits) {
  assert.deepEqual(json('records/' + exhibit.slug + '.json'), exhibit)
  const svg = read('badges/' + exhibit.slug + '.svg')
  assert.match(svg, /^<svg /)
  assert.doesNotMatch(svg, /<(?:script|image|use|foreignObject)\b|\b(?:href|onload)=/i)
  for (const s of exhibit.git.snapshots) {
    if (s.treePartial) {
      const path = 'trees/' + s.sha + '.json'
      const paths = json(path)
      assert.equal(paths.length, s.files)
      assert.deepEqual(paths, JSON.parse(readFileSync(join('data', path), 'utf8')), path)
    }
  }
}
assert.deepEqual(json('coverage.json'), JSON.parse(readFileSync('data/coverage.json', 'utf8')))
const notices = read('notices.txt')
for (const text of [
  'SIL OPEN FONT LICENSE',
  '@preact/signals-core ',
  '@preact/signals ',
  'vite ',
  'VoidZero',
  'lucide-preact ',
])
  assert.ok(notices.includes(text), 'Missing attribution for ' + text)
if (live) {
  assert.ok(read('robots.txt').includes(address('sitemap-index.xml')))
  const xml = [...files.keys()]
    .filter((f) => f.startsWith('sitemap-') && f.endsWith('.xml'))
    .map(read)
    .join('')
  for (const p of pages)
    assert.ok(xml.includes('<loc>' + address(p) + '</loc>'), 'Missing sitemap entry ' + p)
  assert.ok(!xml.includes('/404.html</loc>'))
}
console.log(
  `Verified static output · ${docs.size} pages · ${images.size} social images · ${internal} internal links · ${bytes} bytes`,
)
