import type { Lang } from './schema.ts'

export const base = (import.meta.env?.BASE_URL || '/').replace(/\/?$/, '/')
export const pathTo = (lang: Lang, page = '') => base + (lang === 'zh' ? 'zh/' : '') + page
export const projectPath = (lang: Lang, slug: string) => pathTo(lang, `project/${slug}/`)
export const languages = ['en', 'zh'] as const
export const languagePages = () =>
  languages.map((lang) => ({
    params: { lang: lang === 'en' ? undefined : lang },
    props: { lang },
  }))

export const github = (repo: string) => 'https://github.com/' + repo
export const viewFile = (repo: string, sha: string, path?: string) =>
  `${github(repo)}/${path ? 'blob' : 'tree'}/${sha}` +
  (path ? '/' + path.split('/').map(encodeURIComponent).join('/') : '')

export const commitLink = (repo: string, sha: string) => `${github(repo)}/commit/${sha}`

export function queryUrl(changes: Record<string, string | undefined>, source: string) {
  const url = new URL(source)
  for (const [key, value] of Object.entries(changes)) {
    if (value) url.searchParams.set(key, value)
    else url.searchParams.delete(key)
  }
  return url
}
