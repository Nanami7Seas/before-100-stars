import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { verify, verifySiteInventory } from '../scripts/verify.ts'
import { coverageFromHours, coverageHours } from '../scripts/stars/growth.ts'
import type { CurrentRecord, Entry, GitArchive, StarArchive, Story } from '../src/lib/schema.ts'

const json = (file: string) => JSON.parse(readFileSync('data/' + file, 'utf8'))
const collection: Entry[] = json('collection.json')

// Every mutation gets fresh in-memory records. The checked-in files are read-only.
function fixture(slug: string) {
  const entry = structuredClone(collection.find((x) => x.slug === slug)!)
  const coverage: ReturnType<typeof coverageFromHours> = json('coverage.json')
  const current: CurrentRecord = json('current/' + slug + '.json')
  const git: GitArchive = json('git/' + slug + '.json')
  const stars: StarArchive = json('stars/' + slug + '.json')
  const story: Story = json('stories/' + slug + '.json')
  const files = new Map<string, unknown>([
    ['collection.json', [entry]],
    ['coverage.json', coverage],
    ['current/' + slug + '.json', current],
    ['git/' + slug + '.json', git],
    ['stars/' + slug + '.json', stars],
    ['stories/' + slug + '.json', story],
  ])
  for (const row of git.snapshots)
    if (row.treePartial) {
      const file = 'trees/' + row.sha + '.json'
      files.set(file, json(file))
    }
  const run = () =>
    verify((file) => {
      if (!files.has(file)) throw new Error('Missing fixture ' + file)
      return files.get(file)
    })
  return {
    entry,
    coverage,
    current,
    git,
    stars,
    story,
    files,
    run,
    early: git.snapshots[1],
    now: git.snapshots.at(-1)!,
    growth: stars.growth,
  }
}

function rejects(slug: string, cases: [(x: ReturnType<typeof fixture>) => void, RegExp][]) {
  for (const [change, reason] of cases) {
    const x = fixture(slug)
    change(x)
    assert.throws(x.run, reason, String(change))
  }
}

test('offline gate checks every published exhibit and ignores unlisted drafts', () => {
  const stats = verify()
  assert.equal(stats.projects, collection.length)
  assert.ok(stats.observations >= stats.projects)
  assert.ok(stats.snapshots >= stats.projects * 3)
  const one = fixture('vue')
  one.files.set('git/unfinished.json', null)
  assert.equal(one.git.separateHistory, true)
  assert.notEqual(one.entry.repo, one.stars.repo)
  assert.ok(Date.parse(one.git.snapshots[0].committedAt) < Date.parse(one.current.createdAt))
  assert.equal(one.run().projects, 1)
})

test('all slugs and identities are checked before constructing data paths', () => {
  const first = collection[0]
  for (const bad of [
    { ...first, slug: '../other' },
    { ...first, slug: 'demo\\data' },
    { ...first, slug: 42 },
    { ...first, slug: 'another', repo: first.repo.toUpperCase() },
    { ...first, slug: 'another', repo: 'a/..' },
    { ...first, repo: 'different/repo' },
    { ...first, slug: 'another', repo: 'valid/name', category: 'constructor' },
  ]) {
    const calls: string[] = []
    assert.throws(
      () =>
        verify((file) => {
          calls.push(file)
          return [first, bad]
        }),
      /slug|entry|repository|category/i,
    )
    assert.deepEqual(calls, ['collection.json'])
  }
  rejects('bat', [
    [(x) => x.current.id++, /star target/],
    [(x) => (x.current.fork = true), /non-fork/],
    [(x) => (x.current.repo = 'bad/name'), /current repository/],
    [(x) => (x.current.createdAt = '2018-02-29T00:00:00Z'), /timestamp/],
    [(x) => (x.current.capturedAt = x.current.createdAt), /repository lifetime/],
    [(x) => (x.entry.matchedTo = x.entry.slug), /anchor/],
    [(x) => (x.entry.matchedTo = 'missing'), /anchor/],
  ])
  const a = fixture('bat')
  const b = fixture('axios')
  b.entry.matchedTo = a.entry.slug
  const run = () =>
    verify((file) =>
      file === 'collection.json' ? [a.entry, b.entry] : (a.files.get(file) ?? b.files.get(file)),
    )
  assert.throws(run, /outside anchor hour/)
  b.current.id = a.current.id
  assert.throws(run, /Duplicate numeric repository ID/)
})

