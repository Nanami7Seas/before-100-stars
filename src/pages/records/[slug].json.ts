import type { APIRoute } from 'astro'
import { entries, exhibit } from '../../lib/collection'
import type { Entry } from '../../lib/schema'

export const getStaticPaths = () =>
  entries.map((entry) => ({ params: { slug: entry.slug }, props: { entry } }))
export const GET: APIRoute = ({ props }) => {
  const record = exhibit(props.entry as Entry)
  return Response.json(record)
}
