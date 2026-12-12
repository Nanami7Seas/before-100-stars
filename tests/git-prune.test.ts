import { strict as assert } from 'node:assert'
import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test, type TestContext } from 'node:test'

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'before-100-prune-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const git = join(root, 'data', 'git')
  const trees = join(root, 'data', 'trees')
  mkdirSync(git, { recursive: true })
  const script = resolve('scripts/git/prune.ts')
  const run = (...args: string[]) =>
    spawnSync(process.execPath, [script, ...args], {
      cwd: root,
      encoding: 'utf8',
    })
  const save = (name: string, ...shas: unknown[]) =>
    writeFileSync(join(git, name), JSON.stringify({ snapshots: shas.map((sha) => ({ sha })) }))
  return { root, git, trees, run, save }
}

const retained = 'a'.repeat(40)
const shared = 'b'.repeat(40)
const localOnly = 'c'.repeat(40)
const stale = 'd'.repeat(40) + '.json'
const listing = '["src/main.ts","README.md"]\n'

test('pruning previews by default and only unlinks unreferenced lowercase SHA files on --write', (t) => {
  const { trees, run, save } = fixture(t)
  save('project.json', retained, shared)
  save('not-in-the-catalog.json', shared, localOnly)
  assert.equal(run('--write').status, 0)
  assert.equal(existsSync(trees), false)
  mkdirSync(trees)
  const keep = [
    retained + '.json',
    shared + '.json',
    localOnly + '.json',
    'E'.repeat(40) + '.json',
    'f'.repeat(39) + '.json',
    '0'.repeat(41) + '.json',
    'g'.repeat(40) + '.json',
    stale + '.bak',
    'README.md',
  ]
  for (const name of [...keep, stale]) writeFileSync(join(trees, name), listing)
  const preview = run()
  assert.equal(preview.status, 0, preview.stderr)
  assert.ok(preview.stdout.includes(stale))
  assert.ok(!preview.stdout.includes(localOnly))
  assert.equal(readFileSync(join(trees, stale), 'utf8'), listing)
  assert.notEqual(run('--force').status, 0)
  assert.ok(existsSync(join(trees, stale)))
  const write = run('--write')
  assert.equal(write.status, 0, write.stderr)
  assert.deepEqual(readdirSync(trees).sort(), keep.sort())
  assert.match(run('--write').stdout, /0 unreferenced/)
})

test('pruning fails before any removal on incomplete evidence, unexpected content or non-files', (t) => {
  const { git, trees, run, save } = fixture(t)
  mkdirSync(trees)
  const target = join(trees, stale)
  writeFileSync(target, listing)
  function abort() {
    assert.equal(run('--write').status, 1)
    assert.equal(readFileSync(target, 'utf8'), listing)
  }
  abort()
  save('ok.json', retained)
  save('bad.json', [stale.slice(0, 40)])
  abort()
  writeFileSync(join(git, 'bad.json'), '{')
  abort()
  save('bad.json', shared)
  const later = join(trees, 'f'.repeat(40) + '.json')
  writeFileSync(later, '{"userNote":"preserve this"}')
  abort()
  writeFileSync(later, listing)
  writeFileSync(join(git, 'update.tmp'), '')
  abort()
  rmSync(join(git, 'update.tmp'))
  mkdirSync(join(trees, 'e'.repeat(40) + '.json'))
  abort()
})

test('pruning refuses a linked tree directory, including Windows junctions', (t) => {
  const { root, trees, save, run } = fixture(t)
  save('project.json', retained)
  const destination = join(root, 'elsewhere')
  mkdirSync(destination)
  writeFileSync(join(destination, stale), listing)
  try {
    symlinkSync(destination, trees, process.platform === 'win32' ? 'junction' : 'dir')
  } catch (error) {
    if (process.platform === 'win32' && (error as NodeJS.ErrnoException).code === 'EPERM') {
      return t.skip('This Windows sandbox forbids creating the junction fixture')
    }
    throw error
  }
  const attempted = run('--write')
  assert.equal(attempted.status, 1)
  assert.match(attempted.stderr, /links or junctions/)
  assert.equal(readFileSync(join(destination, stale), 'utf8'), listing)
})
