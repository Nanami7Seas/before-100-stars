import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  createExploreSession,
  exploreCacheMinutes,
  ExploreError,
  exploreMessage,
  exploreRepository,
  findArchived,
  maxExploreRequests,
  parseRepository,
  type ExploreCode,
  type ExploreStage,
} from '../src/lib/explorer.ts'

const address = 'https://api.github.com/repos/Owner/Project'
const repo = {
  id: 456,
  full_name: 'Owner/Project',
  created_at: '2024-01-03T09:30:00Z',
  default_branch: 'main',
  private: false,
  description: null,
  language: null,
  stargazers_count: 0,
  fork: false,
  archived: false,
}
const head = 'a'.repeat(40)
const root = 'b'.repeat(40)
const topTree = 'c'.repeat(40)
const oldTree = 'd'.repeat(40)
const doc = 'e'.repeat(40)
const oldDoc = 'f'.repeat(40)
const week = { week: Date.parse('2023-12-31T00:00:00Z') / 1000, days: [0, 0, 0, 2, 1, 0, 1], total: 4 }

function revision(sha: string, tree: string, parent = false) {
  return [
    {
      sha,
      parents: parent ? [{ sha: root }] : [],
      commit: {
        committer: { date: sha === head ? '2025-03-01T15:00:00Z' : '2023-02-14T09:30:00Z' },
        tree: { sha: tree },
        message: 'A subject\r\n\nA body',
      },
    },
  ]
}

const file = (path: string, sha = doc, text = '') => ({
  path,
  sha,
  mode: '100644',
  type: 'blob',
  size: Buffer.byteLength(text),
  url: 'https://example.org/code',
})
const blob = (sha: string, text: string) => ({
  sha,
  size: Buffer.byteLength(text),
  encoding: 'base64',
  content: Buffer.from(text).toString('base64') + '\n',
})
const tree = (sha: string, entries: unknown[] = [], truncated = false) => ({
  sha,
  tree: entries,
  truncated,
})
const last = (path: string) => ({
  link: '<https://api.github.com/repositories/456/' + path + '>; rel="last"',
})
const pagedHead = () =>
  Response.json(revision(head, topTree, true), { headers: last('commits?sha=main&per_page=1&page=51') })

// Every test injects a finite queue. No test can silently use the public API.
function fixture(...pages: unknown[]) {
  const calls: string[] = []
  const requests: RequestInit[] = []
  let active = 0
  let peak = 0
  const fetch: typeof globalThis.fetch = async (url, init) => {
    peak = Math.max(peak, ++active)
    calls.push(String(url))
    requests.push(init!)
    await Promise.resolve()
    active--
    if (!pages.length) throw new Error('Unexpected extra request')
    const page = pages.shift()
    if (page instanceof Error) throw page
    return page instanceof Response ? page : Response.json(page)
  }
  return { fetch, calls, requests, peak: () => peak }
}

function fails(code: ExploreCode, retryAt?: string) {
  return (error: unknown) => {
    assert.ok(error instanceof ExploreError)
    assert.equal(error.code, code)
    assert.equal(error.retryAt, retryAt)
    assert.match(exploreMessage(code, 'zh'), /\p{Script=Han}/u)
    assert.ok(exploreMessage(code, 'en').length > 8)
    return true
  }
}

test('only a GitHub HTTPS repository or owner/repo starts a lookup', async () => {
  assert.equal(parseRepository(' Demo-42/.github '), 'Demo-42/.github')
  assert.equal(parseRepository('HTTPS://GitHub.com/demo/js_lib.1.git/'), 'demo/js_lib.1')
  assert.equal(parseRepository('owner/repo/'), 'owner/repo')
  const api = fixture()
  for (const input of [
    '',
    'foo',
    'owner/.',
    'owner/..',
    'a--b/c',
    '-a/c',
    'a-/c',
    'owner/../p',
    'owner/%2e%2e',
    'owner/p?q=x',
    'owner/p#x',
    'owner/p/tree/main',
    'owner/p.git.git',
    'a'.repeat(40) + '/p',
    'o/' + 'p'.repeat(101),
    'https://github.com/user%2Frepo',
    'https://github.com/owner/./repo',
    'https://github.com/owner/repo//',
    'https://github.com:443/owner/repo',
    'https://other@github.com/o/p',
    'https://github.com@elsewhere.test/o/p',
    'https://github.com.subdomain.test/o/p',
    'http://github.com/o/p',
    '//github.com/o/p',
    'file:///owner/project',
    'git@github.com:o/p.git',
    'https:\\github.com\\o\\p',
    'a/b\nc',
  ]) {
    assert.equal(parseRepository(input), null, input)
    await assert.rejects(exploreRepository(input, api), fails('invalid'))
  }
  assert.deepEqual(api.calls, [])
})

