import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { createGunzip } from 'node:zlib'
import type { StarObservation } from '../../src/lib/schema.ts'
import { redact } from '../git/metrics.ts'
import type { Location, Target } from './targets.ts'

export function archiveName(hour: string) {
  if (!/^\d{4}-\d{2}-\d{2}-(?:[0-9]|1\d|2[0-3])$/.test(hour)) throw new Error('Invalid archive hour')
  utc(hour.slice(0, 10) + 'T00:00:00Z')
  return hour + '.json.gz'
}

export function utc(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.000)?(?:Z|[+-]\d\d:\d\d)$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    !new Date(value.slice(0, 10)).toISOString().startsWith(value.slice(0, 10))
  ) {
    throw new Error('Expected a second-precision timestamp with an explicit offset')
  }
  return new Date(value).toISOString()
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected an object')
  return value as Record<string, unknown>
}

function positiveId(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1)
    throw new Error('Invalid ID')
  return value
}

// Keep descriptions verbatim or reject them before inspection and persistence.
// Neither error messages nor CLI output should reproduce a suspected credential.
export function repositoryDescription(value: unknown): string | null {
  if (value === null || value === '') return value
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.includes('\0') ||
    !value.isWellFormed() ||
    redact(value) !== value
  )
    throw new Error('Invalid or sensitive repository description. Review the source privately.')
  return value
}

/** An event that lacks a counter can still establish a historical name. */
export function identity(entry: Record<string, unknown>) {
  const old = entry.repository ? record(entry.repository) : null
  const reference = old ?? record(entry.repo)
  if (old && (typeof old.owner !== 'string' || typeof old.name !== 'string'))
    throw new Error('Missing legacy name')
  const repo = old ? old.owner + '/' + old.name : reference.name
  if (typeof repo !== 'string' || !/^[\w-]+\/[\w.-]+$/.test(repo))
    throw new Error('Invalid repository name')
  return { repo, repoId: positiveId(reference.id) }
}

/** Select only a public push to the default branch, or the base of a newly opened PR.
 * The two archive generations use different fields. Watchers, forks, PR heads and
 * current repository metadata are all deliberately excluded as sources of a reading. */
export function observation(raw: string, [hour, line]: Location) {
  const entry = record(JSON.parse(raw))
  const event = entry.type
  if (event !== 'PushEvent' && event !== 'PullRequestEvent') throw new Error('Not a supported event')
  const payload = record(entry.payload)
  const pull = event === 'PullRequestEvent' ? record(payload.pull_request) : null
  if (pull && payload.action !== 'opened') throw new Error('PR must be newly opened')
  const base = pull ? record(pull.base) : null
  const baseRepo = base ? record(base.repo) : null
  const old = entry.repository ? record(entry.repository) : null
  const metadata = old ?? baseRepo
  if (
    !metadata ||
    entry.public === false ||
    (!old && entry.public !== true) ||
    metadata.private !== false ||
    metadata.fork !== false
  ) {
    throw new Error('The source must describe a public, non-fork repository')
  }
  const { repoId, repo } = identity(entry)
  if (metadata.id !== repoId || (baseRepo && (baseRepo.id !== repoId || baseRepo.full_name !== repo))) {
    throw new Error('Repository identity mismatch')
  }
  const branch = metadata.default_branch ?? metadata.master_branch
  if (
    typeof branch !== 'string' ||
    !branch ||
    redact(branch) !== branch ||
    (base ? base.ref !== branch : payload.ref !== 'refs/heads/' + branch)
  ) {
    throw new Error('Not the default branch')
  }
  const sha = base ? base.sha : payload.head
  if (typeof sha !== 'string' || !/^[0-9a-f]{40}$/.test(sha) || /^0+$/.test(sha))
    throw new Error('Invalid commit')
  const stars = old ? old.stargazers : metadata.stargazers_count
  if (typeof stars !== 'number' || !Number.isSafeInteger(stars) || stars < 0)
    throw new Error('Missing star count')
  const description = repositoryDescription(metadata.description ?? null)
  const at = utc(entry.created_at)
  const createdAt = utc(metadata.created_at)
  if (at < createdAt || at < '2012-09-01') throw new Error('Unsupported event time')
  if (entry.id != null && !/^\d+$/.test(String(entry.id))) throw new Error('Invalid event ID')
  const source: StarObservation = {
    repoId,
    repo,
    at,
    sha,
    stars,
    description,
    branch,
    event,
    eventId: entry.id == null ? null : String(entry.id),
    pr: pull ? positiveId(payload.number) : null,
    archive: 'https://data.gharchive.org/' + archiveName(hour),
    line: positiveId(line),
    sha256: createHash('sha256').update(raw).digest('hex'),
    field: old ? 'repository.stargazers' : 'payload.pull_request.base.repo.stargazers_count',
  }
  return { source, createdAt }
}

export function assertSequence(target: Target, readings: StarObservation[]) {
  if (!readings.length || readings[0].stars >= 100)
    throw new Error('An observed reading below 100 is required')
  for (const [index, reading] of readings.entries()) {
    if (!Number.isSafeInteger(reading.stars) || reading.stars < 0) throw new Error('Invalid star count')
    const retired = target.retired?.[reading.repo]
    if (
      reading.repoId !== target.repoId ||
      !target.aliases.includes(reading.repo) ||
      (retired && reading.at >= utc(retired))
    ) {
      throw new Error('Reading belongs to another repository')
    }
    if (index && reading.at <= readings[index - 1].at)
      throw new Error('Observations must be chronological')
  }
}

/** Stream the whole gzip so zlib checks its trailer. Split on LF only because JSON
 * strings can contain literal Unicode line separators, which break readline counts. */
export async function readArchive(path: string, visit: (line: string, number: number) => void) {
  await pipeline(createReadStream(path), createGunzip({ chunkSize: 128 * 1024 }), async (chunks) => {
    let remaining = ''
    let number = 0
    let total = 0
    const utf8 = new TextDecoder('utf-8', { fatal: true })
    for await (const chunk of chunks) {
      total += chunk.length
      if (total > 4 * 1024 ** 3) throw new Error('Archive exceeds 4 GiB decompressed')
      const lines = (remaining + utf8.decode(chunk, { stream: true })).split('\n')
      remaining = lines.pop()!
      if (remaining.length > 32 * 1024 ** 2) throw new Error('Unusually long archive entry')
      for (const line of lines) visit(line.endsWith('\r') ? line.slice(0, -1) : line, ++number)
    }
    remaining += utf8.decode()
    if (remaining) visit(remaining, ++number)
  })
}
