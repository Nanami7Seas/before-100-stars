import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { join } from 'node:path'
import { isSlug, type CurrentRecord, type Entry, type StarArchive } from '../src/lib/schema.ts'
import { repositoryDescription } from './stars/archive.ts'

const read = async (path: string) => {
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
}
interface UpdateOptions {
  slug?: string
  missing?: boolean
  root?: string
  token?: string
  request?: typeof fetch
}
export async function updateCurrent({
  slug: chosen,
  missing,
  root = 'data',
  token,
  request = fetch,
}: UpdateOptions) {
  const catalog: Entry[] = await read(join(root, 'collection.json'))
  const selection = catalog.filter((e) => chosen === undefined || chosen === e.slug)
  if (selection.length === 0) throw new Error('Unknown slug')
  for (const { slug, repo } of selection) {
    if (!isSlug(slug) || !/^[\w-]+\/(?!\.{1,2}$)[\w.-]+$/.test(repo)) throw new Error('Invalid entry')
  }
  const dir = join(root, 'current')
  await mkdir(dir, { recursive: true })
  const headers = new Headers({
    'User-Agent': 'Before100Stars/1.0',
    'X-GitHub-Api-Version': '2026-03-10',
    Accept: 'application/vnd.github+json',
  })
  if (token) headers.set('Authorization', `Bearer ${token}`)

  let limited = ''
  for (const { slug, repo } of selection) {
    const target = join(dir, slug + '.json')
    const old: CurrentRecord | undefined = await read(target)
    if (old && missing) continue
    if (limited) throw new Error(limited)
    const proof: StarArchive | undefined = await read(join(root, 'stars', slug + '.json'))
    if (!proof) throw new Error('Verify the historical repository ID before fetching ' + slug)
    const response = await request('https://api.github.com/repos/' + repo, {
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(25_000),
    })
    const reset = Number(response.headers.get('x-ratelimit-reset'))
    const message = reset ? ' Quota resets ' + new Date(reset * 1_000).toISOString() : ''
    if (response.headers.get('x-ratelimit-remaining') === '0')
      limited = 'GitHub request limit reached.' + message
    if (!response.ok) {
      if (response.status >= 300 && response.status < 400)
        throw new Error('Check the transfer history for ' + repo)
      throw new Error(
        `${repo} returned HTTP ${response.status}.${response.status === 429 || response.status === 403 ? message : ''}`,
      )
    }
    const data = await response.json()
    const capturedAt = new Date(response.headers.get('date') ?? Date.now()).toISOString()
    if (
      data.private !== false ||
      data.fork !== false ||
      typeof data.archived !== 'boolean' ||
      !Number.isSafeInteger(data.id) ||
      !Number.isSafeInteger(data.stargazers_count) ||
      data.stargazers_count < 0 ||
      data.full_name !== repo ||
      !/^\d{4}-\d\d-\d\dT.*Z$/.test(data.created_at) ||
      !Number.isFinite(Date.parse(data.created_at)) ||
      Date.parse(data.created_at) > Date.parse(proof.at) ||
      Date.parse(proof.at) > Date.parse(capturedAt) ||
      data.id !== proof.repoId ||
      (old && (data.id !== old.id || old.capturedAt > capturedAt || data.created_at !== old.createdAt))
    ) {
      throw new Error(`Unexpected repository data or ID for ${repo}. Check the transfer history.`)
    }
    const current: CurrentRecord = {
      id: data.id,
      repo: data.full_name,
      description: repositoryDescription(data.description),
      stars: data.stargazers_count,
      fork: data.fork,
      archived: data.archived,
      createdAt: data.created_at,
      capturedAt,
    }
    // A quota failure later in this batch must not corrupt already verified records.
    const draft = target + '.' + process.pid + '.tmp'
    await writeFile(draft, JSON.stringify(current, null, 2) + '\n', { flag: 'wx' })
    await rename(draft, target)
    console.log(
      `${slug} · ${current.repo} · ${current.id} · ${current.stars}★ · ${response.headers.get('x-ratelimit-remaining')} remaining`,
    )
  }
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: { slug: { type: 'string' }, missing: { type: 'boolean', default: false } },
  })
  await updateCurrent({ ...values, token: process.env.GH_TOKEN })
}
