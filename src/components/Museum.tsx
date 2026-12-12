import { useEffect, useRef, useState } from 'preact/hooks'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ArrowUpDown,
  Check,
  ChevronDown,
  LayoutGrid,
  List,
  Search as SearchIcon,
  Shuffle,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-preact'
import { lazy, Suspense } from 'preact/compat'
import { findArchived, parseRepository } from '../lib/explorer'
import { color, Disk, Spark, Stamp, TinyStar } from './Art'
import {
  emptySearch,
  readSearch,
  selectItems,
  sortKeys,
  type CatalogItem,
  type Search,
  type SortKey,
} from '../lib/museum'
import { categories, common, date, local, number } from '../lib/words'
import { projectPath, pathTo, queryUrl } from '../lib/paths'
import type { Lang } from '../lib/schema'
import '../styles/museum.css'

interface Props {
  lang: Lang
  items: CatalogItem[]
  computer: string
}

const OnlineReport = lazy(async () => ({ default: (await import('./Explorer')).OnlineReport }))
const featured = ['react', 'vue', 'svelte', 'deno', 'ollama', 'home-assistant']
const choices = {
  curated: { en: 'Curator’s picks', zh: '馆长精选' },
  stars: { en: 'Most stars now', zh: '最新星数最多' },
  fewest: { en: 'Fewest stars then', zh: '早期星数最少' },
  oldest: { en: 'Oldest first', zh: '年代从早到晚' },
  newest: { en: 'Newest first', zh: '年代从晚到早' },
  name: { en: 'Name A–Z', zh: '名称 A–Z' },
}

function Monitor({ lang, items, computer }: Props) {
  const t = local(lang)
  const [index, setIndex] = useState(0)
  const item = items[index]
  const move = (step: number) => setIndex((n) => (n + step + items.length) % items.length)
  const value = item.then
  const when = date(lang, item.at)
  return (
    <div class="feature">
      <div class="computer">
        <Spark className="glint g1" />
        <Spark className="glint g2" />
        <Spark className="glint g3" />
        <TinyStar className="glint g4" />
        <img src={computer} width="1448" height="1086" alt="" fetchpriority="high" />
        <a class="crt" href={projectPath(lang, item.slug)} title={item.hook}>
          <span class="display" key={item.slug}>
            <span class="crt-stamp" style={{ color: color(item.slug) }}>
              <Stamp slug={item.slug} />
            </span>
            <span class={`crt-name ${item.name.length > 8 ? 'compact' : ''}`}>
              <span class={item.name.length >= 11 ? 'sr-only' : ''}>{item.name} </span>
              <TinyStar />
              {number(value)}
              <span class="sr-only">{' ' + t(value === 1 ? 'star' : 'stars', '颗星')}</span>
            </span>
            <span class="crt-time">{when}</span>
            <span class="sr-only">{common.open[lang]}</span>
          </span>
        </a>
      </div>
      <div class="feature-pager">
        <button
          class="icon-button"
          aria-label={t('Previous exhibit', '上一件展品')}
          onClick={() => move(-1)}
        >
          <ArrowLeft size={18} />
        </button>
        <div class="feature-caption" aria-live="polite" aria-atomic="true">
          <a href={projectPath(lang, item.slug)}>
            <strong>{item.name}</strong>
            <span>
              <Star class="star" size={15} aria-label={common.stars[lang]} />
              {number(item.then)}
              <ArrowRight aria-hidden="true" size={14} />
              {number(item.now)}
            </span>
            <ArrowUpRight aria-hidden="true" size={16} />
            <span class="sr-only">{common.open[lang]}</span>
          </a>
        </div>
        <button class="icon-button" aria-label={t('Next exhibit', '下一件展品')} onClick={() => move(1)}>
          <ArrowRight size={18} />
        </button>
      </div>
    </div>
  )
}