test('counter fields, event kind, aliases and archive coordinates must agree', () => {
  rejects('bat', [
    [(x) => (x.stars.stars = 100), /below 100/],
    [(x) => x.stars.repoId++, /another repository/],
    [(x) => (x.stars.repo = 'other/name'), /another repository/],
    [(x) => x.stars.line++, /archive, line/],
    [(x) => (x.stars.archive = 'https://other.invalid/file.json.gz'), /archive, line/],
    [(x) => (x.stars.sha256 = '0'.repeat(64)), /SHA-256/],
    [(x) => (x.stars.event = 'PushEvent'), /Event type/],
    [(x) => (x.stars.eventId = null), /event ID/],
    [(x) => (x.stars.pr = null), /PR number/],
    [(x) => (x.stars.branch = '../not-a-branch'), /observation branch/],
    [(x) => (x.stars.field = 'repository.stargazers'), /Counter field/],
    [(x) => x.growth.aliases.push('other/repo'), /aliases/],
    [(x) => (x.growth.query = 'https://play.clickhouse.com/?query=SELECT+1'), /Growth query/],
  ])
  rejects('react', [
    [(x) => x.stars.later!.pop(), /pinned observations/],
    [(x) => (x.stars.later![0].at = x.stars.at), /chronological/],
    [(x) => (x.stars.later![1].sha = x.stars.sha), /archived observation/],
    [(x) => (x.stars.later![0].sha256 = x.stars.sha256), /Duplicate archive/],
  ])
  // A historical filename can be dated the previous day. Balances can drop.
  const legacy = fixture('axios')
  assert.equal(legacy.stars.event, 'PushEvent')
  assert.ok(!legacy.stars.archive.includes(legacy.stars.at.slice(0, 10)))
  legacy.current.stars = 0
  assert.doesNotThrow(legacy.run)
})

test('calendar months, exact 24-hour buckets and milestone seconds constrain each other', () => {
  rejects('bat', [
    [(x) => (x.growth.first = '2012-09-02T12:00:00Z'), /First event/],
    [(x) => x.growth.next30.pop(), /30 daily/],
    [(x) => (x.growth.next30[12] = -1), /30 daily/],
    [(x) => (x.growth.through = '2025-04-30T23:59:59.000Z'), /growth window/],
    [(x) => x.growth.monthly.splice(1, 1), /Month gap/],
    [(x) => x.growth.monthly.pop(), /exclusive cutoff/],
    [(x) => (x.growth.monthly[0][1] = 0), /empty first month/],
    [(x) => x.growth.milestones.shift(), /extra milestones/],
    [(x) => (x.growth.milestones[0][1] = x.growth.first!), /Milestone contradicts/],
    [(x) => (x.growth.milestones[1][0] = 100), /ordinal/],
    [(x) => (x.growth.next30[29] = x.growth.monthly.reduce((n, m) => n + m[1], 0)), /Daily window/],
  ])
  // Moving day-one events later preserves the overall sum but would make the
  // 100th event on May 29 impossible. This catches a day-offset bug.
  const react = fixture('react')
  react.growth.next30[9] += react.growth.next30[0]
  react.growth.next30[0] = 0
  assert.throws(react.run, /Daily window/)
})

test('30-day coverage follows the shared hourly evidence in both directions', () => {
  rejects('react', [
    [(x) => (x.growth.eligible = false), /30-day coverage/],
    [(x) => x.files.delete('coverage.json'), /Missing fixture coverage/],
    [(x) => (x.coverage.observedSha256 = '0'.repeat(64)), /SHA-256/],
    [(x) => x.coverage.emptyHours.reverse(), /Coverage manifest/],
    [(x) => x.coverage.emptyHours.shift(), /Coverage manifest/],
    [(x) => x.coverage.additionalHours.pop(), /Coverage manifest/],
    [(x) => (x.coverage.query += '&limit=1'), /Coverage manifest/],
    [(x) => (x.coverage.from = x.coverage.through), /Coverage manifest/],
  ])
  rejects('home-assistant', [[(x) => (x.growth.eligible = true), /30-day coverage/]])

  // Even a coherent index with a new hash can change coverage. The last hour
  // intersects React's window for only five minutes and 58 seconds.
  const x = fixture('react')
  const last = Date.parse('2013-06-28T21:00:00Z') / 1000
  const hours = [...coverageHours(x.coverage)].filter((n) => n !== last)
  x.files.set('coverage.json', coverageFromHours(hours))
  assert.throws(x.run, /30-day coverage/)
})

test('Git stages bind to their own observations, releases and capture times', () => {
  rejects('bat', [
    [(x) => (x.git.repo = 'wrong/project'), /Git repository/],
    [(x) => (x.early.sha = '../wrong'), /SHA-1/],
    [(x) => (x.early.sha = x.now.sha), /archived observation/],
    [
      (x) => (x.early.committedAt = new Date(Date.parse(x.stars.at) + 1000).toISOString()),
      /archived observation/,
    ],
    [(x) => (x.now.committedAt = '2999-01-01T00:00:00Z'), /Git capture/],
    [(x) => (x.git.snapshots[2].tag = 'wrong'), /pinned tag/],
    [(x) => (x.git.snapshots[2].id = 'early'), /repeated snapshot/],
    [(x) => x.git.snapshots.splice(1, 1), /snapshot stages/],
  ])
  const react = fixture('react')
  const index = react.git.snapshots.findIndex((s) => s.id === 'release')
  const prior = react.git.snapshots[index - 1]
  const reading = react.stars.later!.find((s) => s.sha === prior.sha)!
  // Preserve the order of the Git commits but violate the order of the displayed dates.
  const release = react.git.snapshots[index]
  release.committedAt = new Date(Date.parse(reading.at) - 1000).toISOString()
  assert.ok(Date.parse(prior.committedAt) < Date.parse(release.committedAt))
  assert.throws(react.run, /Displayed dates/)
})

