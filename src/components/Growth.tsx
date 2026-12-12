import { useEffect, useState } from 'preact/hooks'
import { ArrowUpRight, ChartNoAxesColumn, CircleHelp } from 'lucide-preact'
import { date, local, number, timestamp } from '../lib/words'
import { pathTo } from '../lib/paths'
import { sum } from '../lib/time'
import type { Lang, StarArchive } from '../lib/schema'

interface GrowthProps {
  lang: Lang
  archive: StarArchive
  events: { date: string; text: string; url: string }[]
}

export function Growth({ lang, archive, events }: GrowthProps) {
  const t = local(lang)
  const { next30, monthly, eligible, through, milestones, query } = archive.growth
  const [period, setPeriod] = useState<'days' | 'months'>('days')
  const [selected, setSelected] = useState<number>()
  const [hovered, setHovered] = useState<number>()
  const days = period === 'days' || monthly.length === 0
  const series = days ? next30 : monthly.map((x) => x[1])
  const peak = Math.max(...series)
  const peakIndex = series.indexOf(peak)
  const pinned = selected ?? peakIndex
  const index = hovered ?? pinned
  const marked = monthly.flatMap(([month], i) =>
    events.some((e) => e.date.startsWith(month)) ? [i] : [],
  )
  const inMonth = !days ? events.filter((e) => e.date.startsWith(monthly[pinned][0])) : []
  useEffect(() => {
    const restore = () => {
      const month = new URL(location.href).searchParams.get('month')
      const i = monthly.findIndex(([id]) => id === month)
      setPeriod(i >= 0 ? 'months' : 'days')
      setSelected(i >= 0 ? i : undefined)
      setHovered(undefined)
    }
    restore()
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [monthly])
  function focusPeriod(mode: 'days' | 'months', i?: number) {
    setPeriod(mode)
    setSelected(i)
    setHovered(undefined)
    const url = new URL(location.href)
    if (mode === 'months') {
      const target = i ?? monthly.reduce((best, row, idx) => (row[1] > monthly[best][1] ? idx : best), 0)
      url.searchParams.set('month', monthly[target][0])
    } else url.searchParams.delete('month')
    url.hash = 'growth'
    history.replaceState(null, '', url)
  }
  const heading = days ? t('30 days', '30 天') : t('By month', '按月查看')
  const day = (i: number) => new Date(Date.parse(archive.at) + i * 86400000).toISOString()
  const label = (i: number) =>
    days ? t(`Day ${i + 1}`, `第 ${i + 1} 天`) : date(lang, monthly[i][0] + '-01', 'month')
  const caption = days
    ? timestamp(day(index)) + ' – ' + timestamp(day(index + 1))
    : monthly[index][0] + ' UTC'
  const when = days
    ? t('30 consecutive 24-hour intervals starting ', '从以下时刻起，连续记录 30 个 24 小时区间 ') +
      timestamp(archive.at)
    : t('Archived calendar months through ', '归档月份截至 ') +
      date(lang, new Date(Date.parse(through) - 1).toISOString(), 'month')
  const peakLabel = t('Peak', '峰值')
  return (
    <div class="growth">
      <div class="growth-head">
        <div>
          <div class="eyebrow">
            <ChartNoAxesColumn size={16} />
            {t('Public activity', '公开活动')}
          </div>
          <h2>{days ? t('The next 30 days', '接下来的 30 天') : t('A longer view', '长期变化')}</h2>
        </div>
        <div class="period" role="group" aria-label={t('Chart period', '图表时间范围')}>
          {(['days', 'months'] as const).map((key) => (
            <button
              key={key}
              aria-pressed={period === key}
              disabled={key === 'months' && !monthly.length}
              onClick={() => focusPeriod(key)}
            >
              {key === 'days' ? t('30 days', '30 天') : t('By month', '按月查看')}
            </button>
          ))}
        </div>
      </div>
      <div class="plot-box">
        <div class="plot-figures">
          <div>
            <strong>{number(sum(series))}</strong>
            <span>
              {t(sum(series) === 1 ? 'recorded star event' : 'recorded star events', '次公开加星记录')}
            </span>
          </div>
          <div class="plot-selection" aria-live="polite">
            <b>
              {label(index)}
              {peak > 0 && series[index] === peak ? ' · ' + peakLabel : ''}
            </b>
            <span>
              {number(series[index])} {t(series[index] === 1 ? 'event' : 'events', '次')}
            </span>
          </div>
        </div>
        <div class="plot-wrap">
          <div class="y-labels" aria-hidden="true">
            <span>{peak ? number(peak) : ''}</span>
            <span>{peak > 1 ? number(peak / 2) : ''}</span>
            <span>0</span>
          </div>
          <div class="plot" style={{ '--samples': series.length }}>
            {series.map((value, i) => (
              <span
                key={i}
                class={[i === index ? 'selected' : '', !days && marked.includes(i) ? 'marked' : ''].join(
                  ' ',
                )}
                style={{ height: (peak ? (100 * value) / peak : 0) + '%' }}
              />
            ))}
            <input
              type="range"
              min="0"
              max={series.length - 1}
              value={pinned}
              aria-label={t('Explore recorded star events', '浏览公开加星记录') + ' · ' + heading}
              aria-valuetext={label(pinned) + ' · ' + number(series[pinned])}
              onInput={(e) => {
                setHovered(undefined)
                setSelected(+e.currentTarget.value)
              }}
              onKeyDown={() => setHovered(undefined)}
              onChange={(e) => {
                if (!days) focusPeriod('months', +e.currentTarget.value)
              }}
              onPointerLeave={() => setHovered(undefined)}
              title={caption}
              onPointerMove={(event) => {
                if (event.pointerType !== 'mouse' || event.buttons !== 0) return
                const { x, width } = event.currentTarget.getBoundingClientRect()
                setHovered(
                  Math.max(
                    0,
                    Math.min(
                      series.length - 1,
                      Math.floor(((event.clientX - x) / width) * series.length),
                    ),
                  ),
                )
              }}
            />
          </div>
          <div class="x-labels" aria-hidden="true">
            {[0, Math.floor((series.length - 1) / 2), series.length - 1].map((i) => (
              <span key={i}>{label(i)}</span>
            ))}
          </div>
        </div>
        <p class="chart-hint">{when}</p>
        {!days && marked.length > 0 && (
          <div class="event-notes">
            <div
              class="event-picks"
              role="group"
              aria-label={t('Months with a historical event', '有历史节点的月份')}
            >
              <span class="kicker">{t('On the timeline', '历史节点')}</span>
              {marked.map((i) => (
                <button key={i} aria-pressed={i === pinned} onClick={() => focusPeriod('months', i)}>
                  {label(i)}
                </button>
              ))}
            </div>
            {inMonth.length > 0 ? (
              <div class="event-reading" aria-live="polite">
                {inMonth.map((e) => (
                  <a key={e.date + e.url} href={e.url} target="_blank" rel="noopener noreferrer">
                    <time dateTime={e.date}>{date(lang, e.date)}</time> {e.text}{' '}
                    <ArrowUpRight size={14} />
                  </a>
                ))}
                <p>
                  {t(
                    'The date gives context. It cannot explain the change on its own.',
                    '历史日期提供背景，不能单凭时间推断增长原因。',
                  )}
                </p>
              </div>
            ) : (
              <p>
                {t(
                  'Select a marked month to see the events and sources from that time.',
                  '选择标记的月份，查看当时的事件和出处。',
                )}
              </p>
            )}
          </div>
        )}
        {!eligible && days && (
          <p class="chart-warning">
            {t(
              'The archive has missing hours in this window. Only observed events are shown.',
              '这段时间存在缺档。这里只显示已归档的事件。',
            )}
          </p>
        )}
        <div class="plot-note">
          <p>
            <CircleHelp size={15} aria-hidden="true" />{' '}
            {t(
              'Each event records a star added. The archive can miss activity and does not subtract unstars.',
              '每条事件记录一次加星。档案可能有遗漏，也不会扣除后来取消的星。',
            )}
          </p>
          <a href={pathTo(lang, 'methodology/#events')} class="inline">
            {t('Method', '统计方法')} <ArrowUpRight size={14} />
          </a>
          <a href={query} class="inline" target="_blank" rel="noopener noreferrer">
            SQL <ArrowUpRight size={14} />
          </a>
        </div>
      </div>
      <details class="events-table">
        <summary>
          {t('View the data and cumulative event milestones', '查看数据表与累计事件里程碑')}
        </summary>
        <div class="tabular">
          <table>
            <caption>{t('Recorded activity per interval', '各时段的公开加星记录')}</caption>
            <thead>
              <tr>
                <th>{days ? t('Start (UTC)', '开始时间 (UTC)') : t('Month (UTC)', '月份 (UTC)')}</th>
                <th>{t('Events', '事件数')}</th>
              </tr>
            </thead>
            <tbody>
              {series.map((value, i) => (
                <tr key={i}>
                  <td>{days ? day(i).slice(0, 19).replace('T', ' ') : monthly[i][0]}</td>
                  <td>{number(value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <table>
            <caption>{t('Cumulative star events', '累计加星事件')}</caption>
            <thead>
              <tr>
                <th>{t('Event number', '事件序号')}</th>
                <th>{t('Recorded at', '记录时间')}</th>
              </tr>
            </thead>
            <tbody>
              {milestones.length ? (
                milestones.map(([value, at]) => (
                  <tr key={value}>
                    <td>{number(value)}</td>
                    <td>{timestamp(at)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={2}>
                    {t('Fewer than 100 recorded events.', '记录到的加星事件未满 100 次。')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}
