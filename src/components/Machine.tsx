import { useEffect, useRef, useState } from 'preact/hooks'
import {
  ArrowLeftRight,
  ArrowUpRight,
  BookOpen,
  ChartColumn,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  ChevronDown,
  Columns2,
  ExternalLink,
  FastForward,
  FileSearch,
  GitCommitHorizontal,
  History,
  Pause,
  Play,
  Star,
} from 'lucide-preact'
import { ArchivePane, ArtifactTabs } from './ArchivePane'
import { PathComparison } from './PathComparison'
import { pairKey } from '../lib/tree'
import { type Exhibit, findSnapshot, langs, stageTitle, observation } from '../lib/museum'
import { common, countStars, date, local, number, timestamp } from '../lib/words'
import { commitLink, pathTo, queryUrl, viewFile } from '../lib/paths'
import { initialState, moment, percent, readTime, timeQuery, type MachineState } from '../lib/time'
import type { GitSnapshot, Lang } from '../lib/schema'
import '../styles/machine.css'

export interface ProjectProps {
  lang: Lang
  project: Exhibit
  overlaps: Record<string, number>
}
type Controller = ProjectProps & { state: MachineState; change: (patch: Partial<MachineState>) => void }
type StageProps = Pick<ProjectProps, 'lang' | 'project'> & { snapshot: GitSnapshot }

const palette = ['#e76b3f', '#319c86', '#8294da', '#dda72a', '#bf78b2', '#7d827a']

function Languages({ lang, snapshot }: Omit<StageProps, 'project'>) {
  const keys = langs(snapshot)
  const t = local(lang)
  if (!keys.length)
    return <p class="lang-empty">{t('No matching source files.', '未找到符合口径的源文件。')}</p>
  return (
    <div class="languages-panel">
      <div class="lang-meter" aria-hidden="true">
        {keys.map((name, i) => (
          <span
            key={name}
            style={{
              width: (snapshot.languages[name] / snapshot.lines) * 100 + '%',
              background: palette[Math.min(i, 5)],
            }}
          />
        ))}
      </div>
      <div class="lang-lines">
        {keys.map((name, i) => (
          <span key={name} title={number(snapshot.languages[name]) + ' ' + common.lines[lang]}>
            <i style={{ background: palette[Math.min(i, 5)] }} />
            {name} <em>{percent(snapshot.languages[name], snapshot.lines)}</em>
          </span>
        ))}
      </div>
    </div>
  )
}

const metrics = ['files', 'lines', 'contributors', 'commits', 'dependencies'] as const
function value(snapshot: GitSnapshot, metric: (typeof metrics)[number]) {
  return metric === 'dependencies' ? snapshot.manifest?.dependencies : snapshot[metric]
}

function openEvidence(hash: string) {
  if (!hash.startsWith('#proof-')) return
  const target = document.getElementById(hash.slice(1))
  if (target instanceof HTMLDetailsElement) target.open = true
}

