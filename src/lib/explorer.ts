import type { Copy, CurrentRecord, Lang } from './schema.ts'

export type ExploreStage = 'metadata' | 'commits' | 'trees' | 'readmes' | 'stars'
export const maxExploreRequests = 10
export const exploreCacheMinutes = 10
const maxPaths = 3000
const previewLength = 24 * 1024
const MiB = 1024 * 1024
export interface ExploreOptions {
  signal?: AbortSignal
  timeoutMs?: number
  fetch?: typeof fetch
  onProgress?: (stage: ExploreStage) => void
}

export interface ExplorerSnapshot {
  sha: string
  committedAt: string
  subject: string
  files: number | null
  /** Bytes of all regular entries, before local path clipping. */
  bytes: number | null
  tree: string[]
  treePartial: boolean
  /** Untrusted plain text. Render only as a text node, never as markup. */
  readme: { path: string; text: string; truncated: boolean } | null
  readmeStatus: 'ok' | 'missing' | 'unavailable'
}

export interface Exploration extends CurrentRecord {
  requested: string
  defaultBranch: string
  parent: string | null
  language: string | null
  commits: number | null
  first: ExplorerSnapshot | null
  latest: ExplorerSnapshot | null
  history: 'empty' | 'single' | 'root' | 'partial' | 'unavailable'
  /** Still-active stars GitHub assigns to the repository creation week, Sunday first. */
  retained: { week: string; days: number[]; stars: number } | null
  warnings: ExploreCode[]
  retryAt?: string
}

const messages = {
  invalid: {
    en: 'Enter owner/repo or the HTTPS address of a GitHub repository.',
    zh: '请输入 owner/repo 或 GitHub 仓库的 HTTPS 网址。',
  },
  missing: {
    en: 'Check the address. GitHub could not find a public repository here.',
    zh: 'GitHub 在这个地址找不到公开仓库，请检查地址和仓库的可见性。',
  },
  forbidden: {
    en: 'GitHub denied anonymous access. Only public repositories are available.',
    zh: 'GitHub 拒绝了匿名访问。这里只能查看公开仓库。',
  },
  rate: {
    en: 'GitHub’s anonymous request limit was reached. Try again after the limit resets.',
    zh: 'GitHub 匿名请求已达上限，请等待额度恢复后重试。',
  },
  budget: {
    en: 'The request limit for one lookup was reached. Some details are missing.',
    zh: '本次查询已达到请求次数上限，部分详情未能加载。',
  },
  oversized: {
    en: 'A GitHub response exceeded the browser’s size limit. Open the repository on GitHub for details.',
    zh: 'GitHub 返回的数据超过本页的大小限制。可以前往 GitHub 查看完整内容。',
  },
  network: {
    en: 'Could not reach GitHub. Check your connection and try again.',
    zh: '无法连接 GitHub，请检查网络后重试。',
  },
  timeout: {
    en: 'GitHub took too long to respond. Try again later.',
    zh: 'GitHub 响应超时，请稍后重试。',
  },
  cancelled: { en: 'Lookup cancelled.', zh: '已取消查询。' },
  moved: {
    en: 'GitHub redirected this request. Try the repository’s current address.',
    zh: 'GitHub 返回了重定向，请用仓库的最新地址重试。',
  },
  unavailable: {
    en: 'GitHub could not supply some data. Try again later.',
    zh: 'GitHub 暂时无法提供部分数据，请稍后重试。',
  },
  malformed: {
    en: 'Some data from GitHub could not be verified and has been left out.',
    zh: 'GitHub 返回的部分数据无法核实，已略过。',
  },
} satisfies Record<string, Copy>

export type ExploreCode = keyof typeof messages
export const exploreMessage = (code: ExploreCode, lang: Lang) => messages[code][lang]

export class ExploreError extends Error {
  code: ExploreCode
  retryAt?: string
  constructor(code: ExploreCode, retryAt?: string) {
    super(exploreMessage(code, 'en'))
    this.name = 'ExploreError'
    this.code = code
    this.retryAt = retryAt
  }
}

// Match the raw path before URL normalization can discard traversal segments.
const validName = (name: unknown): name is string =>
  typeof name === 'string' &&
  /^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){0,38}\/(?!\.{1,2}$)[a-z0-9_.-]{1,100}$/i.test(name)

