import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { gzipSync } from 'node:zlib'
import {
  archiveName,
  assertSequence,
  identity,
  observation,
  readArchive,
  utc,
} from '../scripts/stars/archive.ts'
import { atomic } from '../scripts/stars/cache.ts'
import {
  coverageFromHours,
  coverageHours,
  coverageQuery,
  eligibleWindow,
  eventsQuery,
  growth,
  nameList,
} from '../scripts/stars/growth.ts'
import { targets, type Target } from '../scripts/stars/targets.ts'
import type { StarArchive } from '../src/lib/schema.ts'

// Minimal fixtures exercise both generations of the archive format without a user record.
const old = {
  type: 'PushEvent',
  created_at: '2014-04-30T23:59:59-07:00',
  repository: {
    id: 5,
    name: 'sample',
    owner: 'old',
    stargazers: 99,
    watchers: 7,
    created_at: '2014-04-20T00:00:00Z',
    master_branch: 'master',
    fork: false,
    private: false,
  },
  payload: { ref: 'refs/heads/master', head: 'a'.repeat(40) },
}
const modern = {
  type: 'PullRequestEvent',
  id: '7654321',
  public: true,
  repo: { id: 5, name: 'new/sample' },
  created_at: '2024-02-29T02:00:01Z',
  payload: {
    number: 42,
    action: 'opened',
    pull_request: {
      base: {
        ref: 'main',
        sha: 'b'.repeat(40),
        repo: {
          id: 5,
          full_name: 'new/sample',
          default_branch: 'main',
          fork: false,
          private: false,
          stargazers_count: 101,
          watchers_count: 8,
          created_at: old.repository.created_at,
        },
      },
      head: { sha: 'c'.repeat(40), repo: { id: 6, stargazers_count: 0 } },
    },
  },
}
const target: Target = {
  repoId: 5,
  aliases: ['old/sample', 'new/sample'],
  observations: [
    ['2014-04-30-23', 10],
    ['2024-02-29-2', 14],
  ],
}
const pushes = (entry: unknown) => observation(JSON.stringify(entry), target.observations[0]).source
const pulls = (entry: unknown) => observation(JSON.stringify(entry), target.observations[1]).source

function runCollector(cwd: string, ...args: string[]) {
  return spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '--eval',
      "globalThis.fetch = () => { throw new Error('No network') }; await import(process.argv[1])",
      new URL('../scripts/stars/collect.ts', import.meta.url).href,
      ...args,
    ],
    { cwd, encoding: 'utf8' },
  )
}

test('timeline API uses the original stargazers field and the offset on the actual event', () => {
  const source = pushes(old)
  assert.equal(source.repo, 'old/sample')
  assert.equal(source.at, '2014-05-01T06:59:59.000Z')
  assert.equal(source.archive, 'https://data.gharchive.org/2014-04-30-23.json.gz')
  assert.equal(source.stars, 99)
  assert.equal(source.sha, old.payload.head)
  assert.equal(source.field, 'repository.stargazers')
  assert.equal(source.eventId, null)
  assert.equal(source.pr, null)
  assert.equal(source.sha256, createHash('sha256').update(JSON.stringify(old)).digest('hex'))
})

test('the same numeric repository ID can establish an earlier name even without a star field', () => {
  assert.deepEqual(identity(old), { repoId: 5, repo: 'old/sample' })
  assert.deepEqual(identity({ type: 'WatchEvent', repo: modern.repo }), {
    repoId: 5,
    repo: 'new/sample',
  })
  assert.throws(() => identity({ repository: { id: 5, name: 'sample' } }))
  assert.throws(() => identity({ repo: { id: 0, name: 'new/sample' } }))
})

test('a PR binds the base commit to its repository counter, never the submitter’s fork', () => {
  const source = pulls(modern)
  assert.equal(source.repoId, 5)
  assert.equal(source.stars, 101)
  assert.equal(source.sha, modern.payload.pull_request.base.sha)
  assert.equal(source.field, 'payload.pull_request.base.repo.stargazers_count')
  assert.equal(source.pr, 42)
  assert.equal(source.eventId, modern.id)
  assertSequence(target, [pushes(old), source])
})

