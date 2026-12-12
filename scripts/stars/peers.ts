/** Reproduce the first set of historical matches. No account, current ranking,
 * later activity or participant identifiers are inputs to the ranking. */
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import type { Entry, StarObservation } from '../../src/lib/schema.ts'
import { archiveName, observation, readArchive } from './archive.ts'
import { archived } from './cache.ts'
import { targets } from './targets.ts'

// Freeze this cohort. Adding later exhibits must not change the original exclusions.
const anchors = [
  'react',
  'vue',
  'deno',
  'docker',
  'svelte',
  'kubernetes',
  'ollama',
  'typescript',
  'excalidraw',
  'nextjs',
  'fzf',
  'home-assistant',
  'ruff',
  'electron',
  'bat',
  'babel',
  'lazygit',
  'grafana',
  'prettier',
  'axios',
  'nanogpt',
  'mermaid',
  'hugo',
  'ripgrep',
  'keras',
]
const excluded = new Set(anchors.map((slug) => targets[slug].repoId))
const nonSoftware =
  /\b(homework|assignment|bootcamp|personal (?:page|website|site|blog)|course|training camp)\b/i
const day = 86_400_000

const evidenceKeys = ['repoId', 'archive', 'line', 'event', 'sha', 'stars', 'at', 'sha256'] as const
type Reading = Pick<StarObservation, (typeof evidenceKeys)[number]> & {
  language: string
  days: number
}
type Match = Reading & {
  seconds: number
  tier: 'A' | 'B'
  sameEvent: boolean
  distance: number
}

function languageGroup(language: string) {
  return /^(java|type|coffee)script$/i.test(language) ? 'js' : language.toLowerCase()
}

// Keep only the fields needed to report a candidate. Do not retain event payloads.
function reading(s: StarObservation, createdAt: string, language: string): Reading {
  const { repoId, event, stars, at, sha, archive, line, sha256 } = s
  return {
    repoId,
    event,
    stars,
    at,
    sha,
    archive,
    line,
    sha256,
    language,
    days: (Date.parse(at) - Date.parse(createdAt)) / day,
  }
}

function rank(anchor: Reading, other: Reading): Match | undefined {
  if (languageGroup(anchor.language) !== languageGroup(other.language)) return
  const seconds = Math.abs(Date.parse(other.at) - Date.parse(anchor.at)) / 1000
  const delta = Math.abs(other.stars - anchor.stars)
  if (seconds > 3600 || delta > Math.max(8, Math.ceil(anchor.stars * 0.33))) return
  const ratio = (other.days + 7) / (anchor.days + 7)
  const strict =
    other.days <= 180 &&
    delta <= Math.max(4, Math.ceil(anchor.stars * 0.2)) &&
    ratio >= 0.25 &&
    ratio <= 4
  return {
    ...other,
    seconds,
    tier: strict ? 'A' : 'B',
    sameEvent: anchor.event === other.event,
    distance: delta / (anchor.stars + 5) + 0.3 * Math.abs(Math.log(ratio)) + (0.1 * seconds) / 3600,
  }
}

