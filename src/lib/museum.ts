import type {
  CurrentRecord,
  Entry,
  GitArchive,
  GitSnapshot,
  Lang,
  StarArchive,
  Story,
} from './schema.ts'
import { categories, common, countStars, local } from './words.ts'
import { viewFile } from './paths.ts'

export interface Exhibit extends Entry {
  git: GitArchive
  stars: StarArchive
  current: CurrentRecord
  article: Story
}

export function findSnapshot(git: GitArchive, id: string): GitSnapshot {
  const snapshot = git.snapshots.find((row) => row.id === id)
  if (!snapshot) throw new Error(`Missing ${id} snapshot for ${git.repo}`)
  return snapshot
}

export function observation(stars: StarArchive, id: string) {
  if (id === 'early') return stars
  if (!id.startsWith('later')) return undefined
  return stars.later?.[Number(id.slice(5)) - 1]
}

export function stageTitle(lang: Lang, project: Exhibit, snapshot: GitSnapshot) {
  if (snapshot.tag) return snapshot.tag
  if (snapshot.id === 'first' || snapshot.id === 'early' || snapshot.id === 'now')
    return common[snapshot.id][lang]
  const record = observation(project.stars, snapshot.id)
  if (record) return countStars(lang, record.stars)
  return snapshot.sha.slice(0, 7)
}

export function reference(project: Exhibit, lang: Lang, key: string) {
  if (key === 'early' || key === 'latest') {
    const snapshot = findSnapshot(project.git, key === 'early' ? 'early' : 'now')
    return {
      title: local(lang)('Repository at ', '仓库快照 ') + snapshot.sha.slice(0, 7),
      url: viewFile(project.repo, snapshot.sha),
    }
  }
  return project.article.sources[key]
}

export function langs(snapshot: GitSnapshot) {
  return Object.keys(snapshot.languages).sort((a, b) => snapshot.languages[b] - snapshot.languages[a])
}

export interface CatalogItem extends Entry {
  id: number
  firstParentRoot: string
  no: number
  then: number
  now: number
  at: string
  captured: string
  hook: string
  languages: string[]
  aliases: string[]
}

export function card(lang: Lang, x: Exhibit, index: number): CatalogItem {
  const { slug, name, repo, category, stars, current, article, git } = x
  return {
    slug,
    name,
    repo,
    category,
    matchedTo: x.matchedTo,
    id: current.id,
    firstParentRoot: findSnapshot(git, 'first').sha,
    no: index + 1,
    then: stars.stars,
    now: current.stars,
    at: stars.at,
    captured: current.capturedAt,
    hook: article.hook[lang],
    aliases: stars.growth.aliases,
    languages: langs(findSnapshot(git, 'early')),
  }
}

export const sortKeys = ['curated', 'stars', 'fewest', 'oldest', 'newest', 'name'] as const
export type SortKey = (typeof sortKeys)[number]
export const emptySearch = { q: '', category: '', code: '', year: '', sort: 'curated' as SortKey }
export type Search = typeof emptySearch

export function readSearch(url: URL, items: CatalogItem[]): Search {
  const params = url.searchParams
  const category = params.get('category') || ''
  const code = params.get('language') || ''
  const year = params.get('year') || ''
  const sort = params.get('sort') as SortKey
  return {
    q: (params.get('q') || '').slice(0, 120),
    category:
      Object.hasOwn(categories, category) || (category === 'peers' && items.some((x) => x.matchedTo))
        ? category
        : '',
    code: items.some((item) => item.languages.includes(code)) ? code : '',
    year: items.some((item) => item.at.slice(0, 4) === year) ? year : '',
    sort: sortKeys.includes(sort) ? sort : 'curated',
  }
}

export function selectItems(items: CatalogItem[], { q, category, code, year, sort }: Search) {
  const terms = q.trim().toLowerCase().split(/\s+/)
  const out = items.filter((x) => {
    if (category === 'peers' ? !x.matchedTo : category && x.category !== category) return false
    if (code && !x.languages.includes(code)) return false
    if (year && !x.at.startsWith(year)) return false
    const haystack = [
      x.slug,
      x.name,
      x.repo,
      ...x.aliases,
      x.hook,
      x.at.slice(0, 4),
      ...x.languages,
      ...Object.values(categories[x.category]),
    ]
      .join(' ')
      .toLowerCase()
    return terms.every((term) => haystack.includes(term))
  })
  if (sort === 'stars') out.sort((a, b) => b.now - a.now)
  if (sort === 'fewest') out.sort((a, b) => a.then - b.then)
  if (sort === 'oldest') out.sort((a, b) => a.at.localeCompare(b.at))
  if (sort === 'newest') out.sort((a, b) => b.at.localeCompare(a.at))
  if (sort === 'name') out.sort((a, b) => a.name.localeCompare(b.name, 'en'))
  return out
}
