import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { entries } from '../src/lib/collection.ts'
import { isSlug } from '../src/lib/schema.ts'
import { targets } from './stars/targets.ts'

export function preparation(slug: string, exists: (file: string) => boolean = existsSync) {
  if (!isSlug(slug) || !entries.some((x) => x.slug === slug) || !Object.hasOwn(targets, slug))
    throw new Error('Add the slug to data/collection.json and scripts/stars/targets.ts first.')
  // New candidates write only missing records. Already collected evidence is compared in place.
  return [
    [
      '--use-env-proxy',
      'scripts/stars/collect.ts',
      slug,
      ...(exists('data/stars/' + slug + '.json') ? [] : ['--write']),
    ],
    ['--use-env-proxy', 'scripts/current.ts', '--slug', slug, '--missing'],
    [
      'scripts/git/collect.ts',
      '--slug',
      slug,
      ...(exists('data/git/' + slug + '.json') ? ['--check'] : []),
    ],
  ]
}

if (import.meta.main) {
  const slug = process.argv[2]
  if (!slug || process.argv.length !== 3) throw new Error('Usage: pnpm data:prepare SLUG')
  for (const args of preparation(slug)) {
    const result = spawnSync(process.execPath, args, { stdio: 'inherit', windowsHide: true })
    if (result.error) throw result.error
    if (result.status !== 0) process.exit(result.status ?? 1)
  }
  console.log(
    `Review data/git/${slug}.json, check licenses, and curate data/stories/${slug}.json. See CONTRIBUTING.md.`,
  )
}
