import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CircleAlert,
  File,
  FileText,
  Folders,
  GitBranch,
  GitCommitHorizontal,
  History,
  RefreshCw,
  Search,
  Star,
  X,
} from 'lucide-preact'
import {
  createExploreSession,
  exploreCacheMinutes,
  ExploreError,
  exploreMessage,
  findArchived,
  maxExploreRequests,
  parseRepository,
  type Exploration,
  type ExplorerSnapshot,
  type ExploreStage,
  type Visit,
} from '../lib/explorer'
import type { Lang } from '../lib/schema'
import { common, countStars, date, local, number, timestamp } from '../lib/words'
import { commitLink, github, pathTo, projectPath, queryUrl, viewFile } from '../lib/paths'
import { Share } from './Share'
import '../styles/explore.css'

export interface IndexEntry {
  slug: string
  repo: string
  id: number
  firstParentRoot: string
  aliases?: string[]
}

const lookup = createExploreSession()

function fileSize(bytes: number) {
  if (bytes < 1024) return number(bytes) + ' B'
  const unit = Math.floor(Math.log2(bytes) / 10)
  const amount = (bytes / 1024 ** unit).toFixed(1).replace(/\.0$/, '')
  return amount + ' ' + ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB'][unit]
}

function Inventory({
  lang,
  first,
  latest,
}: {
  lang: Lang
  first: ExplorerSnapshot | null
  latest: ExplorerSnapshot
}) {
  const t = local(lang)
  const entries = first ? [first, latest] : [latest]
  const complete = entries.every((s) => s.bytes !== null)
  return (
    <div class="lookup-inventory">
      <div class="inventory-grid">
        {(['files', 'bytes'] as const).map((key) => {
          const values = entries.map((s) => s[key])
          const maximum = values.every((n) => n !== null) ? Math.max(...values) : 0
          return (
            <section key={key}>
              <h3 class="kicker">
                {key === 'files' ? t('Regular files', '普通文件数') : t('Total file size', '文件总体积')}
              </h3>
              {values.map((n, i) => (
                <div class="inventory-row" key={i}>
                  <span>{first && !i ? t('Root', '根提交') : common.now[lang]}</span>
                  <span class="inventory-track" aria-hidden="true">
                    {n !== null && maximum > 0 && <i style={{ width: (n / maximum) * 100 + '%' }} />}
                  </span>
                  <strong title={key === 'bytes' && n !== null ? number(n) + ' B' : undefined}>
                    {n === null ? common.unknown[lang] : key === 'files' ? number(n) : fileSize(n)}
                  </strong>
                </div>
              ))}
            </section>
          )
        })}
      </div>
      <p>
        {t(
          'Uncompressed files include images, docs and generated output. Symlinks and submodules are excluded.',
          '按未压缩体积统计，含图片、文档和生成文件，排除符号链接及子模块。',
        )}
        {!complete &&
          t(
            ' Totals require a complete tree with a size for every file.',
            '文件树不完整或文件大小缺失时，无法计算总体积。',
          )}
      </p>
    </div>
  )
}