test('archive matching prioritizes a current coordinate and rejects ambiguous former names', () => {
  const old = { repo: 'Current/Repo', aliases: ['Org/Repo', 'shared/name'] }
  const other = { repo: 'Another/Project', aliases: ['shared/Name'] }
  const reassigned = { repo: 'Org/Repo', aliases: [] }
  const index = [old, other]
  assert.equal(findArchived(index, 'org/REPO'), old)
  assert.equal(findArchived(index, 'SHARED/name'), undefined)
  assert.equal(findArchived([...index, reassigned], 'org/repo'), reassigned)
  assert.equal(findArchived([old, { ...old }], 'CURRENT/repo'), undefined)
  assert.equal(findArchived(index, 'other/repo'), undefined)
})

test('serial read-only requests pin both trees, ignore remote URLs and preserve text as inert UTF-8', async () => {
  const text = '# 你好\n<script>alert(1)</script>\n![image](https://example.org/pixel)'
  const initial = 'Initial text'
  const api = fixture(
    Response.json(
      {
        ...repo,
        stargazers_count: 7,
        fork: true,
        parent: { full_name: 'parent/name' },
        archived: true,
        default_branch: 'work/dev&limit=3',
        description: '<img src=x>',
        language: 'Go',
      },
      { headers: { date: 'Sun, 02 Mar 2025 15:00:00 GMT' } },
    ),
    pagedHead(),
    revision(root, oldTree),
    tree(oldTree, [file('README', oldDoc, initial)]),
    tree(topTree, [
      file('docs/README.md'),
      file('readme.MD', doc, text),
      { ...file('bin/run'), mode: '100755' },
      { type: 'tree', path: 'docs' },
      { type: 'commit', mode: '160000' },
      { ...file('link'), mode: '120000' },
    ]),
    blob(oldDoc, initial),
    blob(doc, text),
    Response.json([], { headers: last('stargazers/history?per_page=30&page=3') }),
    [{ ...week, week: week.week + 604800 }, week],
  )
  const stages: ExploreStage[] = []
  const report = await exploreRepository('https://github.com/old/name.git', {
    ...api,
    onProgress: (stage) => stages.push(stage),
  })
  assert.deepEqual(api.calls, [
    'https://api.github.com/repos/old/name',
    address + '/commits?sha=work%2Fdev%26limit%3D3&per_page=1',
    address + '/commits?sha=' + head + '&per_page=1&page=51',
    address + '/git/trees/' + oldTree + '?recursive=1',
    address + '/git/trees/' + topTree + '?recursive=1',
    address + '/git/blobs/' + oldDoc,
    address + '/git/blobs/' + doc,
    address + '/stargazers/history?per_page=30',
    address + '/stargazers/history?per_page=30&page=3',
  ])
  for (const init of api.requests) {
    assert.equal(init.method, 'GET')
    assert.equal(init.cache, 'no-store')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    assert.equal(init.referrerPolicy, 'no-referrer')
    assert.deepEqual(init.headers, {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2026-03-10',
    })
    assert.equal(init.body, undefined)
  }
  assert.equal(api.peak(), 1)
  assert.deepEqual(stages, ['metadata', 'commits', 'trees', 'readmes', 'stars'])
  assert.equal(report.capturedAt, '2025-03-02T15:00:00.000Z')
  assert.equal(report.repo, 'Owner/Project')
  assert.equal(report.requested, 'old/name')
  assert.equal(report.parent, 'parent/name')
  assert.equal(report.archived, true)
  assert.equal(report.fork, true)
  assert.equal(report.history, 'root')
  assert.equal(report.commits, 51)
  assert.equal(report.first?.sha, root)
  assert.ok(report.first!.committedAt < report.createdAt)
  assert.equal(report.first?.readme?.text, initial)
  assert.equal(report.first?.bytes, Buffer.byteLength(initial))
  assert.equal(report.latest?.subject, 'A subject')
  assert.equal(report.latest?.files, 3)
  assert.equal(report.latest?.bytes, Buffer.byteLength(text))
  assert.deepEqual(report.latest?.tree, ['docs/README.md', 'readme.MD', 'bin/run'])
  assert.deepEqual(report.latest?.readme, { path: 'readme.MD', text, truncated: false })
  assert.equal(report.stars, 7)
  assert.deepEqual(report.retained, { week: '2023-12-31T00:00:00.000Z', days: week.days, stars: 4 })
  assert.deepEqual(report.warnings, [])
})