async function sample(slug: string, file: string) {
  const {
    observations: [[hour, line]],
    repoId,
  } = targets[slug]
  let origin: Reading | undefined
  let owner = ''
  const candidates: { reading: Reading; owner: string }[] = []
  await readArchive(file, (raw, n) => {
    if (
      !raw.includes('"PullRequestEvent"') &&
      !(raw.includes('"PushEvent"') && raw.includes('"repository"'))
    )
      return
    let parsed
    try {
      parsed = observation(raw, [hour, n])
    } catch {
      // The same archive contains forks, closed PRs, other branches and incomplete records.
      return
    }
    const { source, createdAt } = parsed
    if (source.stars >= 100) return
    const event = JSON.parse(raw)
    const language: unknown = (event.repository ?? event.payload.pull_request.base.repo).language
    if (typeof language !== 'string' || !language) return
    const account = source.repo.split('/')[0].toLowerCase()
    const value = reading(source, createdAt, language)
    if (n === line) {
      origin = value
      owner = account
      return
    }
    const desc = source.description
    if (
      excluded.has(source.repoId) ||
      value.days > 365 ||
      !desc ||
      desc.trim().length < 20 ||
      desc.length > 300 ||
      nonSoftware.test(desc)
    )
      return
    candidates.push({ reading: value, owner: account })
  })
  if (!origin || origin.repoId !== repoId) throw new Error('Missing or mismatched anchor for ' + slug)
  const nearest = new Map<number, Match>()
  for (const other of candidates) {
    if (other.owner === owner) continue
    const result = rank(origin, other.reading)
    if (!result) continue
    const previous = nearest.get(result.repoId)
    if (!previous || result.seconds < previous.seconds) nearest.set(result.repoId, result)
  }
  const rows = [...nearest.values()].sort(
    (a, b) =>
      a.tier.localeCompare(b.tier) ||
      Number(b.sameEvent) - Number(a.sameEvent) ||
      a.distance - b.distance ||
      a.repoId - b.repoId,
  )
  const strict = rows.filter((item) => item.tier === 'A').length
  return { slug, hour, anchor: origin, strict, relaxed: rows.length - strict, rows }
}

async function verifyReading(slug: string, reading: Reading) {
  if (!Object.hasOwn(targets, slug) || targets[slug].repoId !== reading.repoId)
    throw new Error('Unknown or mismatched repository for ' + slug)
  const path = 'data/stars/' + slug + '.json'
  const saved: StarObservation = JSON.parse(await readFile(path, 'utf8'))
  for (const key of evidenceKeys) {
    if (reading[key] !== saved[key]) throw new Error('Evidence differs at ' + path + ' field ' + key)
  }
}

const usage = 'node scripts/stars/peers.ts [--anchor react] [--limit 5] [--json] [--check] [--download]'
async function main() {
  const { values } = parseArgs({
    options: {
      anchor: { type: 'string' },
      limit: { type: 'string', default: '1' },
      json: { type: 'boolean' },
      check: { type: 'boolean' },
      download: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  })
  if (values.help) return console.log(usage + '\nSee docs/contemporaries.md for selection rules.')
  const limit = Number(values.limit)
  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    (values.anchor !== undefined && !anchors.includes(values.anchor))
  ) {
    throw new Error(usage)
  }
  for (const slug of values.anchor ? [values.anchor] : anchors) {
    const hour = targets[slug].observations[0][0]
    const path = join('.cache/stars', archiveName(hour))
    if (!values.download && !existsSync(path)) {
      throw new Error('Missing ' + path + '. Run again with --download to fetch missing archives.')
    }
    const { rows, ...stats } = values.download
      ? await archived(hour, false, (file) => sample(slug, file))
      : await sample(slug, path)
    const winner = stats.strict ? rows[0] : undefined
    // The published evidence never participates in ranking.
    if (values.check) {
      const entries: Entry[] = JSON.parse(await readFile('data/collection.json', 'utf8'))
      const published = entries.filter((item) => item.matchedTo === slug)
      if (published.length !== (winner ? 1 : 0)) throw new Error('Selection count differs for ' + slug)
      await verifyReading(slug, stats.anchor)
      if (winner) await verifyReading(published[0].slug, winner)
    }
    const shown = rows.slice(0, limit)
    if (values.json) {
      console.log(JSON.stringify({ ...stats, selectedId: winner?.repoId ?? null, candidates: shown }))
    } else {
      console.log(
        slug,
        stats.hour,
        'A',
        stats.strict,
        'B',
        stats.relaxed,
        'selected',
        winner?.repoId ?? 'none',
      )
      for (const item of shown)
        console.log(
          ' ',
          item.tier,
          item.repoId,
          item.language,
          item.stars,
          'stars,',
          item.seconds,
          's apart, line',
          item.line,
          item.sha,
        )
    }
  }
}

try {
  await main()
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
