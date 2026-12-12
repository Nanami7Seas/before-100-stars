import { useMemo, useState } from 'preact/hooks'
import { ArrowUpRight, ChevronDown, Search } from 'lucide-preact'
import type { GitSnapshot, Lang } from '../lib/schema'
import { viewFile } from '../lib/paths'
import { pathsInScope, scopes, type PathScope } from '../lib/tree'
import { common, local, number } from '../lib/words'
import { useFilePaths } from './FileBrowser'

interface Pair {
  lang: Lang
  repo: string
  left: GitSnapshot
  right: GitSnapshot
}

interface Props extends Pair {
  shared: number
  filter?: PathScope
  onChange: (filter?: PathScope) => void
}

export function PathComparison({ shared, filter, onChange, ...pair }: Props) {
  const { left, right, lang } = pair
  const t = local(lang)
  const counts = { left: left.files - shared, both: shared, right: right.files - shared }
  const labels = {
    left: t('Left only', '仅左侧'),
    both: t('Shared paths', '两侧同名路径'),
    right: t('Right only', '仅右侧'),
  }
  return (
    <div class="path-comparison">
      <div class="path-counts" role="group" aria-label={t('Compare file paths', '对比文件路径')}>
        {scopes.map((key) => (
          <button
            key={key}
            aria-expanded={filter === key}
            aria-controls="path-list"
            onClick={() => onChange(filter === key ? undefined : key)}
          >
            <b>{number(counts[key])}</b> <span>{labels[key]}</span>
            <ChevronDown size={15} aria-hidden="true" />
          </button>
        ))}
      </div>
      <div id="path-list" hidden={!filter} data-scope={filter}>
        {filter && (
          <PathList key={left.id + ':' + right.id} {...pair} filter={filter} count={counts[filter]} />
        )}
      </div>
    </div>
  )
}

function PathList({
  left,
  right,
  lang,
  repo,
  filter,
  count,
}: Pair & { filter: PathScope; count: number }) {
  const t = local(lang)
  const a = useFilePaths(left)
  const b = useFilePaths(right)
  const complete = !a.loading && !b.loading && !a.error && !b.error
  const matches = useMemo(
    () => (complete ? pathsInScope(a.paths, b.paths, filter) : []),
    [complete, a.paths, b.paths, filter],
  )
  if (a.error || b.error || (complete && matches.length !== count))
    return (
      <p class="file-status" role="status">
        {t('The path lists could not be verified.', '无法核实完整的文件路径。')}{' '}
        <button
          class="link-button"
          onClick={() => {
            if (a.error || complete) a.retry()
            if (b.error || complete) b.retry()
          }}
        >
          {common.retry[lang]}
        </button>
      </p>
    )
  if (!complete)
    return (
      <p class="file-status" role="status">
        {t('Loading all paths…', '正在加载全部路径…')}
      </p>
    )
  const sides = filter === 'both' ? [left, right] : [filter === 'left' ? left : right]
  return <Results key={filter} paths={matches} sides={sides} lang={lang} repo={repo} />
}

function Results({
  lang,
  repo,
  paths,
  sides,
}: Pick<Pair, 'lang' | 'repo'> & { paths: string[]; sides: GitSnapshot[] }) {
  const t = local(lang)
  const [q, setQ] = useState('')
  const [limit, setLimit] = useState(80)
  const needle = q.trim().toLowerCase()
  const rows = useMemo(
    () => (needle ? paths.filter((p) => p.toLowerCase().includes(needle)) : paths),
    [paths, needle],
  )
  return (
    <>
      <div class="path-explainer">
        <p>
          {t(
            'Paths must match exactly, including case. Contents may differ. A rename counts once on each side.',
            '按完整路径匹配，区分大小写。同一路径的内容可能不同。改名时，新旧路径分列两侧。',
          )}
        </p>
        {paths.length > 0 && (
          <label>
            <Search aria-hidden="true" size={15} />
            <input
              type="search"
              aria-label={t('Filter paths', '筛选路径')}
              placeholder={t('Filter paths', '筛选路径')}
              value={q}
              onInput={(e) => {
                setQ(e.currentTarget.value)
                setLimit(80)
              }}
            />
            <span class="mono" role="status">
              {number(rows.length)}
            </span>
          </label>
        )}
      </div>
      {rows.length === 0 ? (
        <p class="file-status" role="status">
          {t('No paths match.', '没有匹配的路径。')}
        </p>
      ) : (
        <ul
          key={needle}
          class="path-results"
          aria-label={t('Matching paths', '匹配的路径')}
          tabIndex={0}
        >
          {rows.slice(0, limit).map((path) => (
            <li key={path}>
              <bdi>{path}</bdi>
              {sides.map((s) => (
                <a
                  key={s.id}
                  class="inline"
                  href={viewFile(repo, s.sha, path)}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <span class="sr-only">{path} · </span>
                  {s.sha.slice(0, 7)}
                  <ArrowUpRight size={14} aria-hidden="true" />
                </a>
              ))}
            </li>
          ))}
          {rows.length > limit && (
            <li>
              <button class="link-button" onClick={() => setLimit((n) => n + 80)}>
                {t('Show more', '显示更多')} · {number(limit)} / {number(rows.length)}
              </button>
            </li>
          )}
        </ul>
      )}
    </>
  )
}
