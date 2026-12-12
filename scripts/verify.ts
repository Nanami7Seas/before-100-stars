/** Offline consistency checks on the files that the static build actually publishes.
 * Use the collectors to replay the raw events, missing-hour checks and Git ancestry. */
import { createHash } from 'node:crypto'
import { lstatSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import type {
  Artifact,
  Copy,
  CurrentRecord,
  Entry,
  GitArchive,
  GitSnapshot,
  StarArchive,
  StarObservation,
  Story,
} from '../src/lib/schema.ts'
import { categories } from '../src/lib/words.ts'
import { validateRepo, validateSha, validateSlug } from './git/history.ts'
import { displayTree, maxBlobBytes, redact, sourceCandidate } from './git/metrics.ts'
import { releases } from './git/releases.ts'
import { reviewed } from './git/reviewed.ts'
import { selectFiles } from './git/selection.ts'
import { archiveName, assertSequence } from './stars/archive.ts'
import { coverageHours, eligibleWindow, eventsQuery, through } from './stars/growth.ts'
import { targets } from './stars/targets.ts'

type Reader = (file: string) => unknown
const day = 86_400_000
const object = (x: unknown) => !!x && typeof x === 'object' && !Array.isArray(x)
const count = (x: unknown, min = 0) => Number.isSafeInteger(x) && Number(x) >= min
const text = (x: unknown): x is string =>
  typeof x === 'string' && x.trim() !== '' && !x.includes('\0') && x.isWellFormed() && redact(x) === x
const nullableText = (x: unknown) => x === null || x === '' || text(x)
const digest = (x: unknown) => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x) && !/^0+$/.test(x)
const branch = (x: unknown) =>
  text(x) &&
  !/[\x00-\x20\x7f~^:?*\\\[]|\.\.|@\{|\.$/.test(x) &&
  x.split('/').every((part) => part && !part.startsWith('.') && !part.endsWith('.lock'))

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message)
}

/** Count uncompressed bytes in the final publish directory, including unlinked assets. */
export function verifySiteInventory(files: ReadonlyMap<string, number>) {
  const limit = 100_000_000
  const retired =
    /^(?:(?:zh\/)?(?:challenge|rounds)(?:\/|\.|$)|og\/(?:en|zh)-challenge\.png$|_astro\/challenge[.-])/i
  let total = 0
  for (const [path, bytes] of files) {
    check(!retired.test(path), 'Retired route or asset in build: ' + path)
    total += bytes
  }
  check(total <= limit, 'Static site exceeds ' + limit + ' bytes: ' + total)
  return total
}

function scope<T>(label: string, run: () => T) {
  try {
    return run()
  } catch (error) {
    throw new Error(label + ' · ' + (error instanceof Error ? error.message : 'validation failed'))
  }
}

function readData(file: string): unknown {
  const path = join('data', file)
  for (const folder of new Set(['data', dirname(path)])) {
    check(lstatSync(folder).isDirectory(), 'Expected a directory without symlinks: ' + folder)
  }
  check(lstatSync(path).isFile(), 'Expected a regular file: ' + path)
  const bytes = readFileSync(path)
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes))
  } catch {
    // Native JSON exceptions may print the surrounding unreviewed repository text in public CI logs.
    throw new Error('Invalid UTF-8 JSON in ' + path)
  }
}

function instant(value: string, field: string) {
  const date = new Date(value)
  check(
    typeof value === 'string' &&
      Number.isFinite(date.getTime()) &&
      date.toISOString() === value.replace(/(\d\d:\d\d:\d\d)Z$/, '$1.000Z'),
    'Expected a UTC timestamp for ' + field,
  )
  return date.getTime()
}

function sha(value: unknown) {
  check(!/^0+$/.test(validateSha(value)), 'Null Git object ID')
}

function metadata(entry: Entry, current: CurrentRecord) {
  check(
    object(current) && current.repo === entry.repo && count(current.id, 1),
    'Wrong current repository or ID',
  )
  check(
    current.fork === false && typeof current.archived === 'boolean',
    'Expected non-fork metadata and archive status',
  )
  check(
    nullableText(current.description) && count(current.stars),
    'Invalid current description or star count',
  )
  check(
    instant(current.createdAt, 'createdAt') <= instant(current.capturedAt, 'capturedAt'),
    'Capture predates creation',
  )
}

