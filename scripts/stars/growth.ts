import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import type { GrowthRecord } from '../../src/lib/schema.ts'
import type { Target } from './targets.ts'
import { utc } from './archive.ts'

// OpenDigger reports widespread omissions from May 2025 onward. The end is exclusive.
export const through = '2025-05-01T00:00:00.000Z'
const firstSupported = '2012-09-01T00:00:00.000Z'
const day = 86400
const epoch = (date: string) => Date.parse(utc(date)) / 1000
const asISO = (seconds: number) => new Date(seconds * 1000).toISOString()
const begin = epoch(firstSupported)
const boundary = epoch(through)

export function nameList(names: string[]) {
  if (
    !names.length ||
    names.some((n) => !/^[a-zA-Z0-9-]{1,39}\/(?!\.{1,2}$)[a-zA-Z0-9._-]{1,100}$/.test(n))
  ) {
    throw new Error('Expected one or more GitHub names in owner/repo form')
  }
  return names.map((n) => "'" + n + "'").join(',')
}

export function playground(sql: string) {
  const url = new URL('https://play.clickhouse.com')
  url.searchParams.set('user', 'play')
  url.searchParams.set('query', sql)
  return url.href
}

// The archive index does not expose event IDs. Collapse repeated records for the
// same login in the same second, keeping different people starring at the same time.
// Only timestamps leave ClickHouse, never a list of people.
export function eventsQuery({ aliases, retired }: Target, createdAt: string) {
  const start = epoch(createdAt)
  if (start < begin || start >= boundary) throw new Error('Outside supported archive dates')
  const conditions = [
    "event_type='WatchEvent'",
    "action='started'",
    'repo_name IN (' + nameList(aliases) + ')',
    'created_at>=' + start,
    'created_at<' + boundary,
  ]
  for (const [repo, until] of Object.entries(retired ?? {})) {
    if (!aliases.includes(repo) || epoch(until) <= start) throw new Error('Invalid retirement boundary')
    conditions.push("(repo_name!='" + repo + "' OR created_at<" + epoch(until) + ')')
  }
  return playground(
    'SELECT arraySort(groupArray(toUInt32(created_at))) AS events FROM (' +
      'SELECT DISTINCT actor_login,created_at FROM github_events WHERE ' +
      conditions.join(' AND ') +
      ') FORMAT JSONEachRow',
  )
}

export const coverageQuery = playground(
  'SELECT arraySort(groupUniqArray(toUInt32(toStartOfHour(created_at)))) AS hours FROM github_events ' +
    "WHERE event_type='WatchEvent' AND action='started' AND created_at>=" +
    begin +
    ' AND created_at<' +
    boundary +
    ' FORMAT JSONEachRow',
)

// Some rows survive at the edge of these documented archive gaps. Keep these
// exclusions separate from hours with zero indexed events.
const additionalHours = [
  '2020-10-30T17:00:00.000Z',
  '2021-09-11T09:00:00.000Z',
  '2023-05-14T19:00:00.000Z',
]
const excluded = new Set(additionalHours.map(epoch))

/** Store the complement of the sorted UTC hour index. Both boundary hours
 * have observations in the reviewed interval. Reject a clipped query result. */
export function coverageFromHours(values: unknown) {
  if (!Array.isArray(values) || values[0] !== begin || values.at(-1) !== boundary - 3600)
    throw new Error('Global coverage query does not reach both boundary hours')
  if (values.some((n, i) => !Number.isSafeInteger(n) || n % 3600 || (i && n <= values[i - 1])))
    throw new Error('Expected strictly increasing UTC hours from the global coverage query')
  const emptyHours: string[] = []
  let index = 0
  for (let hour = begin; hour < boundary; hour += 3600) {
    if (values[index] === hour) index++
    else emptyHours.push(asISO(hour))
  }
  return {
    from: firstSupported,
    through,
    query: coverageQuery,
    observedHours: values.length,
    observedSha256: createHash('sha256').update(JSON.stringify(values)).digest('hex'),
    emptyHours,
    additionalHours: additionalHours.filter((hour) => !emptyHours.includes(hour)),
  }
}

/** Reconstruct the original query result without a cache or network. Round-trip
 * the manifest to verify the digest, hour order, query and exclusion policy. */
export function coverageHours(manifest: unknown): ReadonlySet<number> {
  if (
    !manifest ||
    typeof manifest !== 'object' ||
    !('emptyHours' in manifest) ||
    !Array.isArray(manifest.emptyHours) ||
    manifest.emptyHours.some((x) => typeof x !== 'string')
  )
    throw new Error('Invalid coverage manifest')
  const gaps = new Set(manifest.emptyHours.map(epoch))
  const values: number[] = []
  for (let hour = begin; hour < boundary; hour += 3600) {
    if (!gaps.has(hour)) values.push(hour)
  }
  if (!isDeepStrictEqual(coverageFromHours(values), manifest))
    throw new Error('Coverage manifest disagrees with its query, hours, SHA-256 or exclusions')
  return new Set(values)
}

/** One missing hour anywhere on GitHub disqualifies the intersecting 30-day window. */
export function eligibleWindow(at: string, hours: ReadonlySet<number>) {
  const start = epoch(at)
  const end = start + 30 * day
  if (start < begin || end > boundary) return false
  for (let hour = Math.floor(start / 3600) * 3600; hour < end; hour += 3600) {
    if (!hours.has(hour) || excluded.has(hour)) return false
  }
  return true
}

/** Observed additions and the point-in-time counter are separate measurements.
 * Do not add one to the other or use either to fill gaps in the other. */
export function growth(
  target: Target,
  createdAt: string,
  at: string,
  events: number[],
  hours: ReadonlySet<number>,
): GrowthRecord {
  const start = epoch(at)
  const created = epoch(createdAt)
  if (start < created || start + 30 * day > boundary)
    throw new Error('The 30-day window is outside the index')
  if (!Array.isArray(events) || !events.length) throw new Error('No indexed activity found')
  const next30 = Array<number>(30).fill(0)
  const months = new Map<string, number>()
  let previous = created
  for (const event of events) {
    if (!Number.isSafeInteger(event) || event < previous || event >= boundary)
      throw new Error('Invalid or unsorted event time')
    previous = event
    const month = asISO(event).slice(0, 7)
    months.set(month, (months.get(month) ?? 0) + 1)
    const bucket = Math.floor((event - start) / day)
    if (bucket >= 0 && bucket < 30) next30[bucket]++
  }
  // Preserve calendar spacing. Zero means no indexed rows in this month, even
  // when incomplete coverage means true activity may be higher.
  const monthly: GrowthRecord['monthly'] = []
  const month = new Date(asISO(events[0]).slice(0, 7) + '-01T00:00:00Z')
  while (month.getTime() < boundary * 1000) {
    const key = month.toISOString().slice(0, 7)
    monthly.push([key, months.get(key) ?? 0])
    month.setUTCMonth(month.getUTCMonth() + 1)
  }
  return {
    aliases: target.aliases,
    through,
    first: asISO(events[0]),
    next30,
    eligible: eligibleWindow(at, hours),
    monthly,
    milestones: [100, 1000, 10000, 100000]
      .filter((n) => n <= events.length)
      .map((n) => [n, asISO(events[n - 1])]),
    query: eventsQuery(target, createdAt),
  }
}
