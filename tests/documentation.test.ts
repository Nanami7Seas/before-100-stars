import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import test from 'node:test'
import { marked } from 'marked'
import sharp from 'sharp'
import { exhibit, entries } from '../src/lib/collection.ts'

test('both READMEs link the featured projects to their archived counters', () => {
  const featured = ['react', 'vue', 'svelte', 'deno', 'ollama', 'home-assistant']
  const svelte = exhibit(entries.find((entry) => entry.slug === 'svelte')!)
  const snapshot = svelte.git.snapshots.find((s) => s.id === 'early')!
  assert.match(snapshot.readme?.text ?? '', /Coming soon\.\.\./)
  const tests = snapshot.tree.filter((p) => p.startsWith('test/')).length
  assert.equal(tests, 208)
  for (const [file, screenshot] of [
    ['README.md', 'explorer.png'],
    ['README.zh-CN.md', 'explorer-zh.png'],
  ]) {
    const doc = readFileSync(file, 'utf8')
    const rows = [...doc.matchAll(/\[([\d,]+)\]\(data\/stars\/([a-z-]+)\.json\)/g)]
    assert.deepEqual(
      rows.map(([, , slug]) => slug),
      featured,
    )
    for (const [, counter, slug] of rows) {
      const project = exhibit(entries.find((entry) => entry.slug === slug)!)
      assert.equal(counter, String(project.stars.stars))
      assert.ok(doc.includes('[' + project.name + '](data/stories/' + slug + '.json)'))
    }
    assert.ok(doc.includes('](docs/media/' + screenshot + ')'))
    assert.ok(doc.includes('octocat/Hello-World'))
    assert.ok(doc.includes('**' + tests))
  }
})

function markdownFiles(folder: string) {
  return readdirSync(folder)
    .filter((file) => file.endsWith('.md'))
    .map((file) => join(folder, file))
}

test('contributor docs and README links resolve to shipped files and headings', () => {
  const docs = [...markdownFiles('.'), ...markdownFiles('docs'), ...markdownFiles('.github')]
  const links = new Map<string, Set<string>>()
  const headings = new Map<string, Set<string>>()
  for (const source of docs) {
    const targets = new Set<string>(),
      ids = new Set<string>()
    links.set(source, targets)
    headings.set(source, ids)
    const tokens = marked.lexer(readFileSync(source, 'utf8'))
    marked.walkTokens(tokens, (token) => {
      if (token.type === 'link' || token.type === 'image') targets.add(token.href)
      if (token.type === 'html')
        for (const [, ref] of token.raw.matchAll(/\b(?:src|href)="([^"]+)"/g)) targets.add(ref)
      if (token.type === 'heading')
        ids.add(
          token.text
            .toLowerCase()
            .replace(/[^\p{L}\p{N} _-]/gu, '')
            .replace(/ /g, '-'),
        )
    })
  }
  const missing: string[] = []
  for (const [source, targets] of links)
    for (const href of targets) {
      if (/^(?:https?:|mailto:)/.test(href)) continue
      const [path, fragment] = href.split('#').map(decodeURIComponent)
      const target = path ? relative('.', resolve(dirname(source), path)) : source
      const error = source + ' → ' + href
      if (
        target.startsWith('..') ||
        !existsSync(target || '.') ||
        (fragment && target.endsWith('.md') && !headings.get(target)?.has(fragment))
      )
        missing.push(error)
    }
  assert.deepEqual(missing, [])
})

test('the walkthrough contains a frame for every React snapshot and social preview covers have the right size', async () => {
  const asset = (file: string) => sharp('docs/media/' + file, { animated: true }).metadata()
  const gif = await asset('time-machine.gif')
  assert.equal(gif.pages, exhibit(entries.find((x) => x.slug === 'react')!).git.snapshots.length)
  for (const lang of ['en', 'zh']) {
    const image = await asset('cover-' + lang + '.png')
    assert.deepEqual([image.width, image.height], [1200, 630])
  }
})