function observations(
  entry: Entry,
  current: CurrentRecord,
  stars: StarArchive,
  seen: Set<string>,
  hours: ReadonlySet<number>,
) {
  const target = targets[entry.slug]
  check(
    Object.hasOwn(targets, entry.slug) && target.repoId === current.id,
    'Missing or mismatched star target',
  )
  check(
    object(stars) && (stars.later === undefined || Array.isArray(stars.later)),
    'Invalid star observations',
  )
  const rows = [stars, ...(stars.later ?? [])]
  check(rows.length === target.observations.length, 'Missing or extra pinned observations')
  for (const [i, row] of rows.entries()) {
    const [hour, line] = target.observations[i]
    check(
      object(row) &&
        row.archive === 'https://data.gharchive.org/' + archiveName(hour) &&
        count(row.line, 1) &&
        row.line === line &&
        digest(row.sha256),
      'Wrong archive, line or SHA-256 at observation ' + (i + 1),
    )
    const at = instant(row.at, 'at')
    // Older filenames use a different timezone. Only the event itself dates the reading.
    check(
      at % 1000 === 0 && at >= Date.parse(current.createdAt) && at <= Date.parse(current.capturedAt),
      'Observation outside repository lifetime',
    )
    sha(row.sha)
    check(
      branch(row.branch) && nullableText(row.description),
      'Invalid observation branch or description',
    )
    const legacy = row.field === 'repository.stargazers'
    const base = row.field === 'payload.pull_request.base.repo.stargazers_count'
    check(
      (legacy && row.eventId === null) ||
        (base && typeof row.eventId === 'string' && /^[1-9]\d*$/.test(row.eventId)),
      'Counter field or event ID conflicts with archive format',
    )
    check(
      (row.event === 'PushEvent' && legacy && row.pr === null) ||
        (row.event === 'PullRequestEvent' && count(row.pr, 1)),
      'Event type, counter field and PR number disagree',
    )
    const identifiers = [row.archive + '#' + row.line, row.sha256]
    if (row.eventId) identifiers.push('event-' + row.eventId)
    for (const id of identifiers) {
      check(!seen.has(id), 'Duplicate archive coordinate, hash or event ID')
      seen.add(id)
    }
  }
  assertSequence(target, rows)
  const growth = stars.growth
  check(
    object(growth) &&
      isDeepStrictEqual(growth.aliases, target.aliases) &&
      new Set(growth.aliases).size === growth.aliases.length,
    'Missing or duplicate archive aliases',
  )
  check(
    growth.query === eventsQuery(target, current.createdAt),
    'Growth query differs from reviewed aliases or dates',
  )
  verifyGrowth(stars, current.createdAt, hours)
}

