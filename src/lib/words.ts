import type { Category, Copy, Lang } from './schema.ts'

export const categories: Record<Category, Copy> = {
  web: { en: 'Web', zh: 'Web 开发' },
  tools: { en: 'Dev tools', zh: '开发工具' },
  cli: { en: 'CLI', zh: '命令行' },
  infra: { en: 'Infrastructure', zh: '基础设施' },
  ai: { en: 'AI & ML', zh: '人工智能' },
  apps: { en: 'Apps', zh: '应用' },
}

export const common = {
  museum: { en: 'Museum', zh: '博物馆' },
  explore: { en: 'Explore a repo', zh: '探索仓库' },
  methodology: { en: 'Methodology', zh: '研究方法' },
  random: { en: 'Surprise me', zh: '随机探索' },
  share: { en: 'Share', zh: '分享' },
  open: { en: 'Open time machine', zh: '开启时间机器' },
  sources: { en: 'Sources', zh: '资料来源' },
  files: { en: 'Files', zh: '文件' },
  lines: { en: 'Source lines', zh: '源码行' },
  contributors: { en: 'Author IDs', zh: '作者标识' },
  dependencies: { en: 'Dependencies', zh: '直接依赖' },
  commits: { en: 'Commits', zh: '提交' },
  first: { en: 'First commit', zh: '首次提交' },
  early: { en: 'Before 100', zh: '百星之前' },
  now: { en: 'Latest', zh: '最新快照' },
  source: { en: 'Source code', zh: '源代码' },
  tree: { en: 'File tree', zh: '文件树' },
  close: { en: 'Close', zh: '关闭' },
  copy: { en: 'Copy link', zh: '复制链接' },
  copied: { en: 'Copied', zh: '已复制' },
  retry: { en: 'Try again', zh: '重试' },
  stars: { en: 'Stars', zh: '星数' },
  slogan: {
    en: 'Every great repository started with zero stars.',
    zh: '每个伟大的仓库，都从零颗星开始。',
  },
  dateCaptured: { en: 'Captured', zh: '采集于' },
  unknown: { en: 'Unknown', zh: '未知' },
  overview: { en: 'Overview', zh: '概览' },
  today: { en: 'Now', zh: '现在' },
  then: { en: 'Then', zh: '当时' },
  noData: { en: 'Not recorded', zh: '无可靠记录' },
  full: { en: 'View on GitHub', zh: '在 GitHub 查看' },
  days: { en: 'days', zh: '天' },
} satisfies Record<string, Copy>

export function local(lang: Lang) {
  return (en: string, zh: string) => ({ en, zh })[lang]
}

export function number(value: number) {
  return value.toLocaleString('en-US')
}

export const countStars = (lang: Lang, n: number) =>
  lang === 'zh' ? `${number(n)} 颗星` : `${number(n)} ${n === 1 ? 'star' : 'stars'}`

const formats = new Map<string, Intl.DateTimeFormat>()
export function date(lang: Lang, iso: string, mode: 'month' | 'day' | 'long' = 'day') {
  const key = lang + mode
  if (!formats.has(key)) {
    formats.set(
      key,
      new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : 'en-US', {
        month: mode === 'long' ? 'long' : 'short',
        year: 'numeric',
        ...(mode === 'month' ? {} : { day: 'numeric' }),
        timeZone: 'UTC',
      }),
    )
  }
  return formats.get(key)!.format(new Date(iso))
}

export function timestamp(iso: string) {
  return iso.slice(0, 19).replace('T', ' ') + ' UTC'
}