export function parseRepository(input: string): string | null {
  const name = input
    .trim()
    .replace(/^https:\/\/github\.com\//i, '')
    .replace(/\/$/, '')
    .replace(/\.git$/i, '')
  return validName(name) && !/\.git$/i.test(name) ? name : null
}

/** Resolve a parsed address to a local exhibit. A former name can be reassigned.
 * After a live lookup, only a numeric repository ID can identify the exhibit. */
export function findArchived<T extends { repo: string; aliases?: string[] }>(
  index: T[],
  repo: string,
): T | undefined {
  const key = repo.toLowerCase()
  const matches = (name: string) => name.toLowerCase() === key
  const current = index.filter((row) => matches(row.repo))
  const names = current.length ? current : index.filter((row) => row.aliases?.some(matches))
  return names.length === 1 ? names[0] : undefined
}

const count = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0
const sha = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{40}$/.test(value)
const validPath = (path: unknown): path is string =>
  typeof path === 'string' &&
  path.isWellFormed() &&
  !path.includes('\0') &&
  !path.split('/').some((s) => !s || s === '..' || s === '.')
const readmeName = /^(?:(?:\.github|docs)\/)?readme(?:\.(?:md|markdown|rst|adoc|txt))?$/i

function check(ok: unknown): asserts ok {
  if (!ok) throw new ExploreError('malformed')
}

function record(value: unknown) {
  check(value && typeof value === 'object' && !Array.isArray(value))
  return value as Record<string, unknown>
}

function timestamp(value: unknown) {
  check(
    typeof value === 'string' && /^\d{4}-\d\d-\d\dT/.test(value) && Number.isFinite(Date.parse(value)),
  )
  return new Date(value).toISOString()
}

function retryTime(headers: Headers) {
  const after = headers.get('retry-after')
  const reset = headers.get('x-ratelimit-reset')
  // Secondary limits can apply while the primary budget is still available.
  let ms = NaN
  if (after) ms = /^\d+$/.test(after) ? Date.now() + Number(after) * 1000 : Date.parse(after)
  else if (reset && headers.get('x-ratelimit-remaining') === '0') ms = Number(reset) * 1000
  const date = new Date(ms)
  return Number.isFinite(date.getTime()) ? date.toISOString() : undefined
}

interface Page {
  data: unknown
  headers: Headers
}

// Fetch may decompress a body much larger than Content-Length. Bound the
// decoded stream before parsing any JSON, even when no length was sent.
async function readBody(response: Response, path: string, signal: AbortSignal) {
  if (!response.body) return ''
  const maxBytes = !response.ok
    ? 64 * 1024
    : path.startsWith('/git/trees/')
      ? 8 * MiB
      : path.startsWith('/git/blobs/')
        ? 2 * MiB
        : MiB
  const reader = response.body.getReader()
  const cancel = () => {
    void reader.cancel().catch(() => {})
  }
  const decoder = new TextDecoder()
  let bytes = 0
  let text = ''
  signal.addEventListener('abort', cancel, { once: true })
  try {
    while (true) {
      signal.throwIfAborted()
      const { done, value } = await reader.read()
      signal.throwIfAborted()
      if (done) return text + decoder.decode()
      bytes += value.byteLength
      if (bytes > maxBytes) {
        cancel()
        // Keep the HTTP status useful even when its error page is oversized.
        if (!response.ok) return ''
        throw new ExploreError('oversized')
      }
      text += decoder.decode(value, { stream: true })
    }
  } finally {
    signal.removeEventListener('abort', cancel)
    reader.releaseLock()
  }
}

function parseMetadata(requested: string, { data, headers }: Page): Exploration {
  const repo = record(data)
  if (repo.private === true) throw new ExploreError('forbidden')
  check(
    repo.private === false &&
      validName(repo.full_name) &&
      count(repo.id) &&
      repo.id > 0 &&
      count(repo.stargazers_count) &&
      typeof repo.fork === 'boolean' &&
      typeof repo.archived === 'boolean' &&
      typeof repo.default_branch === 'string' &&
      repo.default_branch &&
      (repo.description === null || typeof repo.description === 'string') &&
      (repo.language === null || typeof repo.language === 'string'),
  )
  const date = Date.parse(headers.get('date') ?? '')
  const parent = repo.fork && repo.parent ? record(repo.parent) : null
  return {
    requested,
    repo: repo.full_name,
    id: repo.id,
    description: repo.description,
    stars: repo.stargazers_count,
    fork: repo.fork,
    parent: parent?.private !== true && validName(parent?.full_name) ? parent.full_name : null,
    archived: repo.archived,
    language: repo.language,
    defaultBranch: repo.default_branch,
    createdAt: timestamp(repo.created_at),
    capturedAt: new Date(Number.isFinite(date) ? date : Date.now()).toISOString(),
    commits: null,
    history: 'unavailable',
    first: null,
    latest: null,
    retained: null,
    warnings: [],
  }
}

// GitHub often emits /repositories/{id} links. Extract only the page number.
// Rebuild the request ourselves so a moving branch can never change the pinned head.
function lastPage(headers: Headers, repo: Exploration, path: string, perPage: number) {
  const link = headers.get('link')?.match(/<([^>]+)>\s*;\s*rel="last"/i)?.[1]
  if (!link) return null
  check(URL.canParse(link))
  const url = new URL(link)
  const page = url.searchParams.get('page')
  check(
    url.origin === 'https://api.github.com' &&
      !url.username &&
      !url.password &&
      (url.pathname === '/repositories/' + repo.id + path ||
        url.pathname === '/repos/' + repo.repo + path) &&
      url.searchParams.get('per_page') === String(perPage) &&
      page &&
      /^[1-9]\d*$/.test(page) &&
      Number.isSafeInteger(Number(page)),
  )
  return Number(page)
}

function revision(data: unknown) {
  check(Array.isArray(data) && data.length === 1)
  const item = record(data[0])
  const commit = record(item.commit)
  const tree = record(commit.tree)
  check(
    sha(item.sha) && sha(tree.sha) && Array.isArray(item.parents) && typeof commit.message === 'string',
  )
  const snapshot: ExplorerSnapshot = {
    sha: item.sha,
    committedAt: timestamp(record(commit.committer).date),
    subject: commit.message.split(/[\r\n]/, 1)[0].slice(0, 300),
    files: null,
    bytes: null,
    tree: [],
    treePartial: true,
    readme: null,
    readmeStatus: 'unavailable',
  }
  return { snapshot, tree: tree.sha, root: item.parents.length === 0 }
}

interface ReadmeRef {
  path: string
  sha: string
  size: number | null
}

function listing(data: unknown, expected: string) {
  const result = record(data)
  check(result.sha === expected && Array.isArray(result.tree) && typeof result.truncated === 'boolean')
  const paths: string[] = []
  let files = 0
  let bytes: number | null = result.truncated ? null : 0
  let readme: ReadmeRef | null = null
  for (const entry of result.tree) {
    const file = record(entry)
    if (file.type === 'tree' || file.type === 'commit' || file.mode === '120000') continue
    check(
      file.type === 'blob' && (file.mode === '100644' || file.mode === '100755') && validPath(file.path),
    )
    if (bytes !== null) {
      bytes = count(file.size) && count(bytes + file.size) ? bytes + file.size : null
    }
    if (files < maxPaths) paths.push(file.path)
    files++
    if (
      readmeName.test(file.path) &&
      (!readme || (readme.path.includes('/') && !file.path.includes('/')))
    ) {
      check(sha(file.sha))
      readme = { path: file.path, sha: file.sha, size: count(file.size) ? file.size : null }
    }
  }
  return {
    tree: paths,
    treePartial: result.truncated || files > maxPaths,
    files: result.truncated ? null : files,
    bytes,
    readme,
  }
}

function preview(data: unknown, ref: ReadmeRef) {
  const blob = record(data)
  check(
    blob.sha === ref.sha &&
      blob.size === ref.size &&
      blob.encoding === 'base64' &&
      typeof blob.content === 'string',
  )
  let text: string
  try {
    const raw = atob(blob.content)
    check(raw.length === ref.size)
    text = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(raw, (c) => c.charCodeAt(0)))
  } catch (error) {
    if (error instanceof ExploreError) throw error
    return null
  }
  if (text.includes('\0') || text.startsWith('version https://git-lfs.github.com/spec/')) return null
  return {
    text: text.slice(0, previewLength).replace(/[\uD800-\uDBFF]$/, ''),
    truncated: text.length > previewLength,
  }
}