function verifyGrowth(stars: StarArchive, createdAt: string, hours: ReadonlySet<number>) {
  const { first, through: cutoff, eligible, next30, monthly, milestones } = stars.growth
  const start = Date.parse(stars.at)
  check(cutoff === through && start + 30 * day <= Date.parse(through), 'Incomplete growth window')
  check(
    eligible === eligibleWindow(stars.at, hours),
    '30-day coverage disagrees with data/coverage.json',
  )
  check(
    Array.isArray(next30) && next30.length === 30 && next30.every((n) => count(n)),
    'Expected 30 daily counts',
  )
  check(Array.isArray(monthly) && monthly.length && first !== null, 'Missing monthly activity')
  const initial = instant(first, 'growth.first')
  check(
    initial >= Date.parse(createdAt) && initial < Date.parse(through),
    'First event outside repository history',
  )

  // F(t) counts additions strictly before t. Each month boundary pins F exactly.
  // An ordinal k at second t implies F(t) < k <= F(t + 1 second), allowing ties.
  const bounds: { at: number; min: number; max: number }[] = []
  const month = new Date(first.slice(0, 7) + '-01T00:00:00Z')
  let total = 0
  for (const row of monthly) {
    check(
      Array.isArray(row) &&
        row.length === 2 &&
        row[0] === month.toISOString().slice(0, 7) &&
        count(row[1], total ? 0 : 1),
      'Month gap, invalid total or empty first month',
    )
    bounds.push({ at: month.getTime(), min: total, max: total })
    total += row[1]
    month.setUTCMonth(month.getUTCMonth() + 1)
  }
  check(
    count(total, 1) && month.toISOString() === through,
    'Monthly series must end at the exclusive cutoff',
  )
  bounds.push({ at: month.getTime(), min: total, max: total })
  const expected = [100, 1000, 10000, 100000].filter((n) => n <= total)
  check(
    Array.isArray(milestones) && milestones.length === expected.length,
    'Missing or extra milestones',
  )
  for (const [i, row] of ([[1, first], ...milestones] as [number, string][]).entries()) {
    check(
      Array.isArray(row) && row.length === 2 && row[0] === (i ? expected[i - 1] : 1),
      'Wrong milestone ordinal',
    )
    const at = instant(row[1], 'milestone')
    check(
      at % 1000 === 0 && at >= initial && at < Date.parse(through),
      'Milestone outside activity interval',
    )
    bounds.push({ at, min: 0, max: row[0] - 1 }, { at: at + 1000, min: row[0], max: total })
  }
  let minimum = 0
  for (const bound of bounds.sort((a, b) => a.at - b.at || b.min - a.min)) {
    minimum = Math.max(minimum, bound.min)
    check(minimum <= bound.max, 'Milestone contradicts monthly counts or chronological order')
  }
  // A rolling day can cross a UTC month boundary. Solve for the possible range
  // of F(start) rather than assigning its events to either month arbitrarily.
  let low = 0,
    high = total,
    prefix = 0
  for (let i = 0; i <= 30; i++) {
    const edge = start + i * day
    for (const { at, min, max } of bounds) {
      if (at <= edge) low = Math.max(low, min - prefix)
      if (at >= edge) high = Math.min(high, max - prefix)
    }
    check(low <= high, 'Daily window contradicts calendar or milestone evidence')
    prefix += next30[i] ?? 0
  }
}

function checkTree(snapshot: GitSnapshot, read: Reader) {
  check(
    snapshot.treePartial === undefined || typeof snapshot.treePartial === 'boolean',
    'Invalid treePartial flag',
  )
  const paths = snapshot.treePartial ? read('trees/' + snapshot.sha + '.json') : snapshot.tree
  check(
    Array.isArray(paths) && count(snapshot.files) && paths.length === snapshot.files,
    'Tree file count mismatch',
  )
  const files = new Set(paths)
  check(files.size === paths.length, 'Duplicate Git path')
  for (const path of paths) {
    check(
      typeof path === 'string' &&
        path.isWellFormed() &&
        !/[\\\x00-\x1f]/.test(path) &&
        !path.split('/').some((part) => !part || part === '.' || part === '..'),
      'Unsafe Git path',
    )
    for (let slash = path.indexOf('/'); slash >= 0; slash = path.indexOf('/', slash + 1))
      check(!files.has(path.slice(0, slash)), 'A file also appears as a directory')
  }
  const display = displayTree(paths)
  check(
    (snapshot.treePartial ?? false) === !!display.treePartial &&
      isDeepStrictEqual(snapshot.tree, display.tree),
    'Root listing differs from full tree',
  )
  return paths as string[]
}

function artifact(
  item: Artifact | undefined,
  selected: string | undefined,
  licensed: boolean,
  limit: number,
) {
  check(item === undefined || object(item), 'Invalid artifact')
  check(
    item ? text(item.path) && item.path === selected : !selected,
    'Missing artifact or path differs from selected file',
  )
  if (!item) return
  sha(item.blob)
  check(
    count(item.bytes) &&
      [item.truncated, item.redacted].every((x) => x === undefined || typeof x === 'boolean'),
    'Invalid artifact length or flags',
  )
  if (item.text === undefined) {
    check(!item.truncated && !item.redacted, 'Missing preview text for clipping or redaction')
    return
  }
  check(licensed, 'Text requires a reviewed license and notice')
  check(
    typeof item.text === 'string' &&
      item.text.isWellFormed() &&
      !item.text.includes('\0') &&
      redact(item.text) === item.text,
    'Invalid text or unredacted private content',
  )
  const bytes = Buffer.byteLength(item.text)
  check(bytes <= limit && item.bytes <= maxBlobBytes, 'Preview exceeds collection limits')
  if (item.redacted) {
    check(item.truncated || item.text.includes('[redacted]'), 'Redacted file lacks a redaction marker')
    return
  }
  if (item.truncated) {
    check(bytes < item.bytes, 'Truncated preview cannot be the full file')
    return
  }
  const hash = createHash('sha1')
    .update('blob ' + bytes + '\0')
    .update(item.text)
    .digest('hex')
  check(bytes === item.bytes && hash === item.blob, 'Full preview does not match its Git blob')
}

