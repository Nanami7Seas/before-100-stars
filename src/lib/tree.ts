export interface TreeEntry {
  label: string
  path: string
  directory: boolean
  count?: number
}

export const scopes = ['left', 'both', 'right'] as const
export type PathScope = (typeof scopes)[number]
export const isPathScope = (scope: string | null): scope is PathScope =>
  scopes.some((key) => scope === key)

// Path equality is case-sensitive. No inference about contents or renames.
export function pathsInScope(left: string[], right: string[], scope: PathScope) {
  const [source, other] = scope === 'right' ? [right, left] : [left, right]
  const index = new Set(other)
  return source.filter((path) => index.has(path) === (scope === 'both'))
}

export const pairKey = (a: string, b: string) => [a, b].sort().join(':')

// Large trees stay flat in storage. Materialize only the current directory.
export function directory(paths: string[], prefix = '', query = '', complete = true) {
  const files: TreeEntry[] = []
  const dirs = new Map<string, TreeEntry>()
  const needle = query.trim().toLowerCase()
  for (const path of paths) {
    if (!path.startsWith(prefix)) continue
    const relative = path.slice(prefix.length)
    const slash = relative.indexOf('/')
    if (needle && !relative.toLowerCase().includes(needle)) continue
    if (slash === -1 || (needle && !path.endsWith('/'))) {
      files.push({ label: relative, path, directory: false })
      continue
    }
    const label = relative.slice(0, slash)
    const dir = dirs.get(label) ?? { label, path: prefix + label + '/', directory: true }
    if (complete) dir.count = (dir.count ?? 0) + 1
    dirs.set(label, dir)
  }
  return [...dirs.values(), ...files]
}

export const directoryLink = (repo: string, sha: string, path: string) =>
  `https://github.com/${repo}/tree/${sha}/${path.split('/').map(encodeURIComponent).join('/')}`
