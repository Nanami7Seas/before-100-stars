import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { demoLinks, demoRoot } from '../scripts/demo.ts'

test('demo links preserve the configured base and only touch the two marked blocks', () => {
  const url = 'https://example.test/museum'
  for (const zh of [true, false]) {
    const readme = readFileSync(zh ? 'README.zh-CN.md' : 'README.md', 'utf8')
    const linked = demoLinks(readme, url, zh)
    assert.equal(linked.split('<!-- demo:start -->')[0], readme.split('<!-- demo:start -->')[0])
    assert.equal(linked.split('<!-- demo:end -->')[1], readme.split('<!-- demo:end -->')[1])
    const root = url + (zh ? '/zh/' : '/')
    const row = linked.split('<!-- demo:start -->')[1].split('<!-- demo:end -->')[0]
    assert.deepEqual(
      [...row.matchAll(/\]\(([^)]+)\)/g)].map(([, href]) => href),
      [root, root + 'project/react/', root + 'explore/', zh ? '#本地运行' : '#run-it'],
    )
    assert.ok(linked.indexOf('<!-- demo:start -->') < linked.indexOf('time-machine.gif'))
    const atOrigin = demoLinks(linked, 'https://example.test/', zh)
    assert.ok(atOrigin.includes('https://example.test/' + (zh ? 'zh/' : '') + 'explore/'))
    assert.equal(demoLinks(linked, url + '/', zh), linked)
  }
  assert.throws(() => demoLinks('no markers', url, true))
  for (const bad of [
    'javascript:alert(1)',
    'http://test.invalid',
    'https://test.invalid/?a',
    'https://test.invalid/?',
    'https://test.invalid/#',
    'https://test.invalid)/',
    'https://u:p@test.invalid',
    'https://test.invalid/)',
  ]) {
    assert.throws(() => demoRoot(bad))
  }
})