test('the longest lookup spends exactly ten GETs, including a pagination check, two blobs and two star pages', async () => {
  const path = 'commits?sha=' + head + '&per_page=1&page='
  const link =
    last(path + '51').link + ', <https://api.github.com/repositories/456/' + path + '52>; rel="next"'
  const api = fixture(
    { ...repo, stargazers_count: 5 },
    pagedHead(),
    Response.json(revision(root, oldTree), { headers: { link } }),
    [],
    tree(oldTree, [file('README', oldDoc, 'old')]),
    tree(topTree, [file('README.md', doc, 'new')]),
    blob(oldDoc, 'old'),
    blob(doc, 'new'),
    Response.json([], { headers: last('stargazers/history?per_page=30&page=2') }),
    [week],
  )
  const report = await exploreRepository(repo.full_name, api)
  assert.equal(maxExploreRequests, 10)
  assert.equal(api.calls.length, 10)
  assert.ok(api.requests.every((r) => r.method === 'GET'))
  assert.equal(api.peak(), 1)
  assert.deepEqual(report.warnings, [])
  assert.equal(report.first?.readme?.text, 'old')
  assert.equal(report.latest?.readme?.text, 'new')
  assert.equal(report.retained?.stars, 4)
})

test('empty, single and zero-star repositories retain useful results with minimal requests', async () => {
  for (const empty of [[], Response.json({ message: 'Git Repository is empty.' }, { status: 409 })]) {
    const api = fixture(repo, empty)
    const result = await exploreRepository(repo.full_name, api)
    assert.equal(result.history, 'empty')
    assert.equal(result.commits, 0)
    assert.equal(result.latest, null)
    assert.equal(result.first, null)
    assert.equal(result.retained, null)
    assert.equal(api.calls.length, 2)
  }
  const api = fixture(
    repo,
    revision(head, topTree),
    tree(topTree, [file('src/main.ts'), { ...file('README'), mode: '120000' }]),
  )
  const result = await exploreRepository(repo.full_name, api)
  assert.equal(result.history, 'single')
  assert.equal(result.commits, 1)
  assert.equal(result.first, result.latest)
  assert.equal(result.first?.readmeStatus, 'missing')
  assert.equal(result.first?.files, 1)
  assert.equal(api.calls.length, 3)
})

test('identical trees and unchanged README objects are downloaded once per lookup', async () => {
  for (const sameTree of [true, false]) {
    const files = [file('.github/README.rst', doc, 'test')]
    const api = fixture(
      repo,
      pagedHead(),
      revision(root, sameTree ? topTree : oldTree),
      ...(sameTree ? [] : [tree(oldTree, files)]),
      tree(topTree, files),
      blob(doc, 'test'),
    )
    const result = await exploreRepository(repo.full_name, api)
    assert.deepEqual(result.latest?.readme, {
      path: '.github/README.rst',
      text: 'test',
      truncated: false,
    })
    assert.deepEqual(result.first?.readme, result.latest?.readme)
    assert.equal(api.calls.length, sameTree ? 5 : 6)
  }
})

test('local path clipping keeps a count while server truncation leaves it unknown', async () => {
  const files = Array.from({ length: 3001 }, (_, i) => file('src/' + i, doc, 'x'))
  const api = fixture(
    repo,
    pagedHead(),
    revision(root, oldTree),
    tree(oldTree, [file('partial')], true),
    tree(topTree, files),
  )
  const result = await exploreRepository(repo.full_name, api)
  assert.equal(result.first?.files, null)
  assert.equal(result.first?.bytes, null)
  assert.equal(result.first?.readmeStatus, 'unavailable')
  assert.equal(result.first?.treePartial, true)
  assert.equal(result.latest?.files, 3001)
  assert.equal(result.latest?.bytes, 3001)
  assert.equal(result.latest?.tree.length, 3000)
  assert.equal(result.latest?.treePartial, true)
  assert.equal(result.latest?.readmeStatus, 'missing')
})

