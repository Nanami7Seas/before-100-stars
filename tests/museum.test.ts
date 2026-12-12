import { test } from 'node:test'
import assert from 'node:assert/strict'
import { collection, sharedPathCounts } from '../src/lib/collection.ts'
import { card, emptySearch, findSnapshot, readSearch, selectItems } from '../src/lib/museum.ts'
import { initialState, moment, percent, readTime, timeQuery } from '../src/lib/time.ts'
import { queryUrl, viewFile } from '../src/lib/paths.ts'
import { directory, pairKey, pathsInScope } from '../src/lib/tree.ts'
import { badge } from '../src/lib/badge.ts'
import { comparisonPoster, projectPosters } from '../src/lib/poster.ts'
import { number } from '../src/lib/words.ts'

const exhibits = collection()
const items = exhibits.map((x, i) => card('en', x, i))
const react = exhibits.find((x) => x.slug === 'react')!
const link = (query: string) => new URL('https://museum.test/?' + query)
const search = (query: string) => selectItems(items, readSearch(link(query), items))

test('search knows historical aliases and combines tokens with year, language and category', () => {
  assert.deepEqual(
    search('q=FACEBOOK%2Freact+John&language=JavaScript&year=2013&category=web').map((x) => x.slug),
    ['react'],
  )
  assert.deepEqual(
    search('q=yyx990803%2Fseed').map((x) => x.slug),
    ['vue'],
  )
  assert.equal(search('q=facebook%2Freact&year=2014').length, 0)
  assert.equal(search('q=facebook%2Freact&category=infra').length, 0)
  assert.equal(search('q=zzz-no-match').length, 0)
  assert.deepEqual(
    readSearch(link('category=__proto__&language=bin&year=nonsense&sort=none'), items),
    emptySearch,
  )
  assert.equal(readSearch(link('q=' + 'a'.repeat(190)), items).q.length, 120)
  const peers = items.filter((x) => x.matchedTo)
  if (peers.length) assert.deepEqual(search('category=peers'), peers)
})
test('sorting preserves editorial order for ties and does not mutate the collection', () => {
  const copy = structuredClone(items)
  for (const [key, field, direction] of [
    ['stars', 'now', -1],
    ['fewest', 'then', 1],
    ['newest', 'at', -1],
    ['oldest', 'at', 1],
  ] as const) {
    const rows = search('sort=' + key)
    rows.slice(1).forEach((entry, i) => {
      const prior = rows[i]
      if (entry[field] === prior[field]) assert.ok(prior.no < entry.no)
      else assert.equal(entry[field] > prior[field], direction > 0)
    })
  }
  assert.deepEqual(
    search('sort=name').map((x) => x.name),
    items.map((x) => x.name).sort((a, b) => a.localeCompare(b, 'en')),
  )
  assert.deepEqual(items, copy)
})

test('a first commit carries no implied zero and a tag has no inferred counter', () => {
  for (const x of exhibits) {
    for (const id of ['first', 'release']) {
      const point = x.git.snapshots.find((s) => s.id === id)
      if (point) assert.equal(moment(x, point).stars, undefined)
    }
    const early = findSnapshot(x.git, 'early')
    assert.equal(moment(x, early).at, x.stars.at)
    assert.equal(moment(x, early).stars, x.stars.stars)
    assert.equal(moment(x, findSnapshot(x.git, 'now')).at, x.current.capturedAt)
  }
  assert.equal(moment(react, findSnapshot(react.git, 'later2')).stars, 9794)
  assert.equal(moment(react, findSnapshot(react.git, 'early')).at, '2013-05-29T21:05:58.000Z')
  assert.equal(percent(1, 10000), '<0.1%')
  assert.equal(percent(9999, 10000), '>99.9%')
  assert.equal(percent(10000, 10000), '100%')
})

test('independent readings of one SHA keep separate counters and identical Git evidence', () => {
  const vue = exhibits.find((x) => x.slug === 'vue')!
  const a = findSnapshot(vue.git, 'later2')
  const b = findSnapshot(vue.git, 'later3')
  assert.equal(a.sha, '52719ccab8fccffbdf497b96d3731dc86f04c1ce')
  assert.deepEqual(a, { ...b, id: a.id })
  assert.equal(moment(vue, a).stars, 97602)
  assert.equal(moment(vue, b).stars, 104285)
  assert.equal(sharedPathCounts(vue)[pairKey(a.id, b.id)], 526)
  const first = findSnapshot(react.git, 'later3')
  const last = findSnapshot(react.git, 'later4')
  assert.notEqual(first.sha, last.sha)
  assert.deepEqual([first.files, last.files], [850, 861])
  assert.equal(first.readme?.blob, 'edacd88e0f994905100fd6a8b6dd6e576711869b')
  assert.equal(first.readme?.blob, last.readme?.blob)
  assert.match(first.readme!.text!, /name="John"/)
})

