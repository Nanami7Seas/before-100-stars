/** Raw evidence is kept separate from the editorial layer. Times are ISO 8601 UTC. */
export type Lang = 'en' | 'zh'
export type Copy = Record<Lang, string>
export type Category = 'web' | 'tools' | 'infra' | 'cli' | 'apps' | 'ai'

export function isSlug(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value)
}

export interface Entry {
  slug: string
  name: string
  repo: string
  category: Category
  matchedTo?: string
}

export interface GrowthRecord {
  aliases: string[]
  through: string
  first: string | null
  next30: number[]
  /** Whether the complete 30-day window passes the archive coverage check. */
  eligible: boolean
  monthly: [string, number][]
  milestones: [number, string][]
  query: string
}

export interface StarObservation {
  repoId: number
  repo: string
  at: string
  sha: string
  stars: number
  description: string | null
  branch: string
  event: 'PushEvent' | 'PullRequestEvent'
  eventId: string | null
  pr: number | null
  archive: string
  line: number
  sha256: string
  field: 'repository.stargazers' | 'payload.pull_request.base.repo.stargazers_count'
}

export interface StarArchive extends StarObservation {
  later?: StarObservation[]
  growth: GrowthRecord
}

export interface Artifact {
  path: string
  blob: string
  bytes: number
  text?: string
  truncated?: boolean
  redacted?: boolean
}

export interface GitSnapshot {
  id: string
  tag?: string
  sha: string
  committedAt: string
  subject: string
  files: number
  tree: string[]
  treePartial?: boolean
  lines: number
  sourceFiles: number
  languages: Record<string, number>
  contributors: number
  commits: number
  manifest?: {
    path: string
    name?: string
    version?: string
    description?: string
    dependencies?: number
  }
  readme?: Artifact
  code?: Artifact
  license?: { path: string; notice: string }
}

export interface GitArchive {
  repo: string
  defaultBranch: string
  capturedAt: string
  separateHistory?: boolean
  snapshots: GitSnapshot[]
  notices: Record<string, string>
}

export interface CurrentRecord {
  id: number
  repo: string
  description: string | null
  stars: number
  fork: boolean
  archived: boolean
  createdAt: string
  capturedAt: string
}

export interface Story {
  slug: string
  hook: Copy
  headline: Copy
  story: { text: Copy; source: string }[]
  events: { date: string; text: Copy; source: string }[]
  then: Copy[]
  thenSource: string
  now: Copy[]
  nowSource: string
  note: Copy
  sources: Record<string, { title: string; url: string }>
}
