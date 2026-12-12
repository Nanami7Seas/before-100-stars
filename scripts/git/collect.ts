import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { parseArgs } from 'node:util'
import type { Entry, GitArchive, StarArchive } from '../../src/lib/schema.ts'
import { reconstruct } from './archive.ts'
import { validateSlug } from './history.ts'

const { values } = parseArgs({
  options: {
    slug: { type: 'string' },
    repo: { type: 'string' },
    early: { type: 'string' },
    now: { type: 'string' },
    all: { type: 'boolean' },
    check: { type: 'boolean' },
    offline: { type: 'boolean' },
    'verify-tags': { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  },
})

const usage = [
  'node scripts/git/collect.ts --slug react [--repo react/react] [--early SHA] [--now SHA]',
  'node scripts/git/collect.ts --all [--check] [--offline] [--verify-tags]',
  '',
  'Use full SHA-1s. The default early commit comes from data/stars/{slug}.json.',
  '--check replays the saved head without writing. --offline disables all fetches.',
  '--verify-tags resolves public tags and compares them with scripts/git/releases.ts.',
].join('\n')

function json<T>(path: string): T | undefined {
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : undefined
}

function writeOrCheck(file: string, content: string) {
  if (existsSync(file) && readFileSync(file, 'utf8') === content) return false
  if (values.check) throw new Error('Reconstruction differs from ' + file)
  mkdirSync(dirname(file), { recursive: true })
  const temporary = file + '.' + randomUUID() + '.tmp'
  try {
    writeFileSync(temporary, content, { flag: 'wx' })
    renameSync(temporary, file)
  } finally {
    rmSync(temporary, { force: true })
  }
  return true
}

function collect(slug: string, entry?: Entry) {
  validateSlug(slug)
  const file = join('data', 'git', slug + '.json')
  const previous = json<GitArchive>(file)
  const stars = json<StarArchive>(join('data', 'stars', slug + '.json'))
  const repo = values.repo ?? entry?.repo
  const early = values.early ?? stars?.sha
  if (!repo || !early)
    throw new Error(
      'Missing repository or early evidence. Pass --repo and --early to preview a candidate.',
    )
  if (entry && entry.repo !== repo) throw new Error('Owner/repository differs from data/collection.json')
  if (stars && early !== stars.sha) throw new Error('The early SHA must match the archived observation')
  const previousHead = previous?.snapshots.find((s) => s.id === 'now')?.sha
  if ((values.check || previous) && !previousHead) throw new Error('No saved Git head to check')
  if (stars && !Number.isFinite(Date.parse(stars.at))) throw new Error('Invalid observation timestamp')
  if (stars?.later?.some((s) => s.repoId !== stars.repoId || Date.parse(s.at) <= Date.parse(stars.at))) {
    throw new Error('Inconsistent later observation')
  }
  const { archive: result, trees } = reconstruct({
    repo,
    slug,
    early,
    later: stars?.later,
    now: values.now ?? (values.check ? previousHead : undefined),
    previousHead,
    offline: values.offline,
    verifyTags: values['verify-tags'],
  })
  if (previous) {
    const same = { ...result, capturedAt: previous.capturedAt }
    if (JSON.stringify(previous) === JSON.stringify(same)) result.capturedAt = previous.capturedAt
  }
  // Write immutable content before referencing it from the main archive. If
  // interrupted, a previous archive still references complete tree objects.
  let changed = false
  for (const [sha, paths] of trees) {
    const path = join('data', 'trees', sha + '.json')
    if (writeOrCheck(path, JSON.stringify(paths) + '\n')) changed = true
  }
  if (writeOrCheck(file, JSON.stringify(result, null, 2) + '\n')) changed = true
  console.log(slug, changed ? 'saved' : 'verified', result.snapshots.length, 'snapshots')
}

function main() {
  if (values.help) return console.log(usage)
  if (values.all ? values.slug || values.repo || values.early || values.now : !values.slug) {
    throw new Error(usage)
  }
  if (values.offline && values['verify-tags']) throw new Error('Tag verification needs network access')
  const entries = json<Entry[]>(join('data', 'collection.json')) ?? []
  if (values.slug)
    return collect(
      values.slug,
      entries.find((item) => item.slug === values.slug),
    )
  if (!entries.length) throw new Error('No projects in data/collection.json')
  for (const entry of entries) {
    try {
      collect(entry.slug, entry)
    } catch (error) {
      console.error(entry.slug, (error as Error).message)
      process.exitCode = 1
    }
  }
}

try {
  main()
} catch (error) {
  console.error((error as Error).message)
  process.exitCode = 1
}
