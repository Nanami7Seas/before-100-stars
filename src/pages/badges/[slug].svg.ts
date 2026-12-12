import type { APIRoute } from 'astro'
import { entries, exhibit } from '../../lib/collection'
import { badge } from '../../lib/badge'
import type { Entry } from '../../lib/schema'

export const getStaticPaths = () =>
  entries.map((entry) => ({ params: { slug: entry.slug }, props: { entry } }))
export const GET: APIRoute = ({ props }) =>
  new Response(badge(exhibit(props.entry as Entry)), {
    headers: { 'Content-Type': 'image/svg+xml; charset=utf-8' },
  })
