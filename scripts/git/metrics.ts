import { parse as parseToml } from 'smol-toml'
import type { Artifact, GitSnapshot } from '../../src/lib/schema.ts'
import type { FileRef } from './history.ts'

export const maxBlobBytes = 1024 * 1024

const extensions: Record<string, string> = {
  js: 'JavaScript',
  jsx: 'JavaScript',
  cjs: 'JavaScript',
  mjs: 'JavaScript',
  ts: 'TypeScript',
  tsx: 'TypeScript',
  cts: 'TypeScript',
  mts: 'TypeScript',
  vue: 'Vue',
  svelte: 'Svelte',
  coffee: 'CoffeeScript',
  astro: 'Astro',
  rs: 'Rust',
  go: 'Go',
  py: 'Python',
  rb: 'Ruby',
  c: 'C',
  h: 'C',
  cc: 'C++',
  cxx: 'C++',
  cpp: 'C++',
  hpp: 'C++',
  cs: 'C#',
  java: 'Java',
  kt: 'Kotlin',
  lua: 'Lua',
  php: 'PHP',
  swift: 'Swift',
  zig: 'Zig',
  sh: 'Shell',
  bash: 'Shell',
  zsh: 'Shell',
  m: 'Objective-C',
  mm: 'Objective-C++',
}

const excludedDir =
  /^(?:\..*|node_modules|vendor(?:ed)?|third[-_]?party|(?:go)?deps|externals?|dist|compiled|build|out|target|coverage|generated|__generated__|docs?|examples?|demos?|samples?|playgrounds?|bench(?:es|marks?)?|(?:integration[-_]?|unit[-_]?)?tests?|testing|e2e|test[-_]?(?:data|sources|cases?|fixtures?)|specs?|fixtures?|__tests__|__fixtures__|__mocks__|__snapshots__)$/i
const excludedFile =
  /(?:^|[._-])(?:tests?|testing|spec|bench|min|bundle|generated|gen)(?:[._-]|$)|\.d\.[cm]?ts$|\.pb\.go$/i

// Reviewed exceptions to the directory rules. These are vendored sources
// or generated outputs outside the usual vendor/build directories.
const nonSource: Record<string, RegExp> = {
  deno: /^(?:url\.js$|ext\/node\/ops\/llhttp\/c\/)/,
  electron: /^(?:chrome|chromium_src)\//,
  'express-yui': /^apidocs\//,
  excalidraw: /^packages\/excalidraw\/subset\/woff2\/woff2-bindings\.ts$/,
  grafana:
    /^(?:src\/app\/panels\/text\/lib\/showdown|packages\/grafana-data\/src\/datetime\/luxon_moment_compat\/luxon)\.js$/,
  hugo: /^(?:livereload\/livereload\.js$|tpl\/internal\/go_templates\/(?!.*\/hugo_template\.go$))/,
  lazygit: /^pkg\/gocui\//,
  mistral: /^(?:api-ref\/|mistral\/openstack\/common\/|tools\/cookiecutter-mistral-custom\/)/,
  ollama:
    /^(?:llama\/[^/]*\.(?:h|m|c|cpp)$|llm\/ext_server\/(?:json\.hpp|httplib\.h)$|app\/webview\/webview\.h$|mlx\/include\/)/,
  svelte: /^(?:site\/content\/|compiler\/validate\/js\/utils\/FuzzySet\.js$)/,
  typescript: /^bin\/(?:services|tc)\.js$/,
  'vscode-plugin': /^(?:client\/)?example_project\//,
}

export function sourceCandidate(slug: string, path: string) {
  if (Object.hasOwn(nonSource, slug) && nonSource[slug].test(path)) return false
  return Boolean(sourceLanguage(path) || extensionlessScript(path))
}

export function extensionlessScript(path: string) {
  return /^(?:fzf|install|bin\/[\w-]+)$/.test(path)
}

export function scriptLanguage(text: string) {
  const shebang = /^#!\s*(?:\S*\/)?(?:env\s+)?(node|ruby|python3?|bash|sh|zsh)(?:\s|$)/.exec(text)
  if (!shebang) return undefined
  // Early fzf launches its own Ruby section from a shell preamble.
  if (/^exec .*\bruby -x .*[\r\n]+#!ruby\b/m.test(text.slice(0, 2048))) return 'Ruby'
  if (shebang[1] === 'node') return 'JavaScript'
  if (shebang[1] === 'ruby') return 'Ruby'
  if (shebang[1].startsWith('python')) return 'Python'
  return 'Shell'
}

export function sourceLanguage(path: string) {
  const parts = path.split('/')
  const name = parts.pop()!
  const ext = /\.([a-z]+)$/i.exec(name)?.[1]?.toLowerCase()
  if (
    !ext ||
    !Object.hasOwn(extensions, ext) ||
    excludedFile.test(name) ||
    // Next.js keeps the handwritten compiler in src/build.
    parts.some((p, i) => excludedDir.test(p) && !(p === 'build' && parts[i - 1] === 'src'))
  ) {
    return undefined
  }
  return extensions[ext]
}

export function decodeText(data: Buffer) {
  if (data.length > maxBlobBytes || data.includes(0)) return undefined
  try {
    // Keep a leading BOM as part of the evidence, including for raw blob checks.
    const value = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data)
    if (!value.startsWith('version https://git-lfs.github.com/spec/')) return value
  } catch {
    // Invalid UTF-8 is not counted as text.
  }
}