test('tree sizes count every regular path but ignore symlinks and submodules without additional requests', async () => {
  const records = [
    file('copy', doc, '🎨'),
    { ...file('bin/executable', doc, '🎨'), mode: '100755' },
    { ...file('symlink', oldDoc, 'size'), mode: '120000' },
    { type: 'commit', mode: '160000', path: 'vendor' },
    { type: 'tree', mode: '040000', path: 'bin' },
  ]
  for (const [items, files, bytes] of [
    [records, 2, 8],
    [[], 0, 0],
    ...[undefined, -1, 1.25, '1', Number.MAX_SAFE_INTEGER].map(
      (size) => [[...records, { ...file('README'), size }], 3, null] as const,
    ),
  ] as const) {
    const api = fixture(repo, revision(head, topTree), tree(topTree, [...items]))
    const report = await exploreRepository(repo.full_name, api)
    assert.equal(report.latest?.files, files)
    assert.equal(report.latest?.bytes, bytes)
    assert.equal(api.calls.length, 3)
  }
})

test('README previews have safe Unicode boundaries and skip binary, LFS and oversized content', async () => {
  const prefix = 'x'.repeat(24 * 1024 - 1)
  for (const text of [
    prefix + '🎨',
    'unsafe\0byte',
    'version https://git-lfs.github.com/spec/v1\n',
    'x'.repeat(1024 * 1024 + 1),
  ]) {
    const api = fixture(
      repo,
      revision(head, topTree),
      tree(topTree, [file('README.md', doc, text)]),
      blob(doc, text),
    )
    const result = await exploreRepository(repo.full_name, api)
    if (text.endsWith('🎨')) {
      assert.equal(result.first?.readme?.text, prefix)
      assert.equal(result.first?.readme?.truncated, true)
    } else {
      assert.equal(result.first?.readmeStatus, 'unavailable')
      assert.equal(result.first?.readme, null)
    }
    assert.equal(api.calls.length, text.length > 1024 * 1024 ? 3 : 4)
  }
})

test('missing, capped and hostile links cannot turn a current commit into an origin', async () => {
  for (const link of [
    '',
    '<https://example.org/commits?per_page=1&page=2>; rel="last"',
    last('other?per_page=1&page=2').link,
    last('commits?per_page=1&page=-1').link,
    last('commits?per_page=10&page=2').link,
    last('commits?per_page=1&page=3').link.replace('456', '789'),
  ]) {
    const api = fixture(
      repo,
      Response.json(revision(head, topTree, true), { headers: { link } }),
      tree(topTree),
    )
    const result = await exploreRepository(repo.full_name, api)
    assert.equal(result.history, 'partial')
    assert.equal(result.first, null)
    assert.equal(result.commits, null)
    assert.equal(result.latest?.sha, head)
    assert.equal(api.calls.length, 3)
    assert.equal(api.calls.at(-1), address + '/git/trees/' + topTree + '?recursive=1')
  }
  const reversed = revision(root, oldTree)
  reversed[0].commit.committer.date = '2025-03-02T00:00:00Z'
  for (const lastCommit of [
    revision(root, oldTree, true),
    revision(head, topTree),
    reversed,
    Response.json(revision(root, oldTree), { headers: { link: '<https://example.org/>; rel="next"' } }),
  ]) {
    const result = await exploreRepository(
      repo.full_name,
      fixture(repo, pagedHead(), lastCommit, tree(topTree)),
    )
    assert.equal(result.history, 'partial')
    assert.equal(result.first, null)
  }
})

test('a contradictory last/next link needs an empty follow-up from the pinned history', async () => {
  const link =
    last('commits?sha=' + head + '&per_page=1&page=51').link +
    ', <https://api.github.com/repositories/456/commits?sha=' +
    head +
    '&per_page=1&page=52>; rel="next"'
  for (const [next, valid] of [
    [[], true],
    [revision(root, oldTree), false],
    [Response.json([], { headers: { link } }), false],
    [new Response(null, { status: 503 }), false],
  ] as const) {
    const candidate = Response.json(revision(root, oldTree), { headers: { link } })
    const api = fixture(
      repo,
      pagedHead(),
      candidate,
      next,
      ...(valid ? [tree(oldTree)] : []),
      tree(topTree),
    )
    const report = await exploreRepository(repo.full_name, api)
    assert.equal(report.history, valid ? 'root' : 'partial')
    assert.equal(report.commits, valid ? 51 : null)
    assert.equal(report.first?.sha, valid ? root : undefined)
    assert.equal(report.latest?.sha, head)
    assert.equal(api.calls[3], address + '/commits?sha=' + head + '&per_page=1&page=52')
  }
})