function retained(data: unknown, repo: Exploration) {
  check(Array.isArray(data))
  if (!data.length) return null
  // The last row should cover creation. Never relabel the oldest *returned*
  // week when pagination stops short, or infer an earlier zero balance.
  const row = record(data.at(-1))
  check(count(row.week))
  const start = row.week * 1000
  const created = Date.parse(repo.createdAt)
  if (created < start || created >= start + 7 * 86400_000) return null
  const days = row.days
  check(
    Array.isArray(days) &&
      days.length === 7 &&
      days.every(count) &&
      count(row.total) &&
      days.reduce((sum, n) => sum + n, 0) === row.total &&
      row.total <= repo.stars,
  )
  return { week: new Date(start).toISOString(), days, stars: row.total }
}

export async function exploreRepository(
  input: string,
  options: ExploreOptions = {},
): Promise<Exploration> {
  const requested = parseRepository(input)
  if (!requested) throw new ExploreError('invalid')
  const controller = new AbortController()
  const cancel = () => controller.abort(new ExploreError('cancelled'))
  if (options.signal?.aborted) throw new ExploreError('cancelled')
  options.signal?.addEventListener('abort', cancel, { once: true })
  const timer = setTimeout(
    () => controller.abort(new ExploreError('timeout')),
    options.timeoutMs ?? 45000,
  )
  let blocked: ExploreError | undefined
  let requests = 0
  let base = 'https://api.github.com/repos/' + requested
  const { signal } = controller

  async function get(path: string): Promise<Page> {
    signal.throwIfAborted()
    if (blocked) throw blocked
    if (requests >= maxExploreRequests) throw new ExploreError('budget')
    requests++
    try {
      const response = await (options.fetch ?? fetch)(base + path, {
        method: 'GET',
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'manual',
        signal,
        headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2026-03-10' },
      })
      const { headers, status } = response
      if (response.type === 'opaqueredirect' || (status >= 300 && status < 400))
        throw new ExploreError('moved')
      if (headers.get('x-ratelimit-remaining') === '0')
        blocked = new ExploreError('rate', retryTime(headers))
      const body = await readBody(response, path, signal)
      if (!response.ok) {
        if (
          status === 429 ||
          (status === 403 && (blocked || headers.has('retry-after') || /rate limit/i.test(body)))
        )
          throw new ExploreError('rate', retryTime(headers))
        if (status === 401 || status === 403) throw new ExploreError('forbidden')
        if (status === 404) throw new ExploreError(path ? 'unavailable' : 'missing')
        if (status === 409 && path.startsWith('/commits?') && /git repository is empty/i.test(body))
          return { data: [], headers }
        throw new ExploreError('unavailable')
      }
      const data: unknown = JSON.parse(body)
      signal.throwIfAborted()
      return { data, headers }
    } catch (error) {
      signal.throwIfAborted()
      if (error instanceof ExploreError) throw error
      throw new ExploreError(error instanceof SyntaxError ? 'malformed' : 'network')
    }
  }

  try {
    options.onProgress?.('metadata')
    const result = parseMetadata(requested, await get(''))
    base = 'https://api.github.com/repos/' + result.repo
    // Preserve verified evidence when a later, optional resource is missing.
    async function attempt<T>(load: () => Promise<T>): Promise<T | null> {
      try {
        return await load()
      } catch (error) {
        if (!(error instanceof ExploreError) || error.code === 'cancelled') throw error
        if (error.code === 'rate' && error.retryAt) result.retryAt = error.retryAt
        if (!result.warnings.includes(error.code)) result.warnings.push(error.code)
        if (['rate', 'network', 'timeout', 'moved', 'forbidden'].includes(error.code)) blocked = error
        return null
      }
    }

    const revisions: ReturnType<typeof revision>[] = []
    options.onProgress?.('commits')
    await attempt(async () => {
      const latest = await get(
        '/commits?' + new URLSearchParams({ sha: result.defaultBranch, per_page: '1' }),
      )
      if (Array.isArray(latest.data) && !latest.data.length) {
        result.history = 'empty'
        result.commits = 0
        return
      }
      const head = revision(latest.data)
      revisions.push(head)
      result.latest = head.snapshot
      result.history = 'partial'
      const page = lastPage(latest.headers, result, '/commits', 1)
      if (head.root && !page && !latest.headers.has('link')) {
        result.first = head.snapshot
        result.history = 'single'
        result.commits = 1
      } else if (page && page > 1 && !head.root) {
        const pinned = '/commits?sha=' + head.snapshot.sha + '&per_page=1&page='
        const last = await get(pinned + page)
        const first = revision(last.data)
        if (
          !first.root ||
          first.snapshot.sha === head.snapshot.sha ||
          first.snapshot.committedAt > head.snapshot.committedAt
        )
          return
        // GitHub can label the current page as both last and followed by another
        // page. Confirm that boundary once without ever fetching a header URL.
        const end = lastPage(last.headers, result, '/commits', 1)
        if (end !== null && end !== page) return
        if (/rel="next"/i.test(last.headers.get('link') ?? '')) {
          if (end !== page || !Number.isSafeInteger(page + 1)) return
          const after = await get(pinned + (page + 1))
          if (
            !Array.isArray(after.data) ||
            after.data.length ||
            /rel="next"/i.test(after.headers.get('link') ?? '')
          )
            return
        }
        revisions.unshift(first)
        result.first = first.snapshot
        result.history = 'root'
        result.commits = page
      }
    })

    const trees = new Map<string, ReturnType<typeof listing> | null>()
    if (revisions.length) options.onProgress?.('trees')
    for (const { tree, snapshot } of revisions) {
      if (!trees.has(tree))
        trees.set(
          tree,
          await attempt(async () =>
            listing((await get('/git/trees/' + tree + '?recursive=1')).data, tree),
          ),
        )
      const entries = trees.get(tree)
      if (!entries) continue
      snapshot.tree = entries.tree
      snapshot.treePartial = entries.treePartial
      snapshot.files = entries.files
      snapshot.bytes = entries.bytes
      if (!entries.readme && entries.files !== null) snapshot.readmeStatus = 'missing'
    }

    const texts = new Map<string, ReturnType<typeof preview>>()
    if (revisions.length) options.onProgress?.('readmes')
    for (const { tree, snapshot } of revisions) {
      const ref = trees.get(tree)?.readme
      if (!ref || ref.size === null || ref.size > MiB) continue
      if (!texts.has(ref.sha))
        texts.set(
          ref.sha,
          await attempt(async () => preview((await get('/git/blobs/' + ref.sha)).data, ref)),
        )
      const content = texts.get(ref.sha)
      if (content) {
        snapshot.readme = { path: ref.path, ...content }
        snapshot.readmeStatus = 'ok'
      }
    }

    if (result.stars > 0) {
      options.onProgress?.('stars')
      result.retained = await attempt(async () => {
        const path = '/stargazers/history?per_page=30'
        const current = await get(path)
        const page = lastPage(current.headers, result, '/stargazers/history', 30)
        if (page && page > 100) return null
        const oldest = page && page > 1 ? await get(path + '&page=' + page) : current
        return retained(oldest.data, result)
      })
    }
    if (options.signal?.aborted) throw new ExploreError('cancelled')
    return result
  } finally {
    clearTimeout(timer)
    options.signal?.removeEventListener('abort', cancel)
  }
}

