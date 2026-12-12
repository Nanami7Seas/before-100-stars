import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { updateCurrent } from '../scripts/current.ts'

const entries = ['one', 'two'].map((slug, i) => ({ slug, repo: 'org/' + slug, repoId: i + 1 }))
const data = (i: number) => ({
  id: i + 1,
  full_name: entries[i].repo,
  private: false,
  fork: false,
  archived: false,
  stargazers_count: 0,
  description: null,
  created_at: '2020-05-01T00:00:00Z',
})
const date = 'Sat, 12 Dec 2026 03:19:35 GMT'
async function sandbox() {
  const root = await mkdtemp(join(tmpdir(), 'b100-quota-'))
  await mkdir(join(root, 'stars'))
  await writeFile(join(root, 'collection.json'), JSON.stringify(entries))
  for (const { slug, repoId } of entries) {
    await writeFile(
      join(root, 'stars', slug + '.json'),
      JSON.stringify({ repoId, at: '2020-05-02T00:00:00Z' }),
    )
  }
  return {
    root,
    load: async (slug: string) =>
      JSON.parse(await readFile(join(root, 'current', slug + '.json'), 'utf8')),
    close: () => rm(root, { recursive: true, force: true }),
  }
}

test('an exhausted response saves its data, blocks further requests, and --missing resumes the batch', async (t) => {
  const { root, load, close } = await sandbox()
  t.after(close)
  const calls: string[] = []
  const request: typeof fetch = async (input, init) => {
    const index = calls.length
    calls.push(String(input))
    assert.equal(init?.redirect, 'manual')
    assert.equal(new Headers(init?.headers).get('authorization'), null)
    return Response.json(data(index), { headers: { 'x-ratelimit-remaining': '0', date } })
  }
  await assert.rejects(updateCurrent({ root, request }), /request limit/)
  assert.deepEqual(calls, ['https://api.github.com/repos/org/one'])
  const saved = await load('one')
  assert.equal(saved.capturedAt, '2026-12-12T03:19:35.000Z')
  assert.equal(saved.stars, 0)
  await assert.rejects(load('two'), /ENOENT/)
  await updateCurrent({ root, request, missing: true })
  assert.equal(calls[1], 'https://api.github.com/repos/org/two')
  assert.deepEqual(await load('one'), saved)
  assert.equal((await load('two')).id, 2)
  await updateCurrent({ root, request, missing: true })
  assert.equal(calls.length, 2)
})

test('a transfer, reused name, fork, or older response cannot replace good evidence', async (t) => {
  const { root, load, close } = await sandbox()
  t.after(close)
  const sample = data(0)
  const update = (response: Response) =>
    updateCurrent({ root, slug: 'one', request: async () => response })
  await update(Response.json(sample, { headers: { date } }))
  const before = await load('one')
  for (const response of [
    Response.redirect('https://api.github.com/repos/another/one'),
    new Response(null, { status: 403 }),
    ...[
      { id: 2 },
      { full_name: 'org/two' },
      { private: true },
      { fork: true },
      { created_at: '2021-01-01T00:00:00Z' },
      { stargazers_count: 1.5 },
    ].map((diff) => Response.json({ ...sample, ...diff }, { headers: { date } })),
    Response.json(sample, { headers: { date: 'Wed, 12 Dec 2024 12:00:00 GMT' } }),
  ]) {
    await assert.rejects(update(response))
    assert.deepEqual(await load('one'), before)
  }
})

test('invalid collection slugs fail before the first request or write', async (t) => {
  const { root, load, close } = await sandbox()
  t.after(close)
  let calls = 0
  const request: typeof fetch = async () => {
    calls++
    return Response.json(data(0), { headers: { date } })
  }
  await assert.rejects(updateCurrent({ root, request, slug: '' }), /Unknown slug/)
  assert.equal(calls, 0)
  for (const slug of ['--all', 'x'.repeat(81)]) {
    await writeFile(join(root, 'collection.json'), JSON.stringify([entries[0], { ...entries[1], slug }]))
    await assert.rejects(updateCurrent({ root, request }), /Invalid entry/)
    assert.equal(calls, 0)
    await assert.rejects(load('one'), /ENOENT/)
  }
})

test('a sensitive description cannot replace a reviewed record or appear in an error', async (t) => {
  const { root, load, close } = await sandbox()
  t.after(close)
  const update = (description: string) =>
    updateCurrent({
      root,
      slug: 'one',
      request: async () => Response.json({ ...data(0), description }, { headers: { date } }),
    })
  const safe = 'Documentation: https://example.org/?page=1'
  await update(safe)
  const before = await load('one')
  assert.equal(before.description, safe)
  for (const unsafe of ['https://example.org/?token=fixture-only', 'discord.gg/fixture-only']) {
    await assert.rejects(update(unsafe), (error: Error) => {
      assert.match(error.message, /description/i)
      assert.doesNotMatch(error.message, /fixture-only/)
      return true
    })
    assert.deepEqual(await load('one'), before)
  }
})