function snapshotFiles(entry: Entry, git: GitArchive, row: GitSnapshot, read: Reader) {
  const paths = checkTree(row, read)
  check(
    count(row.commits, 1) &&
      count(row.contributors) &&
      row.contributors <= row.commits &&
      (row.id !== 'first' || row.commits === 1),
    'Invalid contributor or commit count',
  )
  check(
    count(row.sourceFiles) &&
      row.sourceFiles <= paths.filter((path) => sourceCandidate(entry.slug, path)).length,
    'Source file count exceeds eligible paths',
  )
  check(object(row.languages) && count(row.lines), 'Invalid language metrics')
  const langs = Object.entries(row.languages)
  check(
    langs.every(([name, n]) => text(name) && count(n)) &&
      langs.length <= row.sourceFiles &&
      Boolean(langs.length) === Boolean(row.sourceFiles) &&
      langs.reduce((sum, [, n]) => sum + n, 0) === row.lines,
    'Language totals disagree with source files or lines',
  )
  // Only path selection can be replayed from a path listing. Other blob IDs
  // and nested license identities require the original Git objects.
  const selected = selectFiles(
    entry.slug,
    paths.map((path) => ({ path, blob: '' })),
  )
  if (row.license !== undefined) {
    const license = row.license
    check(
      object(license) &&
        license.path === selected.license?.path &&
        text(license.path) &&
        reviewed[entry.repo]?.length &&
        digest(license.notice) &&
        Object.hasOwn(git.notices, license.notice) &&
        git.notices[license.notice].startsWith(license.path + '\n\n') &&
        git.notices[license.notice].slice(license.path.length + 2).trim(),
      'Missing reviewed license or mismatched notice',
    )
  }
  scope('README', () => artifact(row.readme, selected.readme?.path, !!row.license, 24 * 1024))
  scope('source', () => artifact(row.code, selected.code?.path, !!row.license, 3 * 1024))
  if (row.manifest !== undefined) {
    const manifest = row.manifest
    check(
      object(manifest) && text(manifest.path) && manifest.path === selected.manifest?.path,
      'Manifest path does not match the selected file',
    )
    check(
      [manifest.name, manifest.version, manifest.description].every(
        (value) =>
          value === undefined ||
          (typeof value === 'string' && value.length <= 500 && nullableText(value)),
      ) &&
        (manifest.dependencies === undefined || count(manifest.dependencies)),
      'Invalid manifest metadata',
    )
  }
}

