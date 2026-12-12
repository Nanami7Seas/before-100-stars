import type { APIRoute } from 'astro'
import { entries, exhibit } from '../../lib/collection'
import { languages, pathTo, projectPath, github } from '../../lib/paths'
import { overviewPoster, projectPosters } from '../../lib/poster'
import { publication } from '../../lib/publication'
import type { Lang } from '../../lib/schema'

export const getStaticPaths = () =>
  languages.flatMap((lang) =>
    ['museum', 'explore', ...entries.map((x) => x.slug)].map((name) => ({
      params: { id: lang + '-' + name },
      props: { lang, name },
    })),
  )
export const GET: APIRoute = async ({ props, site }) => {
  const { lang, name } = props as { lang: Lang; name: string }
  const entry = entries.find((e) => e.slug === name)
  const poster = entry ? projectPosters(lang, exhibit(entry)).main : overviewPoster(lang, name)
  const path = entry ? projectPath(lang, entry.slug) : pathTo(lang, name === 'museum' ? '' : name + '/')
  const source = site
    ? new URL(path, site).href
    : entry
      ? github(entry.repo)
      : 'Before 100 Stars / ' + name
  const image = await publication(poster, source)
  return new Response(new Uint8Array(image), { headers: { 'Content-Type': 'image/png' } })
}
