import { readFileSync, writeFileSync } from 'node:fs'

export function demoRoot(input: string) {
  const url = new URL(input)
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.href.includes('?') ||
    url.href.includes('#') ||
    !/^[\w.-]+$/.test(url.hostname) ||
    !/^\/[A-Za-z0-9_./~-]*$/.test(url.pathname)
  )
    throw new Error('Use an HTTPS site root with an optional simple path')
  return url.href.replace(/\/?$/, '/')
}

export function demoLinks(text: string, site: string, zh: boolean) {
  const start = '<!-- demo:start -->'
  const stop = '<!-- demo:end -->'
  const from = text.indexOf(start)
  const to = text.indexOf(stop)
  if (from < 0 || to < from || text.lastIndexOf(start) !== from || text.lastIndexOf(stop) !== to)
    throw new Error('Expected one demo block')
  const url = demoRoot(site) + (zh ? 'zh/' : '')
  const links = zh
    ? `[在线体验](${url}) · [一颗星的 React](${url}project/react/) · [探索公开仓库](${url}explore/) · [本地运行](#本地运行)`
    : `[Live demo](${url}) · [React at one star](${url}project/react/) · [Explore your repo](${url}explore/) · [Run locally](#run-it)`
  return text.slice(0, from + start.length) + '\n' + links + '\n' + text.slice(to)
}

if (import.meta.main) {
  const site = process.argv[2] || process.env.SITE_URL
  if (!site)
    throw new Error('Supply the HTTPS URL of the deployed museum with pnpm demo:link or SITE_URL')
  const docs = ['README.md', 'README.zh-CN.md'].map((filename, i) => ({
    filename,
    updated: demoLinks(readFileSync(filename, 'utf8'), site, i === 1),
  }))
  for (const { filename, updated } of docs) writeFileSync(filename, updated)
  console.log('Updated both README demo links locally. Verify the live site before sharing.')
}