test('creation-week stars require actual coverage, seven valid days and consistent totals', async () => {
  const withStars = { ...repo, stargazers_count: 5 }
  const result = await exploreRepository(repo.full_name, fixture(withStars, [], [week]))
  assert.equal(result.retained?.stars, 4)
  for (const history of [
    [{ ...week, week: week.week + 604800 }],
    [{ ...week, week: week.week - 604800 }],
    [week, { ...week, week: week.week - 604800 }],
    [{ ...week, days: [4] }],
    [{ ...week, total: 3 }],
    [{ ...week, total: 8, days: [0, 0, 0, 8, 0, 0, 0] }],
    Response.json([], { headers: last('stargazers/history?per_page=30&page=101') }),
  ]) {
    const api = fixture(withStars, [], history)
    const report = await exploreRepository(repo.full_name, api)
    assert.equal(report.retained, null)
    assert.equal(report.stars, 5)
    assert.equal(api.calls.length, 3)
  }
  const limited = fixture(
    withStars,
    [],
    Response.json([], { headers: last('stargazers/history?per_page=30&page=100') }),
    [{ ...week, week: week.week + 604800 }],
  )
  assert.equal((await exploreRepository(repo.full_name, limited)).retained, null)
})

test('HTTP, network, redirect and malformed responses produce safe bilingual errors', async () => {
  for (const [page, code] of [
    [new TypeError('offline'), 'network'],
    [Response.redirect('https://untrusted.example/'), 'moved'],
    [new Response('not json'), 'malformed'],
    [{ ...repo, private: true }, 'forbidden'],
    [{ ...repo, full_name: '../../redirect' }, 'malformed'],
    [{ ...repo, stargazers_count: -1 }, 'malformed'],
    [new Response(null, { status: 404 }), 'missing'],
    [new Response(null, { status: 403 }), 'forbidden'],
    [new Response(null, { status: 503 }), 'unavailable'],
    [new Response('secondary rate limit', { status: 403 }), 'rate'],
    [
      new Response('secondary rate limit', {
        status: 403,
        headers: { 'x-ratelimit-remaining': '8', 'x-ratelimit-reset': '1704067200' },
      }),
      'rate',
    ],
  ] as const) {
    const api = fixture(page)
    await assert.rejects(exploreRepository(repo.full_name, api), fails(code))
    assert.equal(api.calls.length, 1)
  }
  const reset = '2025-03-02T15:00:00.000Z'
  for (const [status, headers] of [
    [403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Date.parse(reset) / 1000) }],
    [429, { 'retry-after': new Date(reset).toUTCString() }],
  ] as const) {
    const api = fixture(new Response(null, { status, headers }))
    await assert.rejects(exploreRepository(repo.full_name, api), fails('rate', reset))
  }
})

test('unavailable optional data leaves independent evidence intact', async () => {
  const conflict = await exploreRepository(
    repo.full_name,
    fixture(repo, Response.json({ message: 'A different conflict' }, { status: 409 })),
  )
  assert.equal(conflict.history, 'unavailable')
  assert.equal(conflict.commits, null)
  const api = fixture(
    { ...repo, stargazers_count: 1 },
    pagedHead(),
    revision(root, oldTree),
    new Response(null, { status: 404 }),
    tree(topTree, [file('README.md', doc, 'still here')]),
    blob(doc, 'still here'),
    new Response(null, { status: 503 }),
  )
  const result = await exploreRepository(repo.full_name, api)
  assert.equal(result.history, 'root')
  assert.equal(result.first?.files, null)
  assert.equal(result.latest?.readme?.text, 'still here')
  assert.equal(result.retained, null)
  assert.equal(result.stars, 1)
  assert.deepEqual(result.warnings, ['unavailable'])
})