export function Card({ item, lang }: { item: CatalogItem; lang: Lang }) {
  const t = local(lang)
  return (
    <a class="exhibit-card" href={projectPath(lang, item.slug)}>
      <div class="card-top">
        <Disk slug={item.slug} />
        <div class="card-title">
          <div class="card-date">
            {date(lang, item.at, 'month')} <span>·</span>{' '}
            {item.matchedTo ? t('Same hour', '同期档案') : categories[item.category][lang]}
          </div>
          <h3>{item.name}</h3>
        </div>
        <ArrowUpRight class="card-arr" size={21} strokeWidth={1.7} aria-hidden="true" />
      </div>
      <p class="card-hook">{item.hook}</p>
      <div class="card-bottom">
        <span class="figures" title={date(lang, item.at) + ' → ' + date(lang, item.captured)}>
          <Star class="star" aria-label={common.stars[lang]} size={16} />
          <span>
            <span class="sr-only">{t('Then ', '当时 ')}</span>
            {number(item.then)}
          </span>
          <ArrowRight aria-hidden="true" size={16} />
          <strong>
            <span class="sr-only">{t('Now ', '现在 ')}</span>
            {number(item.now)}
          </strong>
        </span>
        {item.languages.length > 0 && <span class="card-language">{item.languages[0]}</span>}
      </div>
    </a>
  )
}

