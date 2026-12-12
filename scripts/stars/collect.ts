import { readFile, writeFile } from 'node:fs/promises'
import { isDeepStrictEqual } from 'node:util'
import { isSlug, type StarArchive, type StarObservation } from '../../src/lib/schema.ts'
import { assertSequence, identity, observation, readArchive } from './archive.ts'
import { archived, atomic, query } from './cache.ts'
import {
  coverageFromHours,
  coverageHours,
  coverageQuery,
  eventsQuery,
  growth,
  nameList,
  playground,
} from './growth.ts'
import { targets, type Location, type Target } from './targets.ts'

const usage = [
  'pnpm data:stars <slug|--all> [--refresh] [--write]',
  'pnpm data:stars --coverage [--refresh] [--write]',
  'pnpm data:stars --find owner/repo [former-owner/repo ...]',
  'pnpm data:stars --inspect YYYY-MM-DD-H owner/repo',
  'pnpm data:stars --identity YYYY-MM-DD-H line',
  '',
  'By default, replay the selected evidence and compare it with data/stars/.',
  'Use --coverage to replay the shared hourly index in data/coverage.json.',
  'Use --refresh to bypass the cache, or --write to save reviewed evidence.',
  'See docs/star-evidence.md for coverage limits and the archive download size.',
].join('\n')

async function readPoint<T>(
  point: Location,
  refresh: boolean,
  parse: (raw: string, point: Location) => T,
) {
  if (!Number.isSafeInteger(point[1]) || point[1] < 1)
    throw new Error('Expected a one-based line number')
  return archived(point[0], refresh, async (file) => {
    let raw: string | undefined
    await readArchive(file, (line, n) => {
      if (n === point[1]) raw = line
    })
    if (!raw) throw new Error('Archive line not found ' + point.join('#'))
    return parse(raw, point)
  })
}

const manifestPath = 'data/coverage.json'
const pinnedCoverage = async (): Promise<unknown> => JSON.parse(await readFile(manifestPath, 'utf8'))

async function replayCoverage(refresh: boolean, write: boolean) {
  const manifest = await query(coverageQuery, refresh, (text) =>
    coverageFromHours(JSON.parse(text)?.hours),
  )
  if (write) {
    await atomic(manifestPath, (draft) => writeFile(draft, JSON.stringify(manifest, null, 2) + '\n'))
  } else if (!isDeepStrictEqual(manifest, await pinnedCoverage())) {
    throw new Error(
      'Shared coverage differs from data/coverage.json. Review the query and gaps before using --coverage --write.',
    )
  }
  console.log(
    write ? 'Saved' : 'Verified',
    manifestPath,
    manifest.observedHours,
    'observed hours,',
    manifest.emptyHours.length,
    'empty hours,',
    manifest.additionalHours.length,
    'additional exclusions',
  )
  return manifest
}

async function collect(
  target: Target,
  hours: ReadonlySet<number>,
  refresh: boolean,
): Promise<StarArchive> {
  const points = []
  for (const location of target.observations)
    points.push(await readPoint(location, refresh, observation))
  const [first, ...later] = points.map((p) => p.source)
  assertSequence(target, [first, ...later])
  const createdAt = points[0].createdAt
  if (points.some((p) => p.createdAt !== createdAt))
    throw new Error('Inconsistent repository creation dates')
  const summary = await query(eventsQuery(target, createdAt), refresh, (text) =>
    growth(target, createdAt, first.at, JSON.parse(text).events, hours),
  )
  return { ...first, ...(later.length ? { later } : {}), growth: summary }
}

/** Discovery is deliberately separate from acceptance. Candidate events may have an
 * ineligible counter, target another branch, or refer to a different repository ID. */
async function find(names: string[], refresh: boolean) {
  const url = playground(
    'SELECT repo_name,created_at,file_time,event_type,number FROM github_events ' +
      'WHERE repo_name IN (' +
      nameList(names) +
      ") AND ((event_type='PullRequestEvent' AND action='opened') " +
      "OR (event_type='PushEvent' AND created_at<'2015-01-01' AND ref LIKE 'refs/heads/%')) " +
      'ORDER BY created_at LIMIT 12 BY repo_name FORMAT JSONEachRow',
  )
  const rows = await query(url, refresh, (text) =>
    text
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((row) => JSON.parse(row)),
  )
  if (!rows.length) console.log('No candidates. Check historical spelling and old repository names.')
  for (const row of rows) {
    const hour = row.file_time.slice(0, 10) + '-' + Number(row.file_time.slice(11, 13))
    console.log(hour, row.repo_name, row.event_type, row.number || '', row.created_at + ' UTC')
  }
}

async function inspect(hour: string, repo: string, refresh: boolean) {
  nameList([repo])
  const candidates = await archived(hour, refresh, async (file) => {
    const rows: StarObservation[] = []
    await readArchive(file, (raw, n) => {
      if (!raw.includes(repo)) return
      try {
        const { source } = observation(raw, [hour, n])
        if (source.repo === repo) rows.push(source)
      } catch {
        // Most lines are unrelated events, references, fork activity, or non-default branches.
      }
    })
    return rows
  })
  if (!candidates.length) console.log('No compatible default-branch observation in this hour.')
  for (const row of candidates) console.log(JSON.stringify(row))
}

async function main(args: string[]) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) return console.log(usage)
  const write = args.includes('--write')
  const refresh = args.includes('--refresh')
  const [mode, ...names] = args.filter((x) => x !== '--write' && x !== '--refresh')
  if (mode === '--coverage' && !names.length) {
    await replayCoverage(refresh, write)
    return
  }
  if (mode === '--find' && names.length && !write) return find(names, refresh)
  if (mode === '--inspect' && names.length === 2 && !write) return inspect(names[0], names[1], refresh)
  if (mode === '--identity' && names.length === 2 && !write) {
    const alias = await readPoint([names[0], Number(names[1])], refresh, (raw) =>
      identity(JSON.parse(raw)),
    )
    console.log(JSON.stringify(alias))
    return
  }
  if (names.length || !mode || (mode !== '--all' && !Object.hasOwn(targets, mode))) {
    throw new Error(usage)
  }
  const slugs = mode === '--all' ? Object.keys(targets) : [mode]
  if (!slugs.every(isSlug)) throw new Error('Invalid target slug')
  // Adding one exhibit needs only the reviewed manifest. Full replays and
  // refreshes check the shared query before writing any individual record.
  const hours = coverageHours(
    mode === '--all' || refresh ? await replayCoverage(refresh, false) : await pinnedCoverage(),
  )
  for (const slug of slugs) {
    try {
      const evidence = await collect(targets[slug], hours, refresh)
      const out = 'data/stars/' + slug + '.json'
      if (write) await atomic(out, (draft) => writeFile(draft, JSON.stringify(evidence, null, 2) + '\n'))
      else if (!isDeepStrictEqual(evidence, JSON.parse(await readFile(out, 'utf8')))) {
        throw new Error(
          'Evidence differs from the pinned version. Review the source before using --write.',
        )
      }
      const total = evidence.growth.next30.reduce((sum, count) => sum + count, 0)
      console.log(
        write ? 'Saved' : 'Verified',
        slug,
        evidence.stars,
        evidence.at,
        total,
        total === 1 ? 'event' : 'events',
        evidence.growth.eligible ? 'in 30 days' : 'in 30 days (unranked)',
      )
    } catch (error) {
      console.error(slug, error instanceof Error ? error.message : error)
      process.exitCode = 1
    }
  }
}

try {
  await main(process.argv.slice(2))
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
