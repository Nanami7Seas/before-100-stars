import type { APIRoute } from 'astro'
import { readFileSync, realpathSync } from 'node:fs'
import { findPackageJSON } from 'node:module'
import { resolve, dirname, join } from 'node:path'

const packages = [
  'astro',
  '@astrojs/preact',
  ['@astrojs/preact', '@astrojs/preact-renderer'],
  ['@astrojs/preact', '@astrojs/preact-renderer', '@preact/signals'],
  ['@astrojs/preact', '@astrojs/preact-renderer', '@preact/signals', '@preact/signals-core'],
  ['astro', 'vite'],
  'preact',
  'marked',
  'lucide-preact',
  '@fontsource-variable/dm-sans',
  '@fontsource-variable/newsreader',
  '@fontsource-variable/noto-sans-sc',
  '@fontsource/ibm-plex-mono',
  '@fontsource/silkscreen',
]
export const GET: APIRoute = () => {
  const blocks = [
    'Before 100 Stars\n\n' + readFileSync('LICENSE', 'utf8'),
    'Third-party historical material remains subject to the terms of its respective authors. Consult Sources in each exhibit for version-specific notices and original files.',
    ...packages.map((chain) => {
      // Follow the actual pnpm dependency edges, including packages that
      // do not export their package.json. No store paths enter the output.
      let manifest = resolve('package.json')
      for (const dep of [chain].flat()) {
        const path = findPackageJSON(dep, manifest)
        if (!path) throw new Error('Cannot resolve notice for ' + dep)
        manifest = realpathSync(path)
      }
      const { name, version } = JSON.parse(readFileSync(manifest, 'utf8'))
      const file = name === 'vite' ? 'LICENSE.md' : 'LICENSE'
      const text = readFileSync(join(dirname(manifest), file), 'utf8')
      const license = name === 'vite' ? text.split('# Licenses of bundled dependencies')[0] : text
      return name + ' ' + version + '\n\n' + license.trim()
    }),
  ]
  return new Response(blocks.join('\n\n========================================\n\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
}