test('rejects non-public, misattributed and incomplete evidence', () => {
  for (const invalid of [undefined, null, '99', -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => pushes({ ...old, repository: { ...old.repository, stargazers: invalid } }))
  }
  for (const patch of [{ fork: true }, { private: true }, { master_branch: 'trunk' }]) {
    assert.throws(() => pushes({ ...old, repository: { ...old.repository, ...patch } }))
  }
  for (const head of ['0'.repeat(40), 'abc1234', 'z'.repeat(40)]) {
    assert.throws(() => pushes({ ...old, payload: { ...old.payload, head } }))
  }
  assert.throws(() => pushes({ ...old, created_at: '2010-01-01T00:00:00Z' }))
  assert.throws(() => pulls({ ...modern, repo: { ...modern.repo, id: 6 } }))
  assert.throws(() => pulls({ ...modern, public: false }))
  assert.throws(() => pulls({ ...modern, payload: { ...modern.payload, action: 'closed' } }))
  const missing = structuredClone(modern)
  Reflect.deleteProperty(missing.payload.pull_request.base.repo, 'stargazers_count')
  assert.throws(() => pulls(missing), /Missing star count/)
})

test('sensitive descriptions cannot enter the evidence or inspection output', async (t) => {
  const description = 'https://example.org/?token=fixture-only'
  assert.throws(() => pushes({ ...old, repository: { ...old.repository, description } }), /description/i)
  const event = structuredClone(modern)
  Object.assign(event.payload.pull_request.base.repo, { description })
  const dir = await mkdtemp(join(tmpdir(), 'before-inspect-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const cache = join(dir, '.cache', 'stars')
  await mkdir(cache, { recursive: true })
  const [hour, line] = targets.react.observations[0]
  const contents = '{}\n'.repeat(line - 1) + JSON.stringify(event) + '\n' + JSON.stringify(modern)
  await writeFile(join(cache, archiveName(hour)), gzipSync(contents))
  const saved = join(dir, 'data', 'stars', 'react.json')
  await mkdir(join(dir, 'data', 'stars'), { recursive: true })
  await writeFile(join(dir, 'data', 'coverage.json'), await readFile('data/coverage.json'))
  await writeFile(saved, 'reviewed')
  const inspect = runCollector(dir, '--inspect', hour, modern.repo.name)
  assert.equal(inspect.status, 0)
  assert.doesNotMatch(inspect.stdout + inspect.stderr, /fixture-only/)
  assert.equal(JSON.parse(inspect.stdout).line, line + 1)
  const write = runCollector(dir, 'react', '--write')
  assert.equal(write.status, 1)
  assert.match(write.stderr, /description/i)
  assert.doesNotMatch(write.stdout + write.stderr, /fixture-only/)
  assert.equal(await readFile(saved, 'utf8'), 'reviewed')
})

test('zero and 99 qualify, 100 does not. Later readings require identity and chronology', () => {
  const start = pushes(old)
  const later = pulls(modern)
  assertSequence(target, [{ ...start, stars: 0 }])
  assertSequence(target, [start, { ...later, stars: 98 }])
  assert.throws(() => assertSequence(target, [{ ...start, stars: 100 }]))
  assert.throws(() => assertSequence(target, [{ ...start, stars: -1 }]))
  assert.throws(() => assertSequence(target, [start, start]))
  assert.throws(() => assertSequence(target, [start, { ...later, repoId: 6 }]))
  assert.throws(() => assertSequence(target, [start, { ...later, repo: 'other/sample' }]))
  const retired = { ...target, retired: { 'old/sample': '2014-05-01T06:59:59Z' } }
  assert.throws(() => assertSequence(retired, [start]))
})

test('query is reproducible and constrains aliases, timestamps and deduplication', () => {
  const retired = { ...target, retired: { 'old/sample': '2015-01-01T00:00:00Z' } }
  const url = new URL(eventsQuery(retired, old.repository.created_at))
  assert.equal(url.origin, 'https://play.clickhouse.com')
  const sql = url.searchParams.get('query')!
  assert.match(sql, /SELECT DISTINCT actor_login,created_at/)
  assert.match(sql, /repo_name IN \('old\/sample','new\/sample'\)/)
  assert.match(sql, /repo_name!='old\/sample' OR created_at<1420070400/)
  assert.match(sql, /event_type='WatchEvent' AND action='started'/)
  assert.match(sql, /created_at<1746057600/)
  assert.equal(nameList(['one/.github']), "'one/.github'")
  for (const bad of [
    "owner/x' OR 1=1",
    'a/..',
    'http://github.com/org/repo',
    'one/repo?query',
    'one/a/b',
  ]) {
    assert.throws(() => nameList([bad]))
  }
  for (const bad of ['2024-01-01-24', '../file', '2024-02-30-1']) assert.throws(() => archiveName(bad))
  for (const bad of ['2020-01-01', '2020-01-01T00:00:00', '2021-02-29T00:00:00Z'])
    assert.throws(() => utc(bad))
})

const anchor = '2024-12-31T23:30:00Z'
const t = Date.parse(anchor) / 1000
const day = 86400
function allHours(at: string) {
  const hour = Math.floor(Date.parse(at) / 3600000) * 3600
  return new Set(Array.from({ length: 721 }, (_, i) => hour + i * 3600))
}

test('rolling 24-hour buckets use half-open intervals while the chart uses UTC months', () => {
  const events = [t - 1, t, t, t + 1800, t + day - 1, t + day, t + 30 * day - 1, t + 30 * day]
  const result = growth(target, old.repository.created_at, anchor, events, allHours(anchor))
  assert.equal(result.first, '2024-12-31T23:29:59.000Z')
  assert.deepEqual(result.next30, [4, 1, ...Array(27).fill(0), 1])
  assert.deepEqual(result.monthly, [
    ['2024-12', 3],
    ['2025-01', 5],
    ['2025-02', 0],
    ['2025-03', 0],
    ['2025-04', 0],
  ])
  assert.deepEqual(result.milestones, [])
  assert.equal(result.eligible, true)
  for (const invalid of [[], [t, t - 1], [t + 0.5], [Date.parse('2025-05-01T00:00:00Z') / 1000]]) {
    assert.throws(() => growth(target, old.repository.created_at, anchor, invalid, allHours(anchor)))
  }
})

test('milestones select the 100th and 1,000th observed events, including ties', () => {
  const events = [...Array<number>(99).fill(t), ...Array<number>(900).fill(t + 4), t + 6]
  const result = growth(target, old.repository.created_at, anchor, events, allHours(anchor))
  assert.deepEqual(result.milestones, [
    [100, '2024-12-31T23:30:04.000Z'],
    [1000, '2024-12-31T23:30:06.000Z'],
  ])
  assert.equal(result.next30[0], 1000)
})

test('a missing edge hour, a documented outage or an incomplete 30-day interval prevents a full-window comparison', () => {
  const hours = allHours(anchor)
  hours.delete(t - 1800 + 720 * 3600)
  assert.equal(eligibleWindow(anchor, hours), false)
  for (const date of ['2023-05-14T17:00:00Z', '2025-04-01T00:00:01Z']) {
    assert.equal(eligibleWindow(date, allHours(date)), false)
  }
  const midnight = '2025-04-01T00:00:00Z'
  const april = allHours(midnight)
  april.delete(Date.parse('2025-05-01T00:00:00Z') / 1000)
  assert.equal(eligibleWindow(midnight, april), true)
})

const firstHour = Date.parse('2012-09-01T00:00:00Z') / 1000
const stop = Date.parse('2025-05-01T00:00:00Z') / 1000
const complete = () => Array.from({ length: (stop - firstHour) / 3600 }, (_, i) => firstHour + i * 3600)

test('global coverage preserves zero-event hours separately from known partial gaps', () => {
  const lost = Date.parse('2024-12-31T23:00:00Z') / 1000
  const rows = complete().filter((hour) => hour !== lost)
  const manifest = coverageFromHours(rows)
  assert.equal(manifest.query, coverageQuery)
  assert.deepEqual(manifest.emptyHours, ['2024-12-31T23:00:00.000Z'])
  assert.equal(manifest.observedHours, rows.length)
  assert.equal(manifest.observedSha256, createHash('sha256').update(JSON.stringify(rows)).digest('hex'))
  const recovered = coverageHours(manifest)
  assert.deepEqual([...recovered], rows)
  assert.equal(eligibleWindow(anchor, recovered), false)
  assert.equal(eligibleWindow('2025-01-01T00:00:00Z', recovered), true)
  for (const at of manifest.additionalHours) {
    assert.ok(recovered.has(Date.parse(at) / 1000))
    assert.equal(eligibleWindow(at, recovered), false)
  }
  const documented = '2023-05-14T19:00:00.000Z'
  const changed = coverageFromHours(rows.filter((hour) => hour !== Date.parse(documented) / 1000))
  assert.ok(changed.emptyHours.includes(documented))
  assert.ok(!changed.additionalHours.includes(documented))
  for (const invalid of [
    null,
    [],
    rows.slice(1),
    rows.slice(0, -1),
    [firstHour, firstHour, stop - 3600],
    [firstHour, firstHour + 1, stop - 3600],
    [firstHour, firstHour + 7200, firstHour + 3600, stop - 3600],
  ])
    assert.throws(() => coverageFromHours(invalid), /hours/)
})

test('coverage refresh is explicit and a bad replay cannot replace reviewed files', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'before-coverage-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const cache = join(dir, '.cache', 'stars')
  const queryFile = join(cache, createHash('sha256').update(coverageQuery).digest('hex') + '.json')
  const saved = join(dir, 'data', 'coverage.json')
  await mkdir(cache, { recursive: true })
  const hours = complete()
  await writeFile(queryFile, JSON.stringify({ hours }))
  assert.equal(runCollector(dir, '--coverage', '--write').status, 0)
  const original = await readFile(saved, 'utf8')
  assert.deepEqual(JSON.parse(original), coverageFromHours(hours))
  assert.equal(runCollector(dir, '--coverage').status, 0)
  hours.splice(3, 1)
  await writeFile(queryFile, JSON.stringify({ hours }))
  const drift = runCollector(dir, '--all', '--write')
  assert.equal(drift.status, 1)
  assert.match(drift.stderr, /Shared coverage differs/)
  await writeFile(queryFile, JSON.stringify({ hours: hours.slice(0, -1) }))
  const clipped = runCollector(dir, '--coverage', '--write')
  assert.equal(clipped.status, 1)
  assert.match(clipped.stderr, /boundary hours/)
  assert.equal(await readFile(saved, 'utf8'), original)
  assert.deepEqual(await readdir(join(dir, 'data')), ['coverage.json'])
})

test('line references follow LF/CRLF even when a JSON string contains a Unicode line separator', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'before-stars-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const file = join(dir, 'test.gz')
  const content = '{"body":"a\u2028b\u2029c"}\r\n{"id":2}\n{"id":3}'
  const bytes = gzipSync(content)
  await writeFile(file, bytes)
  const rows: [string, number][] = []
  await readArchive(file, (text, n) => rows.push([text, n]))
  assert.equal(rows.length, 3)
  assert.deepEqual(rows[1], ['{"id":2}', 2])
  await writeFile(file, bytes.subarray(0, -4))
  await assert.rejects(readArchive(file, () => {}))
})