test('times and split views survive a link round trip, invalid stages and tab names fall back', () => {
  const invalid = readTime(react, link('stage=tomorrow&tab=html&view=raw'))
  assert.deepEqual(invalid, initialState(react))
  for (const stage of react.git.snapshots) {
    const point = readTime(react, link('stage=' + stage.id + '&tab=code'))
    assert.equal(point.stage, stage.id)
    assert.deepEqual(readTime(react, queryUrl(timeQuery(point), link('left=nope').href)), point)
    const pair = readTime(react, link('view=compare&left=' + stage.id + '&right=' + stage.id))
    assert.notEqual(pair.left, pair.right)
    assert.deepEqual(readTime(react, queryUrl(timeQuery(pair), link('').href)), pair)
  }
})
test('path browsing scopes folders, encodes reserved characters and never invents partial file counts', () => {
  const paths = ['README.md', 'src/a b.c', 'src/lib/a#.c', 'src/utils.mjs', 'src-new/a#.c']
  assert.deepEqual(directory(paths)[0], { path: 'src/', label: 'src', directory: true, count: 3 })
  assert.deepEqual(directory(paths, 'src/', 'A#'), [
    { label: 'lib/a#.c', path: 'src/lib/a#.c', directory: false },
  ])
  assert.equal(directory(['src/'], '', '', false)[0].count, undefined)
  assert.equal(viewFile('x/y', 'abc', 'a #/%b?'), 'https://github.com/x/y/blob/abc/a%20%23/%25b%3F')
})

test('file overlap uses full paths, preserves case and treats a move as two distinct paths', () => {
  const left = ['LICENSE', 'src/lib.ts', 'nest/readme', 'a', 'a.b2', 'a.b/c']
  const right = ['license', 'lib.ts', 'nest/readme', 'a.b/c', 'a/b']
  assert.deepEqual(pathsInScope(left, right, 'both'), ['nest/readme', 'a.b/c'])
  assert.deepEqual(pathsInScope(left, right, 'left'), ['LICENSE', 'src/lib.ts', 'a', 'a.b2'])
  assert.deepEqual(pathsInScope(left, right, 'right'), ['license', 'lib.ts', 'a/b'])
  assert.equal(pairKey('early', 'now'), pairKey('now', 'early'))
  assert.deepEqual(pathsInScope(right, [], 'both'), [])
  assert.deepEqual(pathsInScope(right, right, 'left'), [])
  for (const id of ['both', 'left', 'right']) {
    const state = readTime(react, link('view=compare&paths=' + id))
    assert.equal(state.paths, id)
    assert.deepEqual(readTime(react, queryUrl(timeQuery(state), link('').href)), state)
  }
  assert.equal(readTime(react, link('view=compare&paths=constructor')).paths, undefined)
  assert.equal(readTime(react, link('paths=left')).paths, undefined)
})

test('the publication counts include complete large trees and the path poster keeps real zeroes', () => {
  const overlap = sharedPathCounts(react)
  assert.equal(overlap[pairKey('early', 'release')], 6)
  for (const project of exhibits) {
    const counts = sharedPathCounts(project)
    const snapshots = project.git.snapshots
    assert.equal(Object.keys(counts).length, (snapshots.length * (snapshots.length - 1)) / 2)
    for (const [i, a] of snapshots.entries())
      for (const b of snapshots.slice(i + 1)) {
        const shared = counts[pairKey(a.id, b.id)]
        assert.ok(shared >= 0 && shared <= Math.min(a.files, b.files))
      }
  }
  const { readings } = projectPosters('en', react)
  assert.equal(
    comparisonPoster('en', 'React', readings.early, readings.now, 0).feature,
    '0 shared paths',
  )
  assert.equal(comparisonPoster('en', 'React', readings.early, readings.now, 1).feature, '1 shared path')
  assert.equal(comparisonPoster('zh', 'React', readings.early, readings.now, 6).feature, '6 个相同路径')
})

test('share artifacts use actual dated balances, include the snapshot identity and escape SVG markup', () => {
  const svg = badge({ ...react, name: 'a & "<script>"' })
  assert.doesNotMatch(svg, /<script>|<image |href=/)
  assert.match(svg, /a &amp; &quot;&lt;script&gt;/)
  assert.ok(svg.includes('1 → ' + number(react.current.stars)))
  assert.ok(svg.includes(react.current.capturedAt.slice(0, 10)))
  const { main, stages } = projectPosters('en', react)
  assert.equal(main.feature, '1 → ' + number(react.current.stars))
  assert.equal(stages.early.feature, '1 star')
  assert.match(stages.early.foot, /27eb172/)
  assert.equal(stages.first.stars, false)
  assert.equal(stages.first.feature, findSnapshot(react.git, 'first').sha.slice(0, 7))
})