test('a second dated observation cannot change the content of the same Git commit', () => {
  const vue = fixture('vue')
  const [a, b] = vue.git.snapshots.filter((s) => s.id === 'later2' || s.id === 'later3')
  assert.equal(a.sha, b.sha)
  assert.doesNotThrow(vue.run)
  b.subject += ' changed'
  assert.throws(vue.run, /One commit has inconsistent snapshots/)
})

test('file counts, full tree paths, generated root listings and source totals agree', () => {
  rejects('bat', [
    [(x) => x.early.files++, /Tree file count/],
    [(x) => (x.early.tree[0] = '../escape'), /Unsafe Git path/],
    [(x) => (x.early.tree[0] = x.early.tree[1]), /Duplicate Git path/],
    [(x) => (x.early.tree[0] = x.early.tree[1] + '/child'), /directory/],
    [(x) => x.early.languages.Rust++, /Language totals/],
    [(x) => (x.early.sourceFiles = x.early.files + 1), /Source file count/],
    [(x) => (x.early.contributors = x.early.commits + 1), /contributor/],
    [(x) => (x.early.manifest!.dependencies = -2), /manifest metadata/],
    [(x) => (x.early.manifest!.path = 'README.md'), /Manifest path/],
  ])
  rejects('react', [
    [(x) => x.files.delete('trees/' + x.now.sha + '.json'), /Missing fixture trees/],
    [(x) => x.now.tree.pop(), /Root listing/],
    [(x) => (x.files.get('trees/' + x.now.sha + '.json') as string[]).pop(), /Tree file count/],
  ])
})

test('complete excerpts must hash as Git blobs, clipped ones need licensed attribution too', () => {
  rejects('bat', [
    [(x) => (x.early.readme!.text = '!' + x.early.readme!.text!.slice(1)), /Git blob/],
    [(x) => x.early.readme!.bytes++, /Git blob/],
    [(x) => (x.early.readme!.redacted = true), /redaction marker/],
    [(x) => (x.early.readme!.truncated = true), /Truncated preview/],
    [(x) => (x.early.code!.path = 'README.md'), /selected file/],
    [(x) => (x.early.code!.text = 'https://host.invalid/?token=example'), /unredacted/],
    [(x) => (x.early.code!.text = 'https://discord.gg/example'), /unredacted/],
    [(x) => (x.git.notices[x.early.license!.notice] += 'x'), /notice SHA-256/],
    [(x) => (x.early.license!.notice = 'f'.repeat(64)), /mismatched notice/],
    [(x) => delete x.early.license, /reviewed license/],
    [(x) => (x.git.snapshots[0].code!.text = 'unlicensed'), /reviewed license/],
  ])
})

test('bilingual copy and dated story references cannot quietly regress', () => {
  rejects('bat', [
    [(x) => (x.story.slug = 'different'), /story slug/],
    [(x) => (x.story.hook.zh = 'TODO'), /bilingual copy/],
    [(x) => (x.story.events[0].text.en = ''), /bilingual copy/],
    [(x) => (x.story.events[0].date = '2018-02-30'), /event date/],
    [(x) => x.story.events.reverse(), /event date/],
    [(x) => (x.story.thenSource = 'unknown'), /Unresolved story citation/],
    [(x) => (x.story.story[0].source = 'constructor'), /Unresolved story citation/],
    [(x) => (x.story.sources.request.url = 'javascript:alert(1)'), /HTTPS source/],
    [(x) => (x.story.sources.request.url = 'https://user@host.dev/page'), /source host/],
    [
      (x) => (x.story.sources.request.url = 'https://github.com/sharkdp/bat/blob/main/README.md'),
      /SHA-1/,
    ],
  ])
})

test('retired fields cannot leak into exhibit exports', () => {
  rejects('bat', [
    [(x) => Object.assign(x.entry, { roundVersion: 1 }), /Retired field in collection/],
    [(x) => Object.assign(x.story, { blind: x.story.hook }), /Retired field in published story/],
  ])
})

test('the static size budget counts all files and allows exactly 100 MB', () => {
  const files = new Map([
    ['index.html', 200_000],
    ['trees/large.json', 99_800_000],
  ])
  assert.equal(verifySiteInventory(files), 100_000_000)
  files.set('extra.bin', 1)
  assert.throws(() => verifySiteInventory(files), /exceeds 100000000 bytes: 100000001/)
})

test('the published inventory rejects retired routes and assets even without incoming links', () => {
  for (const path of [
    'challenge/index.html',
    'zh/challenge/index.html',
    'rounds/0123456789abcdef.json',
    'og/en-challenge.png',
    'og/zh-challenge.png',
    '_astro/Challenge.ABC.js',
    '_astro/challenge.ABC.css',
  ]) {
    assert.throws(() => verifySiteInventory(new Map([[path, 1]])), /Retired route or asset/)
  }
})