function StageData({ lang, project, snapshot }: StageProps) {
  const t = local(lang)
  const [expanded, setExpanded] = useState(false)
  const record = moment(project, snapshot)
  const later = snapshot.id.startsWith('later') ? observation(project.stars, snapshot.id) : undefined
  const label = later
    ? later.pr
      ? 'PR #' + later.pr
      : t('Archived push', '推送记录')
    : stageTitle(lang, project, snapshot)
  const sameCommit = project.git.snapshots.find((s) => s.id !== snapshot.id && s.sha === snapshot.sha)
  const pkg = snapshot.manifest
  const timing = snapshot.id === 'now' ? project.git.capturedAt : snapshot.committedAt
  return (
    <div class={'snapshot-data' + (expanded ? ' expanded' : '')}>
      <div key={snapshot.id} class="frame">
        <div class="snapshot-label">
          <a
            class="kicker"
            href={'#proof-' + snapshot.id}
            title={t('View the evidence', '查看证据')}
            onClick={(e) => openEvidence(e.currentTarget.hash)}
          >
            {label}
            <ArrowUpRight size={13} aria-hidden="true" />
          </a>
          <time dateTime={record.at} title={timestamp(record.at)}>
            {date(lang, record.at)}
          </time>
        </div>
        <div class="star-count">
          {record.stars === undefined ? (
            <>
              <GitCommitHorizontal size={28} />
              <span class="hash-label">{snapshot.sha.slice(0, 7)}</span>
            </>
          ) : (
            <>
              <Star size={32} class="star" aria-hidden="true" />
              <b>{number(record.stars)}</b>
              <span>{t(record.stars === 1 ? 'star' : 'stars', '颗星')}</span>
            </>
          )}
        </div>
        {record.stars === undefined && (
          <p class="missing-count">
            {t('No star reading for this commit.', '这次提交没有可靠的星数记录。')}
          </p>
        )}
        {record.repo && <p class="old-name mono">{record.repo}</p>}
        {sameCommit && (
          <p class="reading-note">
            {t(
              `The ${stageTitle(lang, project, sameCommit)} reading points to this same commit.`,
              `${stageTitle(lang, project, sameCommit)}那条读数也指向这个提交。`,
            )}
          </p>
        )}
        <p class="description" dir="auto">
          {record.description || snapshot.subject}
        </p>
        <dl class="readouts">
          {(['files', 'lines', 'contributors', 'commits'] as const).map((metric) => (
            <div key={metric}>
              <dt>{common[metric][lang]}</dt>
              <dd>{number(snapshot[metric])}</dd>
            </div>
          ))}
        </dl>
      </div>
      <button
        class="details-toggle"
        aria-controls="snapshot-more"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        {expanded ? t('Hide details', '收起详情') : t('Languages & commit details', '语言与提交详情')}
        <ChevronDown size={15} />
      </button>
      <div id="snapshot-more">
        <Languages lang={lang} snapshot={snapshot} />
        {pkg && (
          <div class="pkg-block">
            <a
              class="mini-link"
              href={viewFile(project.repo, snapshot.sha, pkg.path)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>{pkg.path}</span>
              <ArrowUpRight size={13} />
            </a>
            <div>
              {pkg.version && (
                <span>
                  {t('Package', '清单版本')} {pkg.version}
                </span>
              )}
              {pkg.dependencies !== undefined && (
                <span>
                  {number(pkg.dependencies)}{' '}
                  {t(pkg.dependencies === 1 ? 'dependency' : 'dependencies', '个直接依赖')}
                </span>
              )}
            </div>
          </div>
        )}
        <a
          class="commit-ref"
          href={commitLink(project.repo, snapshot.sha)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <GitCommitHorizontal size={19} aria-hidden="true" />
          <span>
            <span class="mono">
              {snapshot.sha.slice(0, 7)} · {date(lang, snapshot.committedAt)}
            </span>
            <strong dir="auto">{snapshot.subject}</strong>
          </span>
          <ExternalLink size={14} aria-hidden="true" />
        </a>
        <div class="stat-links">
          <a class="inline" href={pathTo(lang, 'methodology/#source-lines')}>
            <CircleHelp size={14} />
            {t('Counting rules', '统计口径')}
          </a>
          <span title={timestamp(timing)}>{t('UTC dates', '日期均为 UTC')}</span>
        </div>
      </div>
    </div>
  )
}

function Transport({ lang, project, state, change }: Controller) {
  const t = local(lang)
  const stages = project.git.snapshots
  const [playing, setPlaying] = useState(false)
  const [paused, setPaused] = useState(false)
  const active = stages.findIndex((s) => s.id === state.stage)
  const player = useRef<HTMLDivElement>(null)
  const set = (n: number, manual = true) => {
    if (manual) {
      setPlaying(false)
      setPaused(false)
    }
    change({ stage: stages[n].id })
  }
  useEffect(() => {
    if (!playing) return
    if (active === stages.length - 1) {
      setPlaying(false)
      setPaused(false)
      return
    }
    // Time advances only by discrete, documented frames. Reading a file pauses it.
    const timer = window.setTimeout(() => set(active + 1, false), 2600)
    const stop = (event: Event) => {
      if (event.target instanceof Node && player.current?.contains(event.target)) return
      setPlaying(false)
      setPaused(true)
    }
    document.addEventListener('visibilitychange', stop)
    document.addEventListener('pointerdown', stop)
    document.addEventListener('keydown', stop)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', stop)
      document.removeEventListener('pointerdown', stop)
      document.removeEventListener('keydown', stop)
    }
  }, [playing, active, state.tab])
  const toggle = () => {
    if (!playing && !paused) set(0, false)
    setPaused(playing)
    setPlaying(!playing)
  }
  const playLabel = playing
    ? t('Pause', '暂停')
    : paused
      ? t('Resume history', '继续播放')
      : t('Play history', '播放历史')
  const current = stages[active]
  const show = (s: GitSnapshot) =>
    s.id === 'early' ? countStars(lang, project.stars.stars) : stageTitle(lang, project, s)
  return (
    <div class="transport" ref={player}>
      <div class="player">
        <button
          class="play"
          onClick={toggle}
          title={playLabel}
          aria-label={playLabel}
          aria-pressed={playing}
        >
          {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
        </button>
        <div class="mobile-now" aria-live="polite">
          <strong>{show(current)}</strong>
          <span>{date(lang, moment(project, current).at)}</span>
        </div>
        <div class="steppers">
          <button
            aria-label={t('Previous snapshot', '上一个快照')}
            onClick={() => set(active - 1)}
            disabled={!active}
          >
            <ChevronLeft size={19} />
          </button>
          <button
            aria-label={t('Next snapshot', '下一个快照')}
            onClick={() => set(active + 1)}
            disabled={active === stages.length - 1}
          >
            <ChevronRight size={19} />
          </button>
        </div>
      </div>
      <div
        class="tape"
        style={{
          '--count': String(stages.length),
          '--progress': (100 * active) / (stages.length - 1) + '%',
        }}
      >
        <div class="rail" />
        {stages.map((s, i) => {
          const reading = moment(project, s)
          const label = stageTitle(lang, project, s)
          const balance = reading.stars
          const title =
            balance !== undefined && s.id !== 'now' ? (
              <>
                <Star size={14} fill="currentColor" aria-hidden="true" />
                {number(balance)}
                <span class="sr-only">{' ' + t(balance === 1 ? 'star' : 'stars', '颗星')}</span>
              </>
            ) : (
              label
            )
          return (
            <button
              key={s.id}
              class={`stop ${i < active ? 'past' : ''}`}
              onClick={() => set(i)}
              title={label + ' · ' + date(lang, reading.at)}
              aria-current={i === active ? 'step' : undefined}
            >
              <span class="stop-heading">{title}</span>
              <i />
              <span class="stop-date">{date(lang, reading.at, 'month')}</span>
            </button>
          )
        })}
        <input
          type="range"
          class="scrubber"
          min={0}
          max={stages.length - 1}
          step={1}
          value={active}
          aria-valuetext={
            active +
            1 +
            ' / ' +
            stages.length +
            ' · ' +
            show(current) +
            ' · ' +
            date(lang, moment(project, current).at)
          }
          aria-label={t('Scrub through recorded snapshots', '拖动查看不同快照')}
          onInput={(e) => set(Number(e.currentTarget.value))}
        />
      </div>
      <span class="sr-only" aria-live="polite">
        {active + 1} / {stages.length} · {show(current)}, {date(lang, moment(project, current).at)}
      </span>
    </div>
  )
}

function PairData({
  lang,
  project,
  snapshot,
  side,
  onPick,
}: { side: 'left' | 'right'; onPick: (s: string) => void } & StageProps) {
  const t = local(lang)
  const snap = moment(project, snapshot)
  const features =
    snapshot.id === 'early'
      ? project.article.then
      : snapshot.id === 'now'
        ? project.article.now
        : undefined
  return (
    <div class="pair-data">
      <div class="pair-choice">
        <select
          aria-label={side === 'left' ? t('Left snapshot', '左侧快照') : t('Right snapshot', '右侧快照')}
          value={snapshot.id}
          onChange={(e) => onPick(e.currentTarget.value)}
        >
          {project.git.snapshots.map((s) => (
            <option key={s.id} value={s.id}>
              {stageTitle(lang, project, s)}
            </option>
          ))}
        </select>
        <span class="mono">{date(lang, snap.at)}</span>
      </div>
      <div class="pair-reading">
        {snap.stars === undefined ? (
          <span class="small-starless">{common.noData[lang]}</span>
        ) : (
          <>
            <Star size={25} class="star" aria-label={common.stars[lang]} />
            {number(snap.stars)}
          </>
        )}
      </div>
      <p dir="auto">{snap.description || snapshot.subject}</p>
      {features && (
        <ul>
          {features.map((feature, i) => (
            <li key={i}>{feature[lang]}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Compare(props: Controller) {
  const { lang, project, state, change } = props
  const t = local(lang)
  const [split, setSplit] = useState(50)
  const left = findSnapshot(project.git, state.left)
  const right = findSnapshot(project.git, state.right)
  const swap = () => change({ left: state.right, right: state.left })
  const panes = [left, right]
  return (
    <div class="compare">
      <div class="pair-presets" role="group" aria-label={t('Quick comparisons', '快速对比')}>
        {(['early', 'first'] as const).map((id) => (
          <button
            key={id}
            aria-pressed={left.id === id && right.id === 'now'}
            onClick={() => change({ left: id, right: 'now' })}
          >
            {common[id][lang]} → {common.now[lang]}
          </button>
        ))}
      </div>
      <div class="pair-head">
        <PairData
          {...props}
          side="left"
          snapshot={left}
          onPick={(s) => (s === state.right ? swap() : change({ left: s }))}
        />
        <button
          class="switch-pair icon-button"
          onClick={swap}
          aria-label={t('Swap snapshots', '交换快照')}
        >
          <ArrowLeftRight size={17} />
        </button>
        <PairData
          {...props}
          side="right"
          snapshot={right}
          onPick={(s) => (s === state.left ? swap() : change({ right: s }))}
        />
      </div>
      <div class="paired-metrics" key={left.id + right.id}>
        {left.sha === right.sha && (
          <p class="reading-note">
            {t(
              'Two observations of the same commit. Every file in these two snapshots is identical.',
              '两条记录指向同一个提交，两份快照中的文件完全相同。',
            )}
          </p>
        )}
        {metrics.map((metric) => {
          const both = panes.map((p) => value(p, metric))
          const max = Math.max(1, ...both.map((x) => x ?? 0))
          return (
            <div class="paired-row" key={metric}>
              <b>{both[0] === undefined ? '—' : number(both[0])}</b>
              <div class="dual-bar left">
                <span style={{ width: ((both[0] ?? 0) / max) * 100 + '%' }} />
              </div>
              <span class="axis">{common[metric][lang]}</span>
              <div class="dual-bar right">
                <span style={{ width: ((both[1] ?? 0) / max) * 100 + '%' }} />
              </div>
              <b>{both[1] === undefined ? '—' : number(both[1])}</b>
            </div>
          )
        })}
        {panes.some((s) => s.manifest?.dependencies !== undefined) && (
          <div class="manifest-paths">
            {panes.map((s) =>
              s.manifest?.dependencies !== undefined ? (
                <a
                  key={s.id}
                  class="inline"
                  href={viewFile(project.repo, s.sha, s.manifest.path)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <bdi>{s.manifest.path}</bdi>
                  <ArrowUpRight size={13} aria-hidden="true" />
                </a>
              ) : (
                <span key={s.id}>—</span>
              ),
            )}
          </div>
        )}
        <p class="metrics-note">
          {panes.some((s) => s.manifest?.dependencies !== undefined) &&
            t('Direct dependencies in the linked manifests only. ', '直接依赖仅统计所列清单。')}
          {t(
            'Each row uses its own scale. A dash means no comparable count.',
            '各行独立缩放，破折号表示没有可比读数。',
          )}{' '}
          <a class="underline" href={pathTo(lang, 'methodology/#source-lines')}>
            {t('Counting rules', '统计口径')}
          </a>
        </p>
      </div>
      <PathComparison
        lang={lang}
        repo={project.repo}
        left={left}
        right={right}
        shared={props.overlaps[pairKey(left.id, right.id)]}
        filter={state.paths}
        onChange={(paths) => change({ paths })}
      />
      <div class="paired-docs" style={{ '--split': split + '%' }}>
        <div class="window-top">
          <ArtifactTabs lang={lang} tab={state.tab} onChange={(tab) => change({ tab })} />
          <label class="split-label">
            {t('Split', '分屏')}
            <input
              type="range"
              min={30}
              max={70}
              value={split}
              aria-label={t('Adjust split', '调整分屏比例')}
              onInput={(e) => setSplit(+e.currentTarget.value)}
            />
          </label>
        </div>
        <div class="archive-pair">
          {panes.map((s) => (
            <div class="pair-pane" key={s.id}>
              <div class="pair-caption">
                {stageTitle(lang, project, s)} · {s.sha.slice(0, 7)}
              </div>
              <ArchivePane
                lang={lang}
                project={project}
                snapshot={s}
                tab={state.tab}
                onChange={(tab) => change({ tab })}
                paired
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function Machine(props: ProjectProps) {
  const { lang, project } = props
  const t = local(lang)
  const [state, setState] = useState<MachineState>(() => initialState(project))
  const current = findSnapshot(project.git, state.stage)
  useEffect(() => {
    const restore = () => {
      setState(readTime(project, new URL(location.href)))
      openEvidence(location.hash)
    }
    restore()
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [project])
  function change(patch: Partial<MachineState>) {
    const next = { ...state, ...patch }
    if (!next.compare) delete next.paths
    setState(next)
    const url = queryUrl(timeQuery(next), location.href)
    url.hash = ''
    if (state.compare !== next.compare) history.pushState(null, '', url)
    else history.replaceState(null, '', url)
  }
  const model = { ...props, state, change }
  return (
    <section id="machine" aria-label={t('Time machine', '时间机器')}>
      <nav class="room-nav" aria-label={t('Exhibit sections', '展品目录')}>
        <button aria-pressed={!state.compare} onClick={() => change({ compare: false })}>
          <History size={18} />
          {t('Time machine', '时间机器')}
        </button>
        <button
          aria-pressed={state.compare}
          onClick={() => {
            if (!state.compare)
              change({ compare: true, left: current.id === 'now' ? 'early' : current.id, right: 'now' })
          }}
        >
          <Columns2 size={17} />
          {t('Then vs. now', '今昔对比')}
        </button>
        <a href="#growth">
          <ChartColumn size={17} />
          {t('Growth', '增长记录')}
        </a>
        <a href="#story">
          <BookOpen size={17} />
          {t('Story', '成长故事')}
        </a>
        <a href="#sources">
          <FileSearch size={17} />
          {common.sources[lang]}
        </a>
      </nav>
      {project.git.separateHistory && (
        <p class="ancestry">
          {t(
            'This repository changed Git histories. Commits and author IDs on each side have separate roots.',
            '这个仓库的 Git 历史发生过切换。前后两段的提交和作者标识分别统计，不能视为连续增长。',
          )}
        </p>
      )}
      {state.compare ? (
        <Compare {...model} />
      ) : (
        <div class="console">
          <Transport {...model} />
          <div class="console-body">
            <StageData {...props} snapshot={current} />
            <ArchivePane
              {...props}
              snapshot={current}
              tab={state.tab}
              onChange={(tab) => change({ tab })}
            />
          </div>
        </div>
      )}
      <div class="machine-tail">
        <span>
          {t(
            'Only documented snapshots are shown. Spacing is by step, not elapsed time.',
            '仅展示有据可查的快照。间距表示步骤，不代表真实时长。',
          )}
        </span>
        {state.compare ? (
          <button class="link-button" onClick={() => change({ compare: false })}>
            <History size={16} />
            {t('Back to the timeline', '回到时间轴')}
          </button>
        ) : (
          <button
            class="link-button"
            onClick={() =>
              change({
                compare: true,
                left: state.stage === 'now' ? 'early' : state.stage,
                right: 'now',
              })
            }
          >
            <FastForward size={16} />
            {t('Compare with latest', '与最新快照对比')}
          </button>
        )}
      </div>
    </section>
  )
}