function Revision({
  lang,
  title,
  repo,
  snapshot,
  mode,
}: {
  lang: Lang
  title: string
  repo: string
  snapshot: ExplorerSnapshot
  mode: 'readme' | 'files'
}) {
  const t = local(lang)
  const { sha, committedAt, subject, files, tree, treePartial, readme, readmeStatus } = snapshot
  const [filter, setFilter] = useState('')
  const results = tree.filter((s) => s.toLowerCase().includes(filter.trim().toLowerCase()))
  return (
    <article class="revision">
      <h4>
        {title}
        <span class="mono">{date(lang, committedAt)}</span>
      </h4>
      <div class="revision-id">
        <p dir="auto">{subject || t('No commit subject', '提交没有标题')}</p>
        <div class="row">
          <a class="inline mono" href={commitLink(repo, sha)}>
            <GitCommitHorizontal size={16} />
            {sha.slice(0, 8)}
          </a>
          <span>
            {files === null
              ? common.noData[lang]
              : t(`${number(files)} ${files === 1 ? 'file' : 'files'}`, `${number(files)} 个文件`)}
          </span>
          <a class="inline" href={viewFile(repo, sha)}>
            {t('Browse', '浏览')}
            <ArrowUpRight size={14} />
          </a>
        </div>
      </div>
      {mode === 'readme' ? (
        readme ? (
          <>
            <a class="revision-path inline" href={viewFile(repo, sha, readme.path)}>
              <FileText size={16} />
              {readme.path}
              <ArrowUpRight size={15} />
            </a>
            <pre tabIndex={0} aria-label={title + ' README'} dir="auto">
              {readme.text || t('This file is empty.', '文件为空。')}
            </pre>
            {readme.truncated && (
              <p class="revision-note">
                {t(
                  'Excerpt only. Follow the file link above for the full text.',
                  '仅展示节选，可通过上方文件链接查看全文。',
                )}
              </p>
            )}
          </>
        ) : (
          <p class="revision-note">
            {readmeStatus === 'missing'
              ? t(
                  'No supported README in the root, .github or docs folders.',
                  '仓库根目录、.github 和 docs 目录中未找到支持的 README。',
                )
              : t(
                  'README unavailable. It may be too large, binary or beyond the returned tree.',
                  'README 无法预览，可能超出大小限制、属于二进制文件或未出现在返回的文件树中。',
                )}
          </p>
        )
      ) : tree.length ? (
        <>
          <label class="revision-filter">
            <Search size={16} />
            <input
              type="search"
              autoComplete="off"
              value={filter}
              onInput={(e) => setFilter(e.currentTarget.value)}
              aria-label={title + ' · ' + t('Filter paths', '筛选路径')}
              placeholder={t('Filter paths', '筛选路径')}
            />
            <span>{number(results.length)}</span>
          </label>
          <div
            class="file-paths"
            role="region"
            aria-label={title + ' · ' + common.tree[lang]}
            tabIndex={0}
          >
            {results.length ? (
              results.map((path) => (
                <a key={path} href={viewFile(repo, sha, path)}>
                  <File size={14} />
                  <bdi>{path}</bdi>
                </a>
              ))
            ) : (
              <p class="revision-note">{t('No matching paths.', '未找到匹配路径。')}</p>
            )}
          </div>
          {treePartial && (
            <p class="revision-note">
              {t(
                'Partial list. Open the repository for the remaining paths.',
                '仅展示部分路径，其余文件请在原仓库查看。',
              )}
            </p>
          )}
        </>
      ) : (
        <p class="revision-note">
          {files === 0
            ? t('No regular files.', '没有普通文件。')
            : t('File list unavailable.', '无法获取文件列表。')}
        </p>
      )}
    </article>
  )
}

