import { defineConfig } from 'astro/config'
import preact from '@astrojs/preact'
import sitemap from '@astrojs/sitemap'

const site = process.env.SITE_URL ? new URL(process.env.SITE_URL) : undefined
const repo = process.env.REPOSITORY_URL?.replace(/\/$/, '') || ''
if (
  site &&
  (!['https:', 'http:'].includes(site.protocol) ||
    site.search ||
    site.hash ||
    site.username ||
    site.password)
) {
  throw new Error('SITE_URL must be a public HTTP(S) origin with an optional base path.')
}
if (repo && !/^https:\/\/github\.com\/[\w-]+\/[\w.-]+$/.test(repo)) {
  throw new Error('REPOSITORY_URL must identify a GitHub repository.')
}

export default defineConfig({
  site: site?.origin,
  base: site?.pathname || '/',
  output: 'static',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  integrations: [preact(), ...(site ? [sitemap()] : [])],
  vite: {
    define: {
      'import.meta.env.REPOSITORY_URL': JSON.stringify(repo),
    },
  },
})