const cacheKey = 'b100:explore:v1'
const maxReports = 3
const maxReportBytes = 256 * 1024
const lifetime = exploreCacheMinutes * 60_000

interface SavedReport {
  savedAt: number
  report: Exploration
}
export interface Visit {
  report: Exploration
  source: 'github' | 'cache'
  expiresAt: number | null
}

// Browser storage is untrusted. Recheck everything used as a URL, a date or a
// number, and reject incomplete reports instead of promoting a partial result.
function completeSnapshot(s: ExplorerSnapshot | null): s is ExplorerSnapshot {
  if (
    !s ||
    !sha(s.sha) ||
    timestamp(s.committedAt) !== s.committedAt ||
    typeof s.subject !== 'string' ||
    s.subject.length > 300 ||
    !count(s.files) ||
    !count(s.bytes) ||
    !Array.isArray(s.tree) ||
    !s.tree.every(validPath) ||
    s.tree.length !== Math.min(s.files, maxPaths) ||
    s.treePartial !== s.files > maxPaths
  )
    return false
  if (!s.readme) return s.readme === null && ['missing', 'unavailable'].includes(s.readmeStatus)
  const { path, text, truncated } = s.readme
  return (
    s.readmeStatus === 'ok' &&
    validPath(path) &&
    readmeName.test(path) &&
    (s.treePartial || s.tree.includes(path)) &&
    typeof truncated === 'boolean' &&
    typeof text === 'string' &&
    text.length <= previewLength &&
    text.isWellFormed() &&
    !text.includes('\0')
  )
}