function Report({ lang, report, match }: { lang: Lang; report: Exploration; match?: IndexEntry }) {
  const t = local(lang)
  const { repo, first, latest, retained, history, stars, commits, capturedAt, createdAt } = report
  const [mode, setMode] = useState<'readme' | 'files'>('readme')
  const root = history === 'root'
  const repoName = repo.split('/')[1]
  let fileChange: string | undefined
  if (root && first && latest && first.files !== null && latest.files !== null) {
    // A one-file repository can still have a meaningful size change.
    if (
      first.files === latest.files &&
      first.bytes !== null &&
      latest.bytes !== null &&
      fileSize(first.bytes) !== fileSize(latest.bytes)
    ) {
      fileChange = fileSize(first.bytes) + ' → ' + fileSize(latest.bytes)
    } else {
      fileChange = t(
        number(first.files) + ' → ' + number(latest.files) + (latest.files === 1 ? ' file' : ' files'),
        number(first.files) + ' → ' + number(latest.files) + ' 个文件',
      )
    }
  }
  const message = {
    single: t(
      'One commit on this branch. You’re looking at its entire reachable history.',
      '这个分支只有一次提交，已是其全部可追溯历史。',
    ),
    empty: t(
      'GitHub reports an empty repository. Come back after the first commit.',
      'GitHub 返回了空仓库。首次提交后就能看到历史。',
    ),
    root: t(
      'GitHub’s last page of commits ends at this root. A merge can bring several roots into one repository.',
      '这里展示 GitHub 提交列表末页的根提交。合并不同的开发历史后，一个仓库可能有多个起点。',
    ),
    partial: t(
      'We could verify the head of this branch, but couldn’t verify a root commit.',
      '当前分支最新提交已核实，无法确认根提交。',
    ),
    unavailable: t(
      'Commit history unavailable. Current metadata is still shown below.',
      '暂时无法获取提交历史，以下仍显示当前仓库信息。',
    ),
  }[history]
  return (
    <section class="report" aria-labelledby="report-title">
      <div class="report-heading row">
        <div>
          <p class="eyebrow">
            <GitBranch size={17} />
            {report.defaultBranch}
            {report.archived && ' · ' + t('Archived', '已归档')}
            {report.fork && ' · Fork'}
          </p>
          <h2 id="report-title">
            <a class="inline" href={github(repo)}>
              {repo}
              <ArrowUpRight size={22} />
            </a>
          </h2>
        </div>
        <Share
          lang={lang}
          filename={repoName}
          label={t('Share discovery', '分享发现')}
          permalink={pathTo(lang, 'explore/') + '?repo=' + encodeURIComponent(repo)}
          main={{
            label: t('Public repository', '公开仓库'),
            title: repoName,
            feature: fileChange || countStars(lang, stars),
            stars: !fileChange,
            body: t(
              `${repo} had ${countStars(lang, stars)} when checked on ${date(lang, capturedAt)}.`,
              `截至 ${date(lang, capturedAt)}，${repo} 有 ${countStars(lang, stars)}。`,
            ),
            foot: github(repo),
            screen: [number(stars), stars === 1 ? 'STAR' : 'STARS', capturedAt.slice(0, 10)],
          }}
        />
      </div>
      {report.description && (
        <p class="lead" dir="auto">
          {report.description}
        </p>
      )}
      {report.fork && (
        <p class="prose">
          {t('This fork may include the history of its parent', '这个分支仓库可能包含上游的历史')}
          {report.parent && (
            <>
              {' '}
              · <a href={github(report.parent)}>{report.parent}</a>
            </>
          )}
        </p>
      )}
      {match && (
        <a href={projectPath(lang, match.slug)} class="inline report-curated">
          <BookOpen size={18} />
          {t('See this repository’s verified Before 100 exhibit', '查看该仓库通过核验的百星前档案')}
          <ArrowRight size={16} />
        </a>
      )}
      <dl class="lookup-metrics">
        {[
          [t('Created', '创建于'), date(lang, createdAt)],
          [t('Stars at lookup', '查询时星数'), number(stars)],
          [common.commits[lang], commits === null ? common.unknown[lang] : number(commits)],
          [t('Primary language', '主要语言'), report.language || common.noData[lang]],
        ].map(([label, value]) => (
          <div key={label}>
            <dt class="kicker">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {latest && <Inventory lang={lang} first={root ? first : null} latest={latest} />}
      <div class="survivors">
        <Star size={18} />
        <div>
          {retained ? (
            <>
              <h3>
                {t(
                  `${countStars(lang, retained.stars)} from the creation week still active`,
                  `创建当周获得的星标中，仍保留 ${countStars(lang, retained.stars)}`,
                )}
              </h3>
              <p>
                {t(
                  `GitHub groups these stars in the week beginning ${date(lang, retained.week)}. Removed stars drop out. The original total is unknown.`,
                  `GitHub 将这些星标归入 ${date(lang, retained.week)} 开始的一周。取消的星标已消失，无法反推当时的总数。`,
                )}
              </p>
            </>
          ) : (
            <p>
              {stars === 0
                ? t(
                    'No current stars. Git history is still worth exploring.',
                    '目前还没有星标，依然可以从提交历史中找到变化。',
                  )
                : t(
                    'GitHub did not supply a verifiable creation-week count. Earlier star balances are unknown.',
                    'GitHub 没有提供可核实的创建周数据。早期星数余额未知。',
                  )}
            </p>
          )}
        </div>
      </div>
      {report.warnings.map((code) => (
        <p class="lookup-warning" key={code}>
          <CircleAlert size={16} />
          <span>
            {exploreMessage(code, lang)}
            {code === 'rate' && report.retryAt && ' ' + timestamp(report.retryAt)}
          </span>
        </p>
      ))}
      {latest && (
        <div class="revision-bar row">
          <h3>{root ? t('Then vs. now', '今昔对比') : t('Latest commit', '最新提交')}</h3>
          <div class="row">
            <button
              class="button small"
              aria-pressed={mode === 'readme'}
              onClick={() => setMode('readme')}
            >
              <BookOpen size={16} />
              README
            </button>
            <button
              class="button small"
              aria-pressed={mode === 'files'}
              onClick={() => setMode('files')}
            >
              <Folders size={16} />
              {common.tree[lang]}
            </button>
          </div>
        </div>
      )}
      <p class="lookup-history">
        {message}
        {root && first && match && first.sha !== match.firstParentRoot && (
          <>
            {' '}
            {t(
              'Following first parents from the archived snapshot leads to a different root',
              '从馆藏的百星前快照沿第一父提交回溯，会到达另一个起点',
            )}{' '}
            <a class="underline mono" href={projectPath(lang, match.slug) + '?stage=first#machine'}>
              {match.firstParentRoot.slice(0, 8)}
            </a>
            {t('.', '。')}
          </>
        )}
      </p>
      <div class={'revisions' + (root ? ' pair' : '')}>
        {first && root && (
          <Revision
            snapshot={first}
            title={t('Root commit', '根提交')}
            repo={repo}
            lang={lang}
            mode={mode}
          />
        )}
        {latest && (
          <Revision snapshot={latest} title={common.now[lang]} repo={repo} lang={lang} mode={mode} />
        )}
      </div>
      <p class="fine-print">
        {common.dateCaptured[lang]} {timestamp(capturedAt)} ·{' '}
        <a class="underline" href={github(repo)}>
          GitHub #{report.id}
        </a>
      </p>
    </section>
  )
}

interface OnlineReportProps {
  lang: Lang
  repo: string
  index: IndexEntry[]
  onClose: () => void
}

// Mount only after an explicit user action. Keying the visit prevents an older
// response or file filter from crossing into the next repository.
export function OnlineReport(props: OnlineReportProps) {
  return <Lookup key={props.repo} {...props} />
}

function Lookup({ lang, repo, index, onClose }: OnlineReportProps) {
  const t = local(lang)
  const [status, setStatus] = useState<ExploreStage | ExploreError | null>('metadata')
  const [visit, setVisit] = useState<Visit | null>(null)
  const [attempt, setAttempt] = useState(0)
  const active = useRef<AbortController | null>(null)
  const labels: Record<ExploreStage, string> = {
    metadata: t('Looking up the repository…', '正在查找仓库…'),
    commits: t('Following the commit history…', '正在追溯提交历史…'),
    trees: t('Reading file trees…', '正在读取文件树…'),
    readmes: t('Checking READMEs…', '正在读取 README…'),
    stars: t('Checking creation-week stars…', '正在核实创建周星标…'),
  }
  useLayoutEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    active.current = controller
    setStatus('metadata')
    lookup(repo, {
      signal,
      refresh: attempt > 0,
      onProgress(s) {
        if (!signal.aborted) setStatus(s)
      },
    }).then(
      (visit) => {
        if (!signal.aborted) {
          setVisit(visit)
          setStatus(null)
        }
      },
      (error) => {
        if (signal.aborted) return
        if (error instanceof ExploreError && ['forbidden', 'missing', 'moved'].includes(error.code))
          setVisit(null)
        setStatus(error instanceof ExploreError ? error : new ExploreError('unavailable'))
      },
    )
    return () => {
      controller.abort()
      active.current = null
    }
  }, [repo, attempt])

  const expiresAt = visit?.expiresAt
  const [expired, setExpired] = useState(false)
  useEffect(() => {
    if (!expiresAt) return
    const check = () => setExpired(Date.now() >= expiresAt)
    check()
    const timer = window.setTimeout(check, Math.max(0, expiresAt - Date.now()))
    window.addEventListener('pageshow', check)
    window.addEventListener('focus', check)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('pageshow', check)
      window.removeEventListener('focus', check)
    }
  }, [expiresAt])

  return (
    <div class="online-report" tabIndex={-1}>
      <div class="online-tools">
        <div role="status">
          <p class="kicker">{t('Online GitHub report', 'GitHub 在线档案')}</p>
          {typeof status === 'string' && (
            <p class="lookup-progress">
              {labels[status]} <bdi>{repo}</bdi>
            </p>
          )}
          {status instanceof ExploreError && (
            <p class="lookup-warning">
              <CircleAlert size={17} />
              <span>
                {exploreMessage(status.code, lang)}
                {status.retryAt && ' ' + timestamp(status.retryAt)}
              </span>
            </p>
          )}
          {visit && (
            <>
              <p class="lookup-time">
                {status
                  ? t('Showing the previous report', '仍显示上次的报告')
                  : visit.source === 'cache'
                    ? t('From this tab’s cache', '复用本标签页缓存')
                    : t('Fetched from GitHub', '从 GitHub 读取')}
                {' · '}
                <time dateTime={visit.report.capturedAt}>{timestamp(visit.report.capturedAt)}</time>
                {' · '}
                {!expiresAt
                  ? t('Not cached', '未缓存')
                  : expired
                    ? t('Expired. Refresh to update.', '已过期，请手动刷新。')
                    : visit.source === 'cache'
                      ? t('Expires at ', '有效至 ') +
                        timestamp(new Date(expiresAt).toISOString()).slice(11)
                      : t(
                          'Cached for ' + exploreCacheMinutes + ' min',
                          '缓存 ' + exploreCacheMinutes + ' 分钟',
                        )}
              </p>
              <span class="sr-only">
                {t('Loaded history for ', '已加载仓库历史 ') + visit.report.repo}
              </span>
            </>
          )}
        </div>
        <div class="online-actions">
          {typeof status === 'string' ? (
            <button
              type="button"
              class="button small"
              onClick={() => {
                active.current?.abort()
                setStatus(new ExploreError('cancelled'))
              }}
            >
              {t('Cancel', '取消')}
            </button>
          ) : (
            <button type="button" class="button small" onClick={() => setAttempt((a) => a + 1)}>
              <RefreshCw size={15} />
              {visit ? t('Refresh', '刷新') : common.retry[lang]}
            </button>
          )}
          <button type="button" class="button small" onClick={onClose}>
            <X size={16} />
            {common.close[lang]}
          </button>
        </div>
      </div>
      {visit && (
        <>
          <p class="lookup-evidence">
            {t(
              'Git history alone cannot verify a star count below 100. That requires a dated archive record.',
              '仅凭 Git 历史无法核实当时是否低于 100 颗星，还需要带日期的星数档案。',
            )}{' '}
            <a class="underline" href={pathTo(lang, 'methodology/#explorer')}>
              {common.methodology[lang]}
            </a>
          </p>
          <Report
            lang={lang}
            report={visit.report}
            match={index.find((entry) => entry.id === visit.report.id)}
          />
        </>
      )}
    </div>
  )
}

