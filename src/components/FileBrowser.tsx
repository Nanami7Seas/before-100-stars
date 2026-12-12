import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { ArrowLeft, ArrowUpRight, Folder, FileCode2, File, Search } from 'lucide-preact'
import { directory, directoryLink } from '../lib/tree'
import { base, viewFile } from '../lib/paths'
import { common, local, number } from '../lib/words'
import type { GitSnapshot, Lang } from '../lib/schema'

interface Props {
  lang: Lang
  repo: string
  snapshot: GitSnapshot
  onFile?: (kind: 'readme' | 'code') => void
}

// Both this browser and the path comparison are keyed by revision.
export function useFilePaths(snapshot: GitSnapshot) {
  const [full, setFull] = useState<string[]>()
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const { sha, tree, treePartial } = snapshot
  const loading = treePartial && !full && !error
  useEffect(() => {
    if (!treePartial) return
    const controller = new AbortController()
    const { signal } = controller
    setError(false)
    fetch(base + 'trees/' + sha + '.json', {
      signal: AbortSignal.any([signal, AbortSignal.timeout(16_000)]),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error()
        const paths: unknown = await res.json()
        if (
          !Array.isArray(paths) ||
          paths.length !== snapshot.files ||
          paths.some((p) => typeof p !== 'string' || !p || p.endsWith('/')) ||
          new Set(paths).size !== paths.length
        )
          throw new Error()
        if (!signal.aborted) setFull(paths)
      })
      .catch(() => {
        if (!signal.aborted) setError(true)
      })
    return () => controller.abort()
  }, [sha, treePartial, attempt, snapshot.files])
  return { paths: full || tree, loading, error, retry: () => setAttempt((x) => x + 1) }
}

export function FileBrowser({ lang, repo, snapshot, onFile }: Props) {
  const t = local(lang)
  const [prefix, setPrefix] = useState('')
  const [q, setQ] = useState('')
  const [limit, setLimit] = useState(120)
  const { sha } = snapshot
  const start = useRef<HTMLDivElement>(null)
  const { paths, loading, error, retry } = useFilePaths(snapshot)
  const rows = useMemo(
    () => directory(paths, prefix, q, !loading && !error),
    [paths, prefix, q, loading, error],
  )
  const open = (next: string) => {
    setPrefix(next)
    setQ('')
    setLimit(120)
    const box = start.current?.closest('.archive-scroll')
    if (box) box.scrollTop = 0
  }
  const parent = prefix.split('/').slice(0, -2).join('/')
  return (
    <div class="files" ref={start}>
      <div class="path">
        {prefix && (
          <button
            class="icon-button"
            onClick={() => open(parent ? parent + '/' : '')}
            aria-label={t('Parent directory', '上一级目录')}
          >
            <ArrowLeft size={16} />
          </button>
        )}
        <button class="root-path" onClick={() => open('')}>
          /
        </button>
        <span>{prefix}</span>
        <label>
          <Search aria-hidden="true" size={14} />
          <input
            aria-label={t('Search filenames', '查找文件')}
            type="search"
            value={q}
            onInput={(e) => {
              setQ(e.currentTarget.value)
              setLimit(120)
            }}
            placeholder={t('Find files', '查找文件')}
          />
        </label>
      </div>
      {loading && (
        <p class="file-status" role="status">
          {t('Loading all paths…', '正在加载全部路径…')}
        </p>
      )}
      {error && (
        <p class="file-status" role="status">
          {t(
            'Only root entries are available. Folders open on GitHub.',
            '目前只能查看根目录，文件夹将在 GitHub 打开。',
          )}{' '}
          <button class="link-button" onClick={retry}>
            {common.retry[lang]}
          </button>
        </p>
      )}
      {rows.length === 0 && !loading && (
        <p class="file-status">{t('No matching files.', '没有匹配的文件。')}</p>
      )}
      {rows.slice(0, limit).map((row) => {
        const { path, label, directory } = row
        const kind =
          snapshot.readme?.path === path ? 'readme' : snapshot.code?.path === path ? 'code' : null
        const Icon = directory ? Folder : kind ? FileCode2 : File
        const contents = (
          <>
            <Icon size={16} aria-hidden="true" />
            <bdi>{label}</bdi>
          </>
        )
        if (directory && !error)
          return (
            <button key={path} disabled={loading} class="file-row folder" onClick={() => open(path)}>
              {contents}
              {row.count !== undefined && <small>{number(row.count)}</small>}
            </button>
          )
        if (kind && onFile && snapshot[kind]?.text)
          return (
            <button key={path} class="file-row local-doc" onClick={() => onFile(kind)}>
              {contents}
              <small>{t('Read here', '馆内阅读')}</small>
            </button>
          )
        return (
          <a
            key={path}
            class="file-row"
            href={directory ? directoryLink(repo, sha, path) : viewFile(repo, sha, path)}
            target="_blank"
            rel="noopener noreferrer"
          >
            {contents}
            <ArrowUpRight aria-label={common.full[lang]} size={15} />
          </a>
        )
      })}
      {rows.length > limit && (
        <button class="load-more" onClick={() => setLimit((x) => x + 120)}>
          {t('Show more', '显示更多')} · {number(limit)} / {number(rows.length)}
        </button>
      )}
    </div>
  )
}