test('decoded response limits stop oversized streams before JSON parsing while preserving other evidence', async () => {
  const chunk = new Uint8Array(64 * 1024).fill(32)
  function oversized(limitKiB: number, status = 200) {
    const state = { cancelled: false, chunks: 0 }
    const body = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          if (state.chunks++ > limitKiB / 64 + 2) controller.close()
          else controller.enqueue(chunk)
        },
        cancel() {
          state.cancelled = true
        },
      },
      { highWaterMark: 0 },
    )
    const response = new Response(body, { status, headers: { 'content-length': '12' } })
    return { response, state }
  }
  const info = oversized(1024)
  await assert.rejects(exploreRepository(repo.full_name, fixture(info.response)), fails('oversized'))
  assert.deepEqual(info.state, { cancelled: true, chunks: 17 })
  const error = oversized(64, 429)
  await assert.rejects(exploreRepository(repo.full_name, fixture(error.response)), fails('rate'))
  assert.deepEqual(error.state, { cancelled: true, chunks: 2 })
  const first = oversized(8192)
  const readme = oversized(2048)
  const report = await exploreRepository(
    repo.full_name,
    fixture(
      repo,
      pagedHead(),
      revision(root, oldTree),
      first.response,
      tree(topTree, [file('README', doc, 'ok')]),
      readme.response,
    ),
  )
  assert.deepEqual(first.state, { cancelled: true, chunks: 129 })
  assert.deepEqual(readme.state, { cancelled: true, chunks: 33 })
  assert.equal(report.first?.files, null)
  assert.equal(report.latest?.bytes, 2)
  assert.equal(report.latest?.readmeStatus, 'unavailable')
  assert.deepEqual(report.warnings, ['oversized'])
})

test('stream decoding joins split UTF-8 and cancellation interrupts a pending read', async () => {
  const bytes = new TextEncoder().encode(JSON.stringify({ ...repo, description: '🎨' }))
  const split = bytes.indexOf(240) + 1
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(bytes.slice(0, split))
      c.enqueue(bytes.slice(split))
      c.close()
    },
  })
  const result = await exploreRepository(repo.full_name, fixture(new Response(body), []))
  assert.equal(result.description, '🎨')
  const waiting = Promise.withResolvers<void>()
  let cancelled = false
  const stalled = new ReadableStream<Uint8Array>(
    {
      pull() {
        waiting.resolve()
      },
      cancel() {
        cancelled = true
      },
    },
    { highWaterMark: 0 },
  )
  const controller = new AbortController()
  const request = exploreRepository(repo.full_name, {
    ...fixture(new Response(stalled)),
    signal: controller.signal,
  })
  await waiting.promise
  controller.abort()
  await assert.rejects(request, fails('cancelled'))
  assert.equal(cancelled, true)
})

test('rate exhaustion stops further calls and preserves successful stages', async () => {
  for (const exhausted of [true, false]) {
    const api = fixture(
      { ...repo, stargazers_count: 22 },
      Response.json(revision(head, topTree, true), {
        headers: {
          ...last('commits?per_page=1&page=8'),
          'x-ratelimit-remaining': exhausted ? '0' : '1',
          'x-ratelimit-reset': '1704067200',
        },
      }),
      new Response(null, { status: 429 }),
    )
    const result = await exploreRepository(repo.full_name, api)
    assert.equal(result.latest?.sha, head)
    assert.equal(result.latest?.files, null)
    assert.equal(result.history, 'partial')
    assert.deepEqual(result.warnings, ['rate'])
    assert.equal(result.retryAt, exhausted ? '2024-01-01T00:00:00.000Z' : undefined)
    assert.equal(api.calls.length, exhausted ? 2 : 3)
  }
})

test('bad SHAs, invalid paths and mismatched blobs never become live URLs or previews', async () => {
  const invalidCommit = await exploreRepository(
    repo.full_name,
    fixture(repo, revision('../escape', topTree)),
  )
  assert.equal(invalidCommit.history, 'unavailable')
  assert.deepEqual(invalidCommit.warnings, ['malformed'])
  for (const badTree of [
    tree(oldTree),
    tree(topTree, [file('../path')]),
    tree(topTree, [file('README', 'bad')]),
  ]) {
    const api = fixture(repo, revision(head, topTree), badTree)
    const report = await exploreRepository(repo.full_name, api)
    assert.deepEqual(report.warnings, ['malformed'])
    assert.equal(report.first?.files, null)
    assert.equal(api.calls.length, 3)
  }
  const api = fixture(repo, revision(head, topTree), tree(topTree, [file('README')]), blob(oldDoc, ''))
  const report = await exploreRepository(repo.full_name, api)
  assert.equal(report.first?.readmeStatus, 'unavailable')
  assert.deepEqual(report.warnings, ['malformed'])
})