function cacheable(entry: SavedReport, now: number) {
  try {
    const { savedAt, report: r } = entry
    if (
      !count(savedAt) ||
      now < savedAt ||
      now - savedAt >= lifetime ||
      !validName(r.requested) ||
      !validName(r.repo) ||
      r.requested.toLowerCase() !== r.repo.toLowerCase() ||
      !count(r.id) ||
      !r.id ||
      !count(r.stars) ||
      !count(r.commits) ||
      !Array.isArray(r.warnings) ||
      r.warnings.length ||
      typeof r.defaultBranch !== 'string' ||
      !r.defaultBranch ||
      typeof r.fork !== 'boolean' ||
      typeof r.archived !== 'boolean' ||
      !(r.parent === null || validName(r.parent)) ||
      !(r.description === null || typeof r.description === 'string') ||
      !(r.language === null || typeof r.language === 'string') ||
      timestamp(r.createdAt) !== r.createdAt ||
      timestamp(r.capturedAt) !== r.capturedAt
    )
      return false
    if (r.retained !== null) {
      const { week, days, stars } = r.retained
      if (
        timestamp(week) !== week ||
        !retained([{ week: Date.parse(week) / 1000, days, total: stars }], r)
      )
        return false
    }
    if (r.history === 'empty') {
      if (r.commits || r.first !== null || r.latest !== null) return false
    } else {
      if (!completeSnapshot(r.first) || !completeSnapshot(r.latest)) return false
      if (r.history === 'single') {
        if (r.commits !== 1 || r.first.sha !== r.latest.sha) return false
      } else if (
        r.history !== 'root' ||
        r.commits < 2 ||
        r.first.sha === r.latest.sha ||
        r.first.committedAt > r.latest.committedAt
      )
        return false
    }
    const json = JSON.stringify(entry)
    if (json.length > maxReportBytes || new TextEncoder().encode(json).length > maxReportBytes)
      return false
    // A public README or commit message can still include a credential.
    return !/(?:gh[pousr]_|github_pat_|AKIA[A-Z0-9]{16}|sk-[\w-]{30,}|-----BEGIN [^"\n]*PRIVATE KEY|https?:\/\/[^/\s:@"]+:[^/\s@"]+@|(?:token|password|api[_-]?key|secret|authorization|signature)\s*[:=])/i.test(
      json,
    )
  } catch {
    return false
  }
}

/** The caller creates one lookup function per page. No storage access or
 * external request happens until the visitor explicitly asks for a report. */
export function createExploreSession(
  storage: () => Pick<Storage, 'getItem' | 'setItem'> = () => window.sessionStorage,
) {
  let memory: SavedReport[] = []
  let memoryOnly = false
  function save(rows: SavedReport[]) {
    memory = rows.slice(0, maxReports)
    if (memoryOnly) return
    try {
      storage().setItem(cacheKey, JSON.stringify(memory))
    } catch {
      memoryOnly = true
    }
  }
  function load() {
    let rows = memory
    if (!memoryOnly) {
      try {
        const raw = storage().getItem(cacheKey)
        rows = raw && raw.length <= maxReports * (maxReportBytes + 1) + 2 ? JSON.parse(raw) : []
      } catch (error) {
        if (error instanceof SyntaxError) rows = []
        else memoryOnly = true
      }
    }
    if (!Array.isArray(rows) || rows.length > maxReports) return []
    const now = Date.now()
    const safe = rows.filter((row) => cacheable(row, now))
    if (safe.length !== rows.length) save(safe)
    return safe
  }
  return async function lookup(
    input: string,
    options: ExploreOptions & { refresh?: boolean } = {},
  ): Promise<Visit> {
    const key = parseRepository(input)?.toLowerCase()
    if (!key) throw new ExploreError('invalid')
    if (options.signal?.aborted) throw new ExploreError('cancelled')
    const other = (row: SavedReport) => row.report.repo.toLowerCase() !== key
    const saved = load()
    const hit = saved.find((row) => !other(row))
    if (hit && !options.refresh)
      return { report: hit.report, source: 'cache', expiresAt: hit.savedAt + lifetime }
    // A cancelled or rate-limited refresh must not evict a good capture.
    // Purge a cached report if GitHub no longer exposes this public address.
    const report = await exploreRepository(input, options).catch((error) => {
      if (hit && error instanceof ExploreError && ['forbidden', 'missing', 'moved'].includes(error.code))
        save(load().filter(other))
      throw error
    })
    if (options.signal?.aborted) throw new ExploreError('cancelled')
    const savedAt = Date.now()
    const entry = { savedAt, report }
    const reuse = cacheable(entry, savedAt)
    if (reuse) save([entry, ...load().filter(other)])
    else if (hit && report.id !== hit.report.id) save(load().filter(other))
    return { report, source: 'github', expiresAt: reuse ? savedAt + lifetime : null }
  }
}