export default function Explorer({ lang, index }: { lang: Lang; index: IndexEntry[] }) {
  const t = local(lang)
  const [value, setValue] = useState('')
  const [requested, setRequested] = useState('')
  const [invalid, setInvalid] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const body = useRef<HTMLDivElement>(null)

  function showReport() {
    const report = body.current?.querySelector<HTMLElement>('.online-report')
    report?.focus({ preventScroll: true })
    report?.scrollIntoView({ block: 'start' })
  }
  useLayoutEffect(() => {
    if (requested) showReport()
  }, [requested])

  useLayoutEffect(() => {
    function sync() {
      const raw = new URL(location.href).searchParams.get('repo')
      const name = raw && parseRepository(raw)
      setValue(name || '')
      setInvalid(Boolean(raw && !name))
      setRequested('')
    }
    sync()
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])
  function edit(next: string) {
    setRequested('')
    setInvalid(false)
    setValue(next)
    const url = queryUrl({ repo: undefined }, location.href)
    // Keep the last submitted address available via Back. Never put a draft
    // (which might contain credentials) in a URL or history state.
    if (url.href !== location.href) history.pushState({ explorerDraft: true }, '', url)
  }
  const repo = parseRepository(value)
  function submit() {
    if (!repo) {
      setInvalid(true)
      input.current?.focus()
      return
    }
    if (requested) {
      showReport()
      return
    }
    const url = queryUrl({ repo }, location.href)
    if (url.href !== location.href) {
      if (history.state?.explorerDraft) history.replaceState(null, '', url)
      else history.pushState(null, '', url)
    }
    setRequested(repo)
  }
  const known = repo ? findArchived(index, repo) : undefined
  const historical = known && known.repo.toLowerCase() !== repo?.toLowerCase()
  return (
    <div class="lookup">
      <div class="dots lookup-banner">
        <div class="wrap">
          <p class="eyebrow">
            <History size={16} />
            {t('Repository explorer', '仓库探索')}
          </p>
          <h1 class="page-title">
            {t('Rewind your ', '回看你的')}
            <em class="accent">{t('repository.', '仓库。')}</em>
          </h1>
          <p class="lead">
            {t(
              'See how a public GitHub project began, even if it has zero stars.',
              '回顾一个公开 GitHub 项目的起点，哪怕它还没有一颗星。',
            )}
          </p>
          <form
            class="scanner"
            onSubmit={(e) => {
              e.preventDefault()
              submit()
            }}
          >
            <div class="scan-field">
              <GitBranch size={21} />
              <input
                ref={input}
                type="text"
                autoComplete="off"
                autoCapitalize="none"
                inputMode="url"
                spellcheck={false}
                value={value}
                placeholder="https://github.com/owner/repo"
                aria-label={t('Public GitHub repository', '公开 GitHub 仓库')}
                aria-invalid={invalid}
                aria-describedby="scan-format"
                onInput={(e) => edit(e.currentTarget.value)}
              />
            </div>
            <button type="submit" class="button solid">
              {requested ? t('View lookup', '查看查询') : t('Explore', '探索')}
              <ArrowRight size={17} />
            </button>
          </form>
          <p id="scan-format" class="scan-format">
            {t('Enter an HTTPS URL or owner/repo. Try', '输入 HTTPS 网址或 owner/repo。例如')}
            {['octocat/Hello-World', 'react/react'].map((example) => (
              <button
                key={example}
                onClick={() => {
                  edit(example)
                  input.current?.focus()
                }}
              >
                {example}
              </button>
            ))}
          </p>
          <p class="scan-privacy">
            {t(
              'Public repositories only. Up to ' +
                maxExploreRequests +
                ' anonymous GitHub requests per lookup. Results may be reused in this tab for ' +
                exploreCacheMinutes +
                ' minutes.',
              '仅限公开仓库。每次查询最多向 GitHub 发出 ' +
                maxExploreRequests +
                ' 次匿名请求，本标签页内可复用结果 ' +
                exploreCacheMinutes +
                ' 分钟。',
            )}
          </p>
          {!requested && known && (
            <div class="lookup-known">
              <a class="inline report-curated" href={projectPath(lang, known.slug)}>
                <BookOpen size={16} />
                {t(
                  'Open the saved exhibit without a GitHub request',
                  '直接浏览已保存的展品，无需请求 GitHub',
                )}
                <ArrowRight size={16} />
              </a>
              {historical && (
                <p>
                  {t('This address was used in the past.', '此地址曾用于该项目。')}{' '}
                  <button
                    class="underline"
                    onClick={() => {
                      edit(known.repo)
                      input.current?.focus()
                    }}
                  >
                    {t('Use current address', '改用当前地址')} {known.repo}
                  </button>
                </p>
              )}
            </div>
          )}
          <div role="status" class="scan-status">
            {invalid && (
              <p class="lookup-warning">
                <CircleAlert size={17} />
                {exploreMessage('invalid', lang)}
              </p>
            )}
          </div>
        </div>
      </div>
      <div class="wrap lookup-body" ref={body}>
        {requested && (
          <OnlineReport
            lang={lang}
            index={index}
            repo={requested}
            onClose={() => {
              setRequested('')
              input.current?.focus()
            }}
          />
        )}
        <aside class="lookup-info">
          {[
            [
              t('Tracing a root commit', '追溯一个起点'),
              t(
                'Compare a verified root with the latest commit on the default branch. See file sizes, file lists and README previews.',
                '对比默认分支中能核实的根提交和最新提交，查看两个版本的文件总体积、文件列表与 README 预览。',
              ),
            ],
            [
              t('No invented milestones', '有据可查的星标'),
              t(
                'GitHub can tell us which stars remain. Finding a historical balance requires a separate archive record.',
                'GitHub 能告诉我们哪些星标还在。要知道历史余额，还需要当年的档案记录。',
              ),
            ],
            [
              t('A direct connection', '浏览器直连'),
              t(
                'Only submitting or refreshing can contact GitHub. Anonymous access is usually limited to 60 requests an hour per IP. Opening a shared link only fills in the address.',
                '仅提交或刷新时浏览器才会直连 GitHub，匿名访问通常每个 IP 每小时限 60 次。打开分享链接只会预填地址。',
              ),
            ],
          ].map(([head, text], i) => (
            <div key={i}>
              <span class="mono">0{i + 1}</span>
              <h2>{head}</h2>
              <p>{text}</p>
            </div>
          ))}
        </aside>
        <a class="inline" href={pathTo(lang, 'methodology/#explorer')}>
          {t('How the explorer works', '探索器的工作方式')}
          <ArrowRight size={15} />
        </a>
      </div>
    </div>
  )
}