test('caller cancellation wins even during optional work, timeout is deterministic', async (t) => {
  const start = new AbortController()
  start.abort()
  const api = fixture(repo)
  await assert.rejects(
    exploreRepository(repo.full_name, { ...api, signal: start.signal }),
    fails('cancelled'),
  )
  assert.equal(api.calls.length, 0)
  const controller = new AbortController()
  await assert.rejects(
    exploreRepository(repo.full_name, {
      ...api,
      signal: controller.signal,
      onProgress(stage) {
        if (stage === 'commits') controller.abort()
      },
    }),
    fails('cancelled'),
  )
  assert.equal(api.calls.length, 1)
  const inFlight = new AbortController()
  const stale = exploreRepository(repo.full_name, {
    signal: inFlight.signal,
    fetch: async () => {
      inFlight.abort()
      return Response.json(repo)
    },
  })
  await assert.rejects(stale, fails('cancelled'))
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const pending = exploreRepository(repo.full_name, {
    timeoutMs: 50,
    fetch: (_, init) =>
      new Promise((_, reject) =>
        init!.signal!.addEventListener('abort', () => reject(new Error('aborted'))),
      ),
  })
  t.mock.timers.tick(50)
  await assert.rejects(pending, fails('timeout'))
  const partial = await exploreRepository(repo.full_name, {
    timeoutMs: 50,
    fetch: fixture(repo).fetch,
    onProgress(stage) {
      if (stage === 'commits') t.mock.timers.tick(50)
    },
  })
  assert.equal(partial.repo, repo.full_name)
  assert.deepEqual(partial.warnings, ['timeout'])
})

function tab() {
  return {
    data: null as string | null,
    getItem() {
      return this.data
    },
    setItem(_key: string, data: string) {
      this.data = data
    },
  }
}

test('the same tab reuses the original capture for ten minutes, including after reload', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-01-01T00:00:00Z') })
  const storage = tab()
  const lookup = createExploreSession(() => storage)
  const api = fixture(
    { ...repo, stargazers_count: 6, owner: { login: 'unused-login' } },
    pagedHead(),
    revision(root, oldTree),
    tree(oldTree),
    tree(topTree, [file('README', doc, 'hello')]),
    blob(doc, 'hello'),
    [week],
  )
  const visit = await lookup(repo.full_name, api)
  assert.equal(visit.source, 'github')
  assert.equal(exploreCacheMinutes, 10)
  assert.equal(visit.expiresAt, Date.now() + 600_000)
  assert.ok(storage.data)
  assert.doesNotMatch(storage.data, /unused-login|example.org|base64|A body/)
  t.mock.timers.tick(599_999)
  const reloaded = createExploreSession(() => storage)
  const next = fixture(repo, [])
  const cached = await reloaded('https://github.com/OWNER/project.git', next)
  assert.equal(cached.source, 'cache')
  assert.deepEqual(cached.report, visit.report)
  assert.equal(cached.expiresAt, visit.expiresAt)
  assert.deepEqual(next.calls, [])
  t.mock.timers.tick(1)
  const refreshed = await reloaded(repo.full_name, next)
  assert.equal(refreshed.source, 'github')
  assert.equal(refreshed.report.stars, 0)
  assert.equal(next.calls.length, 2)
  assert.equal(JSON.parse(storage.data).length, 1)
})

test('refresh bypasses the cache and four distinct lookups evict only the oldest entry', async () => {
  const storage = tab()
  const lookup = createExploreSession(() => storage)
  const fresh = await lookup(repo.full_name, fixture(repo, []))
  assert.equal(fresh.source, 'github')
  const api = fixture({ ...repo, description: 'new' }, [])
  const again = await lookup(repo.full_name, { ...api, refresh: true })
  assert.equal(again.report.description, 'new')
  assert.equal(api.calls.length, 2)
  for (const full_name of ['a/b', 'c/d', 'e/f']) {
    await lookup(full_name, fixture({ ...repo, full_name }, []))
  }
  assert.equal(JSON.parse(storage.data!).length, 3)
  assert.equal((await lookup('a/b', fixture())).source, 'cache')
  assert.equal((await lookup(repo.full_name, fixture(repo, []))).source, 'github')
})