function verifyGit(
  entry: Entry,
  git: GitArchive,
  stars: StarArchive,
  current: CurrentRecord,
  read: Reader,
) {
  check(
    object(git) &&
      git.repo === entry.repo &&
      branch(git.defaultBranch) &&
      (git.separateHistory === undefined || typeof git.separateHistory === 'boolean'),
    'Invalid Git repository or branch',
  )
  const captured = instant(git.capturedAt, 'Git capture')
  check(object(git.notices), 'Missing notice dictionary')
  for (const [id, bundle] of Object.entries(git.notices)) {
    check(
      text(bundle) && createHash('sha256').update(bundle).digest('hex') === id,
      'Invalid notice SHA-256 or content',
    )
  }
  const release = Object.hasOwn(releases, entry.slug) ? releases[entry.slug] : undefined
  const readings = [stars, ...(stars.later ?? [])]
  const evidence = new Map(readings.map((r, i) => [i ? 'later' + i : 'early', r]))
  const expected = new Set(['first', ...evidence.keys(), ...(release ? ['release'] : []), 'now'])
  const rows = git.snapshots
  check(
    Array.isArray(rows) &&
      rows.length === expected.size &&
      rows[0]?.id === 'first' &&
      rows[1]?.id === 'early' &&
      rows.at(-1)?.id === 'now',
    'Missing or misplaced snapshot stages',
  )
  let previousCommit = -Infinity
  let previousDisplay = -Infinity
  const objects = new Map<string, unknown>()
  for (const row of rows) {
    check(object(row) && expected.delete(row.id), 'Unexpected or repeated snapshot ID')
    scope(row.id, () => {
      sha(row.sha)
      const at = instant(row.committedAt, 'committedAt')
      check(
        at % 1000 === 0 && at >= previousCommit && at <= captured,
        'Snapshots out of order or after Git capture',
      )
      previousCommit = at
      check(row.subject === '' || text(row.subject), 'Invalid commit subject')
      const reading = evidence.get(row.id)
      if (reading)
        check(
          row.sha === reading.sha && at <= Date.parse(reading.at) && Date.parse(reading.at) <= captured,
          'Commit SHA or time conflicts with the archived observation',
        )
      // The time machine displays the observation date for readings and the
      // independently captured REST date for the current star counter.
      const shown =
        row.id === 'now' ? Date.parse(current.capturedAt) : reading ? Date.parse(reading.at) : at
      check(shown >= previousDisplay, 'Displayed dates are out of chronological order')
      previousDisplay = shown
      if (row.id === 'release')
        check(
          row.sha === release?.sha && text(row.tag) && row.tag === release?.tag,
          'Release differs from pinned tag or commit',
        )
      else check(row.tag === undefined, 'Tag on a non-release snapshot')
      snapshotFiles(entry, git, row, read)
      const { id, tag, ...content } = row
      check(
        !objects.has(row.sha) || isDeepStrictEqual(objects.get(row.sha), content),
        'One commit has inconsistent snapshots',
      )
      objects.set(row.sha, content)
    })
  }
  check(
    Object.keys(git.notices).every((key) => rows.some((s) => s.license?.notice === key)),
    'Unused license notice',
  )
}

function copy(value: Copy, field: string) {
  check(
    object(value) &&
      text(value.en) &&
      text(value.zh) &&
      value.en !== value.zh &&
      /[a-z]/i.test(value.en) &&
      /\p{Script=Han}/u.test(value.zh) &&
      !/^(todo|tbd|lorem ipsum|placeholder)\b/i.test(value.en.trim()) &&
      !/^待(补充|翻译)/.test(value.zh.trim()),
    'Missing or placeholder bilingual copy in ' + field,
  )
}

function sourceUrl(value: string) {
  check(
    text(value) && /^https:\/\/[^\s\\]+$/.test(value) && URL.canParse(value),
    'Expected a public HTTPS source',
  )
  const url = new URL(value)
  check(
    !url.username &&
      !url.password &&
      url.hostname.includes('.') &&
      !/(?:^|\.)(?:example\.(?:org|net|com)|invalid|test|local|localhost)$/.test(url.hostname) &&
      !/^\d+(\.\d+){3}$/.test(url.hostname),
    'Invalid source host or embedded credentials',
  )
  if (url.hostname === 'github.com') {
    const [, owner, repo, kind, ref, ...path] = url.pathname.split('/')
    check(!!owner && !!repo, 'Missing repository in GitHub citation')
    if (['blob', 'tree', 'commit'].includes(kind)) {
      sha(ref)
      check(kind !== 'blob' || !!path.join('/'), 'Missing GitHub file path')
    }
    if (kind === 'pull' || kind === 'issues')
      check(/^[1-9]\d*$/.test(ref), 'Invalid issue or PR citation')
  }
}

function verifyStory(entry: Entry, article: Story, captured: string) {
  check(
    object(article) && article.slug === entry.slug && object(article.sources),
    'Wrong story slug or missing sources',
  )
  check(!Object.hasOwn(article, 'blind'), 'Retired field in published story')
  for (const field of ['hook', 'headline', 'note'] as const) copy(article[field], field)
  const used = new Set<string>()
  function citation(key: string) {
    check(
      text(key) && (key === 'early' || key === 'latest' || Object.hasOwn(article.sources, key)),
      'Unresolved story citation',
    )
    used.add(key)
  }
  for (const phase of ['then', 'now'] as const) {
    check(Array.isArray(article[phase]) && article[phase].length, 'Missing feature list for ' + phase)
    for (const feature of article[phase]) copy(feature, phase)
    citation(phase === 'then' ? article.thenSource : article.nowSource)
  }
  check(
    Array.isArray(article.story) &&
      article.story.length &&
      Array.isArray(article.events) &&
      article.events.length,
    'Missing story paragraphs or historical events',
  )
  for (const part of [...article.story, ...article.events]) {
    check(object(part), 'Invalid story paragraph or event')
    copy(part.text, 'story or event')
    citation(part.source)
  }
  let previous = ''
  for (const { date } of article.events) {
    check(
      typeof date === 'string' &&
        /^\d{4}-\d\d-\d\d$/.test(date) &&
        date >= previous &&
        date <= captured.slice(0, 10),
      'Invalid or unordered historical event date',
    )
    instant(date + 'T00:00:00Z', 'event date')
    previous = date
  }
  for (const [key, source] of Object.entries(article.sources)) {
    check(
      /^[\w.-]+$/.test(key) &&
        !['early', 'latest'].includes(key) &&
        !Object.hasOwn(Object.prototype, key) &&
        used.has(key) &&
        object(source) &&
        text(source.title),
      'Reserved, unused or untitled story citation',
    )
    scope(key, () => sourceUrl(source.url))
  }
}

