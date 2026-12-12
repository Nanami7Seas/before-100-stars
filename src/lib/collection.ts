import { readFileSync } from 'node:fs'
import type { Entry } from './schema.ts'
import type { Exhibit } from './museum.ts'
import { pairKey, pathsInScope } from './tree.ts'

const read = (file: string) => JSON.parse(readFileSync(`data/${file}.json`, 'utf8'))

export const entries: Entry[] = read('collection')

// Build-time only. The home page needs only the exhibit summaries.
export function exhibit(entry: Entry): Exhibit {
  return {
    ...entry,
    git: read('git/' + entry.slug),
    stars: read('stars/' + entry.slug),
    current: read('current/' + entry.slug),
    article: read('stories/' + entry.slug),
  }
}

export const collection = () => entries.map(exhibit)

// Send one integer per pair. Large path lists remain on the host until opened.
export function sharedPathCounts({ git }: Exhibit) {
  const counts: Record<string, number> = {}
  const lists = git.snapshots.map((s) => ({
    id: s.id,
    files: s.treePartial ? (read('trees/' + s.sha) as string[]) : s.tree,
  }))
  for (const [i, a] of lists.entries())
    for (const b of lists.slice(i + 1))
      counts[pairKey(a.id, b.id)] = pathsInScope(a.files, b.files, 'both').length
  return counts
}