export default function Museum(props: Props) {
  const { lang, items } = props
  const t = local(lang)
  const [search, setSearch] = useState<Search>(emptySearch)
  const [list, setList] = useState(false)
  const [showFilters, setShowFilters] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const composing = useRef(false)
  const [expanded, setExpanded] = useState(false)
  const [suggest, setSuggest] = useState(false)
  const [highlight, setHighlight] = useState(-1)
  const [repository, setRepository] = useState('')
  const online = useRef<HTMLDivElement>(null)
  const picks = featured.flatMap((slug) => items.filter((x) => x.slug === slug))
  const term = search.q.trim()
  const repo = parseRepository(term)
  const known = repo
    ? findArchived(items, repo)
    : items.find((item) =>
        [item.name, item.slug].some((name) => name.toLowerCase() === term.toLowerCase()),
      )
  const remote = repo !== null && !known
  const matches = known ? [known] : selectItems(items, { ...emptySearch, q: term })
  const options = term && !remote ? matches.slice(0, 4) : []
  const open = suggest && options.length > 0
  const full = expanded || !!(term && !remote)
  const results = full
    ? selectItems(known ? [known] : items, { ...search, q: known || remote ? '' : term })
    : picks
  useEffect(() => {
    if (repository) {
      online.current?.focus({ preventScroll: true })
      online.current?.scrollIntoView({ block: 'start' })
    }
  }, [repository])

  const active = !!((term && !remote) || search.year || search.category || search.code)
  const filterCount = Number(!!search.year) + Number(!!search.code)
  const years = [...new Set(items.map((item) => item.at.slice(0, 4)))].sort()
  const codes = [...new Set(items.flatMap((item) => item.languages))].sort((a, b) =>
    a.localeCompare(b, 'en'),
  )

  useEffect(() => {
    function navigate() {
      const url = new URL(location.href)
      const params = readSearch(url, items)
      setRepository('')
      setSuggest(false)
      setExpanded(
        url.searchParams.get('show') === 'all' ||
          !!(
            params.year ||
            params.code ||
            params.category ||
            params.sort !== 'curated' ||
            url.searchParams.get('view') === 'list'
          ),
      )
      setSearch(params)
      setShowFilters(!!(params.year || params.code))
      setList(url.searchParams.get('view') === 'list')
    }
    const keydown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        !e.isComposing &&
        !document.querySelector('dialog[open]') &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !(
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement ||
          e.target instanceof HTMLSelectElement
        )
      ) {
        e.preventDefault()
        input.current?.focus()
      }
    }
    navigate()
    window.addEventListener('popstate', navigate)
    window.addEventListener('keydown', keydown)
    return () => {
      window.removeEventListener('popstate', navigate)
      window.removeEventListener('keydown', keydown)
    }
  }, [items])

  function update(patch: Partial<Search>, asList = list) {
    const next = { ...search, ...patch }
    if (patch.q !== undefined) setRepository('')
    setSearch(next)
    setList(asList)
    const selected = findArchived(items, parseRepository(next.q) ?? '')
    const url = queryUrl(
      {
        // Only share local search terms. Never copy a pasted URL or arbitrary credentials into history.
        q:
          selected?.slug ??
          (/^[\p{L}\p{N}. _+#-]{1,120}$/u.test(next.q) &&
          selectItems(items, { ...emptySearch, q: next.q }).length
            ? next.q
            : ''),
        category: next.category,
        language: next.code,
        year: next.year,
        sort: next.sort === 'curated' ? '' : next.sort,
        view: asList ? 'list' : '',
      },
      location.href,
    )
    if (patch.q !== undefined) url.hash = ''
    history.replaceState(null, '', url)
  }

  const random = () => {
    const pool = full && results.length ? results : items
    location.assign(projectPath(lang, pool[Math.floor(Math.random() * pool.length)].slug))
  }
  const showAll = () => {
    setRepository('')
    setExpanded(true)
    setSearch(emptySearch)
    setList(false)
    setShowFilters(false)
    history.pushState(null, '', pathTo(lang, '?show=all#collection'))
    requestAnimationFrame(() => document.getElementById('collection-title')?.focus())
    document.getElementById('collection')?.scrollIntoView()
  }
  const explore = () => {
    const choice = open && highlight >= 0 ? options[highlight] : known
    setSuggest(false)
    if (choice) return location.assign(projectPath(lang, choice.slug))
    if (remote) {
      setRepository(repo)
      online.current?.scrollIntoView()
      return
    }
    if (!term) return showAll()
    if (!matches.length) {
      input.current?.focus()
      return
    }
    document.getElementById('collection-title')?.focus({ preventScroll: true })
    document.getElementById('collection')?.scrollIntoView()
  }

  return (
    <>
      <section class="hero dots" aria-labelledby="slogan">
        <div class="wrap hero-inner">
          <div class="hero-text">
            <div class="eyebrow">
              <Spark />
              {t('An interactive museum of open source', '一座可以互动的开源历史博物馆')}
            </div>
            <h1 id="slogan">
              {lang === 'en' ? (
                <>
                  Every great repository
                  <br />
                  started with <em>zero stars.</em>
                </>
              ) : (
                <>
                  每个伟大的仓库，
                  <br />
                  都从<em>零颗星</em>开始。
                </>
              )}
            </h1>
            <p class="lead">
              {t(
                'Visit famous projects before they reached 100 stars, or trace the first commit of any public GitHub repository.',
                '看看知名项目在百星之前长什么样，或输入任意公开 GitHub 仓库地址，追溯它的第一次提交。',
              )}
            </p>
            <form
              role="search"
              class="launch"
              onSubmit={(e) => {
                e.preventDefault()
                if (!composing.current) explore()
              }}
            >
              <div class="launch-bar">
                <SearchIcon size={20} aria-hidden="true" />
                <input
                  type="search"
                  role="combobox"
                  list={undefined}
                  autoComplete="off"
                  spellcheck={false}
                  autoCapitalize="off"
                  aria-label={t(
                    'Search the collection or paste a public GitHub URL',
                    '搜索馆藏或粘贴公开 GitHub 仓库地址',
                  )}
                  aria-expanded={open}
                  aria-controls="matches"
                  aria-autocomplete="list"
                  aria-activedescendant={open && highlight >= 0 ? 'match-' + highlight : undefined}
                  placeholder={t('Search or paste a GitHub URL', '搜索项目或粘贴 GitHub 网址')}
                  ref={input}
                  onCompositionStart={() => {
                    composing.current = true
                  }}
                  onCompositionEnd={() => {
                    composing.current = false
                  }}
                  value={search.q}
                  onInput={(e) => {
                    setHighlight(-1)
                    setSuggest(true)
                    update({ q: e.currentTarget.value })
                  }}
                  onFocus={() => setSuggest(true)}
                  onClick={() => setSuggest(true)}
                  onBlur={() => {
                    setSuggest(false)
                    setHighlight(-1)
                  }}
                  onKeyDown={(e) => {
                    if (e.isComposing) return
                    if (e.key === 'Escape' && suggest) {
                      e.preventDefault()
                      setSuggest(false)
                      setHighlight(-1)
                    }
                    if (options.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
                      e.preventDefault()
                      setSuggest(true)
                      setHighlight(
                        e.key === 'ArrowDown'
                          ? (highlight + 1) % options.length
                          : highlight <= 0
                            ? options.length - 1
                            : highlight - 1,
                      )
                    }
                  }}
                />
                {!term && <kbd>/</kbd>}
                <button class="button solid" type="submit">
                  {t('Explore', '探索')} <ArrowRight size={17} aria-hidden="true" />
                </button>
              </div>
              <div
                id="matches"
                role="listbox"
                hidden={!open}
                aria-label={t('Matching exhibits', '匹配的展品')}
              >
                {options.map((option, i) => (
                  <div
                    key={option.slug}
                    id={'match-' + i}
                    role="option"
                    aria-selected={highlight === i}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => location.assign(projectPath(lang, option.slug))}
                  >
                    <Disk slug={option.slug} />
                    <strong>{option.name}</strong>
                    <span>{option.repo}</span>
                    <ArrowUpRight size={16} aria-hidden="true" />
                  </div>
                ))}
              </div>
            </form>
            {remote ? (
              <p class="request-hint" role="status">
                {t(
                  'Explore will contact GitHub for the root and latest commits.',
                  '点击探索，将向 GitHub 查询根提交与最新提交。',
                )}
              </p>
            ) : term && !matches.length ? (
              <p class="request-hint" role="status">
                {t(
                  'No match. Try owner/repo or a public https://github.com/ URL.',
                  '未找到馆藏。试试 owner/repo 或公开的 https://github.com/ 网址。',
                )}
              </p>
            ) : (
              <div class="examples">
                {t('Try', '试试')}
                {picks.slice(0, 3).map((x) => (
                  <a key={x.slug} href={projectPath(lang, x.slug)}>
                    {x.name}
                  </a>
                ))}
                <button onClick={random}>
                  <Shuffle size={15} aria-hidden="true" /> {common.random[lang]}
                </button>
              </div>
            )}
          </div>
          <Monitor {...props} items={picks} />
        </div>
      </section>

      {repository && (
        <div class="wrap home-report" tabIndex={-1} ref={online}>
          <Suspense fallback={<p role="status">{t('Opening repository…', '正在打开仓库…')}</p>}>
            <OnlineReport
              key={repository}
              lang={lang}
              repo={repository}
              index={items}
              onClose={() => {
                update({ q: '' })
                input.current?.focus()
              }}
            />
          </Suspense>
        </div>
      )}
      <section
        class={full ? 'wrap museum' : 'wrap museum featured'}
        id="collection"
        aria-labelledby="collection-title"
      >
        <div class="collection-head">
          <div class="collection-name">
            <h2 id="collection-title" tabIndex={-1}>
              {full ? t('The collection', '全部馆藏') : t('Featured projects', '精选项目')}
            </h2>
            {full && (
              <span class="item-count" role="status">
                {active ? results.length + ' / ' : ''}
                {items.length}
                <span class="sr-only">{t(' exhibits', ' 件展品')}</span>
              </span>
            )}
          </div>
          {!full ? (
            <a
              class="inline see-all"
              href={pathTo(lang, '?show=all#collection')}
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault()
                  showAll()
                }
              }}
            >
              {t('View all ' + items.length, '查看全部 ' + items.length + ' 个')}
              <ArrowRight size={18} aria-hidden="true" />
            </a>
          ) : (
            <div class="collection-tools">
              <button
                class={`control filter-trigger ${filterCount ? 'filtered' : ''}`}
                aria-expanded={showFilters}
                aria-controls="extra-filters"
                onClick={() => setShowFilters(!showFilters)}
              >
                <SlidersHorizontal size={16} aria-hidden="true" />
                {t('Filters', '筛选')} {filterCount > 0 && <span>{filterCount}</span>}
              </button>
              <label class="control sorting">
                <ArrowUpDown size={16} aria-hidden="true" />
                <span>{choices[search.sort][lang]}</span>
                <ChevronDown size={15} aria-hidden="true" />
                <select
                  aria-label={t('Sort exhibits', '展品排序')}
                  value={search.sort}
                  onChange={(e) => update({ sort: e.currentTarget.value as SortKey })}
                >
                  {sortKeys.map((key) => (
                    <option key={key} value={key}>
                      {choices[key][lang]}
                    </option>
                  ))}
                </select>
              </label>
              <div class="view-switch">
                <button
                  class="icon-button"
                  aria-label={t('Grid view', '网格视图')}
                  aria-pressed={!list}
                  onClick={() => update({}, false)}
                >
                  <LayoutGrid size={17} />
                </button>
                <button
                  class="icon-button"
                  aria-label={t('List view', '列表视图')}
                  aria-pressed={list}
                  onClick={() => update({}, true)}
                >
                  <List size={18} />
                </button>
              </div>
            </div>
          )}
        </div>
        {full && (
          <>
            <div id="extra-filters" hidden={!showFilters}>
              <div class="extra-filters">
                <label>
                  {t('Early source language', '早期源码语言')}
                  <select value={search.code} onChange={(e) => update({ code: e.currentTarget.value })}>
                    <option value="">{t('All languages', '所有语言')}</option>
                    {codes.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t('Snapshot year', '快照年份')}
                  <select value={search.year} onChange={(e) => update({ year: e.currentTarget.value })}>
                    <option value="">{t('All years', '所有年份')}</option>
                    {years.map((year) => (
                      <option key={year} value={year}>
                        {year}
                      </option>
                    ))}
                  </select>
                </label>
                <button class="link-button" onClick={() => update(emptySearch)}>
                  <X size={15} />
                  {t('Reset', '重置')}
                </button>
                <button class="link-button" onClick={() => setShowFilters(false)}>
                  <Check size={16} />
                  {t('Done', '收起')}
                </button>
              </div>
            </div>
            <div class="categories" role="group" aria-label={t('Browse by category', '按分类浏览')}>
              <button aria-pressed={!search.category} onClick={() => update({ category: '' })}>
                {t('All', '全部')}
              </button>
              {Object.entries(categories).map(([key, title]) => (
                <button
                  key={key}
                  aria-pressed={search.category === key}
                  onClick={() => update({ category: key })}
                >
                  {title[lang]}
                </button>
              ))}
              {items.some((x) => x.matchedTo) && (
                <button
                  aria-pressed={search.category === 'peers'}
                  onClick={() => update({ category: 'peers' })}
                >
                  {t('Contemporaries', '同期档案')}
                </button>
              )}
            </div>
            {search.category === 'peers' && (
              <p class="peer-note prose">
                {t(
                  'From the same archive hour as a famous project. Matched by language, age and star count before we looked at their later activity.',
                  '与知名项目出现在同一小时档案中。我们先按语言、仓库年龄和星数选定，再查看它们后来的发展。',
                )}{' '}
                <a href={pathTo(lang, 'methodology/#contemporaries')}>
                  {t('Selection method', '选取方法')}
                </a>
              </p>
            )}
          </>
        )}
        {results.length ? (
          <div class={list ? 'gallery list' : 'gallery'}>
            {results.map((item) => (
              <Card key={item.slug} item={item} lang={lang} />
            ))}
          </div>
        ) : (
          <div class="empty">
            <SearchIcon size={24} />
            <h3>{t('No matching exhibits', '没有找到相符的展品')}</h3>
            <p>
              {t(
                'Try a project name, a language, or a different year.',
                '换个项目名称、语言或年份试试看。',
              )}
            </p>
            <button
              class="button small"
              onClick={() => {
                update(emptySearch)
                input.current?.focus()
              }}
            >
              {t('Clear search and filters', '清空搜索与筛选')}
            </button>
          </div>
        )}
        {active && results.length > 0 && (
          <div class="filtered-foot">
            <button class="link-button" onClick={() => update(emptySearch)}>
              {t('Show the entire collection', '查看全部馆藏')} <X size={15} />
            </button>
          </div>
        )}
        <div class="museum-note">
          <span>
            {t(
              'Stars compare an archived reading with the latest recorded count.',
              '星数对比取自当时的公开记录与最近一次采集。',
            )}
          </span>
          <a href={pathTo(lang, 'methodology/')} class="inline">
            {t('How we verify snapshots', '了解快照如何核验')} <ArrowUpRight size={15} />
          </a>
        </div>
      </section>
    </>
  )
}