export function verify(read: Reader = readData) {
  const entries = read('collection.json') as Entry[]
  check(Array.isArray(entries) && entries.length, 'Empty or invalid collection')
  const slugs = new Set<string>(),
    names = new Set<string>(),
    ids = new Set<number>()
  // Validate every slug before constructing any filename from the collection.
  for (const entry of entries) {
    check(
      object(entry) && text(entry.slug) && text(entry.repo) && text(entry.name),
      'Invalid collection entry',
    )
    validateSlug(entry.slug)
    validateRepo(entry.repo)
    check(!['museum', 'explore', 'challenge', 'constructor'].includes(entry.slug), 'Reserved slug')
    check(!Object.hasOwn(entry, 'roundVersion'), 'Retired field in collection entry')
    check(!slugs.has(entry.slug) && !names.has(entry.repo.toLowerCase()), 'Duplicate slug or repository')
    check(
      typeof entry.category === 'string' && Object.hasOwn(categories, entry.category),
      'Unknown category',
    )
    slugs.add(entry.slug)
    names.add(entry.repo.toLowerCase())
  }
  const stats = { projects: entries.length, observations: 0, snapshots: 0, trees: 0 }
  const hours = scope('coverage.json', () => coverageHours(read('coverage.json')))
  const observationsBySlug = new Map<string, StarObservation>()
  const proofs = new Set<string>()
  for (const entry of entries)
    scope(entry.slug, () => {
      const load = <T>(dir: string, validate: (value: T) => void) =>
        scope(dir, () => {
          const value = read(dir + '/' + entry.slug + '.json') as T
          validate(value)
          return value
        })
      const current = load<CurrentRecord>('current', (value) => metadata(entry, value))
      check(!ids.has(current.id), 'Duplicate numeric repository ID')
      ids.add(current.id)
      const stars = load<StarArchive>('stars', (value) =>
        observations(entry, current, value, proofs, hours),
      )
      observationsBySlug.set(entry.slug, stars)
      const git = load<GitArchive>('git', (value) => verifyGit(entry, value, stars, current, read))
      const latest = new Date(
        Math.max(Date.parse(current.capturedAt), Date.parse(git.capturedAt)),
      ).toISOString()
      load<Story>('stories', (value) => verifyStory(entry, value, latest))
      stats.observations += 1 + (stars.later?.length ?? 0)
      stats.snapshots += git.snapshots.length
      stats.trees += git.snapshots.filter((row) => row.treePartial).length
    })
  for (const { slug, matchedTo } of entries) {
    if (matchedTo === undefined) continue
    const anchor = entries.find((x) => x.slug === matchedTo)
    check(anchor && !anchor.matchedTo && slug !== matchedTo, 'Invalid matchedTo anchor for ' + slug)
    const source = observationsBySlug.get(matchedTo)!
    const match = observationsBySlug.get(slug)!
    check(
      match.archive === source.archive &&
        Math.abs(Date.parse(match.at) - Date.parse(source.at)) <= 3600000,
      'Historical match outside anchor hour for ' + slug,
    )
  }
  return stats
}

if (import.meta.main) {
  try {
    const { projects, observations, snapshots, trees } = verify()
    console.log(
      'Verified offline ·',
      projects,
      'projects ·',
      observations,
      'observations ·',
      snapshots,
      'snapshots ·',
      trees,
      'external trees',
    )
  } catch (error) {
    console.error('Release verification failed ·', error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
