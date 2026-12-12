import { createHash, randomUUID } from 'node:crypto'
import { createWriteStream, existsSync } from 'node:fs'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { archiveName } from './archive.ts'

const cache = '.cache/stars'

/** Replace the destination only after validation. A disconnected client or interrupted
 * refresh cannot turn a previously good reading into a truncated file. */
export async function atomic<T>(destination: string, fill: (draft: string) => Promise<T>): Promise<T> {
  await mkdir(dirname(destination), { recursive: true })
  const draft = destination + '.' + randomUUID() + '.part'
  try {
    const result = await fill(draft)
    await rename(draft, destination)
    return result
  } finally {
    await rm(draft, { force: true })
  }
}

async function request(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(120_000), redirect: 'error' })
  if (!response.ok || !response.body) {
    await response.body?.cancel()
    throw new Error(new URL(url).hostname + ' returned HTTP ' + response.status)
  }
  return response.body
}

export async function query<T>(url: string, refresh: boolean, parse: (body: string) => T): Promise<T> {
  const file = join(cache, createHash('sha256').update(url).digest('hex') + '.json')
  if (!refresh && existsSync(file)) return parse(await readFile(file, 'utf-8'))
  return atomic(file, async (draft) => {
    const text = await new Response(await request(url)).text()
    const value = parse(text)
    await writeFile(draft, text)
    return value
  })
}

export async function archived<T>(hour: string, refresh: boolean, parse: (file: string) => Promise<T>) {
  const name = archiveName(hour)
  const file = join(cache, name)
  if (!refresh && existsSync(file)) return parse(file)
  return atomic(file, async (draft) => {
    // The public storage object and the CDN are two routes to the same GH Archive file.
    // Retry transfer failures only. Never retry a conflicting record against another host.
    async function download(origin: string) {
      const body = await request(origin + name)
      await pipeline(body, createWriteStream(draft))
    }
    try {
      await download('https://storage.googleapis.com/data.gharchive.org/')
    } catch {
      await download('https://data.gharchive.org/')
    }
    return parse(draft)
  })
}
