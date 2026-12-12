import { readFileSync } from 'node:fs'
import { collection } from '../../lib/collection'
import type { APIRoute } from 'astro'

export function getStaticPaths() {
  const keys = new Set(
    collection().flatMap((x) => x.git.snapshots.filter((s) => s.treePartial).map((s) => s.sha)),
  )
  return Array.from(keys, (sha) => ({ params: { sha } }))
}

export const GET: APIRoute = ({ params }) => {
  if (!params.sha || !/^[0-9a-f]{40}$/.test(params.sha)) return new Response(null, { status: 404 })
  return new Response(readFileSync(`data/trees/${params.sha}.json`, 'utf8'), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
}
