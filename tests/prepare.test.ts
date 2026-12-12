import assert from 'node:assert/strict'
import { test } from 'node:test'
import { preparation } from '../scripts/prepare.ts'
import { targets } from '../scripts/stars/targets.ts'
import { entries } from '../src/lib/collection.ts'

test('a contributor can resume after any completed stage without rewriting reviewed evidence', () => {
  const collect = preparation('react', () => false)
  assert.equal(collect[0].at(-1), '--write')
  assert.ok(!collect[2].includes('--check'))
  const resume = preparation('react', (f) => f.startsWith('data/stars/'))
  assert.ok(!resume[0].includes('--write'))
  assert.ok(resume[1].includes('--missing'))
  assert.ok(!resume[2].includes('--check'))
  const replay = preparation('react', () => true)
  assert.ok(replay[2].includes('--check'))
  for (const unsafe of ['..', '../react', '--all', 'other/slug', 'unknown-repo']) {
    assert.throws(() => preparation(unsafe), /slug/)
  }
})

test('registering an invalid slug cannot turn single-project preparation into a batch command', () => {
  for (const slug of ['--all', 'x'.repeat(81)]) {
    entries.push({ ...entries[0], slug })
    targets[slug] = targets.react
    try {
      assert.throws(() => preparation(slug, () => false), /slug/)
    } finally {
      entries.pop()
      delete targets[slug]
    }
  }
})