export function sourceLines(text: string) {
  if (
    /^\s*(?:\/\/|\/\*|\*|#).*?(?:@generated\b|auto[- ]?generated\b|generated (?:by|from)\b|generated .{0,100}do not edit\b)/im.test(
      text.slice(0, 1024),
    )
  ) {
    return undefined
  }
  return text.split(/\r\n?|\n/).reduce((n, line) => n + Number(Boolean(line.trim())), 0)
}

export function displayTree(paths: string[]): Pick<GitSnapshot, 'tree' | 'treePartial'> {
  if (paths.length <= 3000) return { tree: paths }
  const roots = paths.map((p) => (p.includes('/') ? p.slice(0, p.indexOf('/') + 1) : p))
  return { tree: Array.from(new Set(roots)), treePartial: true }
}

// Old badges can contain access tokens. Scrub before clipping an excerpt,
// so even a credential that straddles the byte boundary is suppressed.
// Keep invitation origins visible and hide codes, including public names.
export function redact(input: string) {
  return input
    .replace(
      /(\b(?:discord\.gg|discord(?:app)?\.com\/(?:api\/(?:v\d+\/)?)?invites?|slack\.com\/(?:t\/[\w.-]+\/)?shared[-_]invite)\/)[^\s[\]<>"'()\x60]+/gi,
      '$1[redacted]',
    )
    .replace(
      /((?:[?&]|&amp;)(?:[a-z0-9_-]*token|api[_-]?key|password|secret|signature|sig)=)[^\s&#<>"')]+/gi,
      '$1[redacted]',
    )
    .replace(/(https?:\/\/)[^/\s:@]+:[^/\s@]+@/gi, '$1[redacted]@')
    .replace(
      /\b(?:gh[pousr]_[a-z0-9]{30,}|github_pat_[a-z0-9_]{20,}|AKIA[A-Z0-9]{16}|sk-[a-z0-9_-]{30,})\b/gi,
      '[redacted]',
    )
}

export function artifact(
  ref: FileRef,
  bytes: number,
  text: string | undefined,
  limit: number,
  stopBefore?: RegExp,
): Artifact {
  const item: Artifact = { ...ref, bytes }
  if (text === undefined) return item
  const safe = redact(text)
  const boundary = stopBefore ? safe.search(stopBefore) : -1
  const reviewed = boundary < 0 ? safe : safe.slice(0, boundary)
  const utf8 = Buffer.from(reviewed)
  let excerpt = reviewed
  if (utf8.length > limit) {
    const partial = new TextDecoder('utf-8', { ignoreBOM: true }).decode(utf8.subarray(0, limit), {
      stream: true,
    })
    const end = partial.lastIndexOf('\n')
    excerpt = end > partial.length * 0.6 ? partial.slice(0, end + 1) : partial
  }
  // A match beyond the displayed prefix changes no bytes in the exhibit.
  if (!text.startsWith(excerpt)) item.redacted = true
  item.text = excerpt
  if (excerpt.length < safe.length) item.truncated = true
  return item
}

type Manifest = NonNullable<GitSnapshot['manifest']>

function isTable(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function goModule(path: string, text: string): Manifest {
  const name = /^module\s+([^\s]+)/m.exec(text)?.[1]
  if (!name) return { path }
  let block = false
  let dependencies = 0
  for (const row of text.split(/\r?\n/)) {
    const [raw, comment] = row.split('//', 2)
    const line = raw.trim()
    if (!line) continue
    if (!block && /^require\s+\($/.test(line)) block = true
    else if (block && line === ')') block = false
    else if (block || /^require\s/.test(line)) {
      const spec = block ? line : line.replace(/^require\s+/, '')
      if (!/^\S+\s+v\S+$/.test(spec)) return { path, name }
      if (!/^\s*indirect\b/.test(comment ?? '')) dependencies++
    }
  }
  return block ? { path, name } : { path, name, dependencies }
}

export function parseManifest(path: string, text: string): Manifest {
  if (path.endsWith('go.mod')) return goModule(path, text)
  const result: Manifest = { path }
  try {
    const content = text.replace(/^\uFEFF/, '')
    const json = path.endsWith('package.json')
    const cargo = path.endsWith('Cargo.toml')
    const data: unknown = json ? JSON.parse(content) : parseToml(content)
    if (!isTable(data)) return result
    const fields = json ? data : cargo ? data.package : data.project
    if (!isTable(fields)) return result
    for (const key of ['name', 'version', 'description'] as const) {
      const value = fields[key]
      if (typeof value === 'string' && value.length <= 500) result[key] = redact(value)
    }
    const deps = cargo ? data.dependencies : fields.dependencies
    if (json || cargo) {
      if (isTable(deps)) result.dependencies = Object.keys(deps).length
      if (deps === undefined && result.name) result.dependencies = 0
    } else if (Array.isArray(deps) && deps.every((x) => typeof x === 'string')) {
      result.dependencies = deps.length
    }
  } catch {
    // Preserve the manifest link even if a historical syntax is unsupported.
  }
  return result
}