test('blocked session storage retains only in-memory results, invalid or cancelled inputs do not even read storage', async () => {
  for (const readBlocked of [true, false]) {
    let reads = 0
    const lookup = createExploreSession(() => ({
      getItem() {
        reads++
        if (readBlocked) throw new Error('blocked')
        return null
      },
      setItem() {
        throw new Error('full')
      },
    }))
    const api = fixture(repo, revision(head, topTree), tree(topTree))
    await assert.rejects(lookup('invalid', api), fails('invalid'))
    await assert.rejects(
      lookup(repo.full_name, { ...api, signal: AbortSignal.abort() }),
      fails('cancelled'),
    )
    assert.equal(reads, 0)
    assert.deepEqual(api.calls, [])
    assert.equal((await lookup(repo.full_name, api)).source, 'github')
    assert.equal((await lookup(repo.full_name, api)).source, 'cache')
    assert.equal(api.calls.length, 3)
  }
})

test('incomplete, oversized, private and credential-like responses never populate the tab cache', async () => {
  const large = Array.from({ length: 2000 }, (_, i) => file('目录'.repeat(45) + i))
  for (const api of [
    fixture(repo, revision(head, topTree, true), tree(topTree)),
    fixture(repo, revision(head, topTree), tree(topTree, [], true)),
    fixture(repo, revision(head, topTree), tree(topTree, large)),
    fixture(repo, new Response(null, { status: 503 })),
    fixture({ ...repo, description: 'token=redacted' }, []),
    fixture(
      repo,
      revision(head, topTree),
      tree(topTree, [file('README', doc, 'github_pat_sample')]),
      blob(doc, 'github_pat_sample'),
    ),
    fixture({ ...repo, full_name: 'Moved/Repo' }, []),
  ]) {
    const storage = tab()
    const lookup = createExploreSession(() => storage)
    const report = await lookup(repo.full_name, api)
    assert.equal(report.expiresAt, null)
    assert.equal(storage.data, null)
    assert.equal((await lookup(repo.full_name, fixture(repo, []))).source, 'github')
  }
  const storage = tab()
  const lookup = createExploreSession(() => storage)
  await assert.rejects(lookup(repo.full_name, fixture({ ...repo, private: true })), fails('forbidden'))
  assert.equal(storage.data, null)
})

test('corrupt storage, altered repository paths or untrusted commit IDs cannot become a cached visit', async () => {
  const storage = tab()
  const lookup = createExploreSession(() => storage)
  const visit = await lookup(
    repo.full_name,
    fixture(
      repo,
      revision(head, topTree),
      tree(topTree, [file('README', doc, 'hello')]),
      blob(doc, 'hello'),
    ),
  )
  const savedAt = Date.now()
  const report = visit.report
  const latest = report.latest!
  const encode = (patch: object) => JSON.stringify([{ savedAt, report: { ...report, ...patch } }])
  for (const raw of [
    '{',
    'null',
    '[null]',
    '[]',
    JSON.stringify([{ savedAt: savedAt + 60000, report }]),
    encode({ requested: 'Other/Repo' }),
    encode({ repo: '../bad' }),
    encode({ stars: -3 }),
    encode({ createdAt: 'invalid' }),
    encode({ first: { ...latest, sha: '../escape' } }),
    encode({ latest: { ...latest, tree: ['../outside'] } }),
    encode({ latest: { ...latest, readme: { ...latest.readme, path: '../README' } } }),
    encode({ latest: { ...latest, bytes: -1 } }),
    encode({ warnings: ['malformed'] }),
  ]) {
    storage.data = raw
    const result = await lookup(repo.full_name, fixture(repo, []))
    assert.equal(result.source, 'github')
    assert.equal(result.report.history, 'empty')
  }
})

test('a rate-limited refresh preserves the last complete visit while loss of public access purges it', async () => {
  const lookup = createExploreSession(() => storage)
  const storage = tab()
  const previous = await lookup(repo.full_name, fixture(repo, []))
  await assert.rejects(
    lookup(repo.full_name, { ...fixture(new Response(null, { status: 429 })), refresh: true }),
    fails('rate'),
  )
  const cached = await lookup(repo.full_name, fixture())
  assert.equal(cached.source, 'cache')
  assert.deepEqual(cached.report, previous.report)
  await assert.rejects(
    lookup(repo.full_name, { ...fixture(new Response(null, { status: 404 })), refresh: true }),
    fails('missing'),
  )
  assert.deepEqual(JSON.parse(storage.data!), [])
})