test('an interrupted evidence refresh keeps the last valid file and removes its draft', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'before-stars-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const file = join(dir, 'entry.json')
  await atomic(file, (draft) => writeFile(draft, 'valid'))
  await assert.rejects(
    atomic(file, async (draft) => {
      await writeFile(draft, 'partial')
      throw new Error('transfer interrupted')
    }),
    /transfer interrupted/,
  )
  assert.equal(await readFile(file, 'utf8'), 'valid')
  assert.deepEqual(await readdir(dir), ['entry.json'])
})

test('every published reading can be located in the pinned source manifest', async () => {
  for (const [slug, target] of Object.entries(targets)) {
    const evidence: StarArchive = JSON.parse(await readFile('data/stars/' + slug + '.json', 'utf8'))
    const points = [evidence, ...(evidence.later ?? [])]
    assertSequence(target, points)
    assert.equal(points.length, target.observations.length, slug)
    for (const [i, p] of points.entries()) {
      const [hour, line] = target.observations[i]
      assert.equal(p.archive, 'https://data.gharchive.org/' + hour + '.json.gz')
      assert.equal(p.line, line)
      assert.match(p.sha256, /^[\da-f]{64}$/)
      assert.match(p.sha, /^[\da-f]{40}$/)
    }
    assert.deepEqual(evidence.growth.aliases, target.aliases)
    assert.equal(evidence.growth.next30.length, 30)
    assert.ok(evidence.growth.next30.every((n) => Number.isSafeInteger(n) && n >= 0))
  }
})

test('React reproduces its first recorded PR and a separately aggregated 30-day result', async () => {
  const react: StarArchive = JSON.parse(await readFile('data/stars/react.json', 'utf8'))
  assert.equal(react.stars, 1)
  assert.equal(react.at, '2013-05-29T21:05:58.000Z')
  assert.equal(react.pr, 8)
  assert.equal(react.sha, '27eb172a2fe7d5e74a3c749be441fa81c2cc0e4d')
  assert.equal(react.sha256, 'c0a7afd787b75975f95e74e23dae01268a8d16c4c1e59721f53b3c05492d4953')
  assert.equal(
    react.growth.next30.reduce((total, n) => total + n, 0),
    1499,
  )
})
