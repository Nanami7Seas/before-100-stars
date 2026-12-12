import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { Check, Copy, Download, Share2, X } from 'lucide-preact'
import { base, projectPath } from '../lib/paths'
import { pairKey, isPathScope } from '../lib/tree'
import type { Lang } from '../lib/schema'
import { common, local } from '../lib/words'
import {
  height,
  width,
  paintPoster,
  comparisonPoster,
  type projectPosters,
  type Poster,
} from '../lib/poster'
import '../styles/share.css'

interface ShareProps {
  lang: Lang
  main: Poster
  filename: string
  stages?: Record<string, Poster>
  readings?: ReturnType<typeof projectPosters>['readings']
  overlaps?: Record<string, number>
  growth?: Poster
  slug?: string
  permalink?: string
  label?: string
}

async function loadImage(src: string) {
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}

export function Share({
  lang,
  main,
  stages,
  growth,
  readings,
  overlaps,
  slug,
  filename,
  permalink,
  label,
}: ShareProps) {
  const t = local(lang)
  const modal = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [url, setUrl] = useState('')
  const [frame, setFrame] = useState('main')
  const [feedback, setFeedback] = useState('')
  const [png, setPng] = useState<'loading' | 'error' | Blob>('loading')
  const [attempt, setAttempt] = useState(0)
  const [active, setActive] = useState<string>()
  const [pair, setPair] = useState<Poster>()
  const frames: Record<string, string> = {
    main: !slug
      ? t('Overview', '概览')
      : pair
        ? t('Selected pair', '所选快照')
        : t('Then vs. now', '今昔对比'),
  }
  if (active) frames.snapshot = t('This snapshot', '当前快照')
  if (growth) frames.growth = t('30 days', '30 天活动')
  if (slug) frames.embed = t('README badge', 'README 徽章')
  let poster = pair || main
  if (frame === 'snapshot' && stages && active) poster = stages[active]
  if (frame === 'growth' && growth) poster = growth
  const embed = frame === 'embed'
  const badgeSrc = base + 'badges/' + slug + '.svg'
  const readme =
    url &&
    slug &&
    `[![Before 100 Stars · ${main.title}](${new URL(badgeSrc, url).href})](${new URL(projectPath(lang, slug), url).href})`
  const localOnly = url && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname)
  let linkUrl = url
  if (url && frame === 'growth' && slug) linkUrl = new URL(projectPath(lang, slug) + '#growth', url).href
  if (url && slug && frame === 'main' && !pair && !new URL(url).hash)
    linkUrl = new URL(projectPath(lang, slug) + '?view=compare&left=early&right=now', url).href
  const copyText = embed ? readme || '' : linkUrl
  const source = linkUrl
  useLayoutEffect(() => {
    if (!url || embed || !canvas.current) return
    let stale = false
    setPng('loading')
    const fonts = [
      '550 78px "Newsreader Variable"',
      '680 58px "DM Sans Variable"',
      '400 19px "IBM Plex Mono"',
      '400 36px Silkscreen',
    ]
    Promise.all([
      loadImage(base + 'art/studio.webp'),
      loadImage(base + 'mark.svg'),
      ...fonts.map((s) => document.fonts.load(s)),
    ])
      .then(([studio, mark]) => {
        if (stale) return
        const target = canvas.current
        const ctx = target?.getContext('2d')
        if (!target || !ctx) throw new Error('No canvas')
        paintPoster(ctx, poster, source, studio, mark)
        // Encode before enabling Save so the download uses the original user gesture.
        target.toBlob((image) => {
          if (!stale) setPng(image ?? 'error')
        }, 'image/png')
      })
      .catch(() => {
        if (!stale) setPng('error')
      })
    return () => {
      stale = true
    }
  }, [url, source, poster, embed, attempt])
  const open = () => {
    const current = new URL(location.href)
    const link = new URL(current.pathname, current.origin)
    if (slug) {
      for (const key of ['stage', 'tab', 'view', 'left', 'right', 'month', 'paths']) {
        const value = current.searchParams.get(key)
        if (value && /^[\w-]{1,30}$/.test(value)) link.searchParams.set(key, value)
      }
      if (
        ['#story', '#growth', '#sources', '#contemporary', '#june-2018'].includes(current.hash) ||
        (stages && current.hash.startsWith('#proof-') && Object.hasOwn(stages, current.hash.slice(7)))
      )
        link.hash = current.hash
      const id = link.searchParams.get('stage') || 'early'
      const split = link.searchParams.get('view') === 'compare'
      setActive(stages && Object.hasOwn(stages, id) && !split ? id : undefined)
      const left = link.searchParams.get('left') || 'early'
      const right = link.searchParams.get('right') || 'now'
      setPair(
        split &&
          readings &&
          left !== right &&
          Object.hasOwn(readings, left) &&
          Object.hasOwn(readings, right)
          ? comparisonPoster(
              lang,
              main.title,
              readings[left],
              readings[right],
              isPathScope(link.searchParams.get('paths')) ? overlaps?.[pairKey(left, right)] : undefined,
            )
          : undefined,
      )
    }
    setUrl(permalink ? new URL(permalink, current).href : link.href)
    setFeedback('')
    setFrame(
      slug &&
        !link.hash &&
        link.searchParams.has('stage') &&
        link.searchParams.get('view') !== 'compare' &&
        stages &&
        Object.hasOwn(stages, link.searchParams.get('stage')!)
        ? 'snapshot'
        : 'main',
    )
    modal.current?.showModal()
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(copyText)
      setFeedback('copied')
    } catch {
      input.current?.select()
      setFeedback('manual')
    }
  }
  const download = () => {
    if (typeof png === 'string') return
    const link = document.createElement('a')
    try {
      const cardName =
        filename +
        (frame === 'snapshot'
          ? '-' + active
          : frame === 'growth'
            ? '-activity'
            : pair
              ? '-comparison'
              : '')
      link.download = `before-100-stars-${cardName}.png`
      link.href = URL.createObjectURL(png)
      link.hidden = true
      modal.current?.append(link)
      link.click()
    } catch {
      setFeedback('failed')
    } finally {
      link.remove()
      const href = link.href
      if (href) setTimeout(() => URL.revokeObjectURL(href), 60_000)
    }
  }
  const send = async () => {
    try {
      await navigator.share({
        url: linkUrl,
        title: 'Before 100 Stars',
        text: poster.title + ' · ' + poster.feature,
      })
    } catch (error) {
      if ((error as Error).name !== 'AbortError') setFeedback('failed')
    }
  }
  return (
    <>
      <button
        class="button small share-btn"
        onClick={(event) => {
          // WebKit leaves mouse-clicked buttons unfocused. Give the native dialog
          // the right element to restore when Escape or the Close button is used.
          event.currentTarget.focus({ preventScroll: true })
          open()
        }}
      >
        <Share2 size={16} aria-hidden="true" />
        {label || common.share[lang]}
      </button>
      <dialog
        class="share-sheet"
        ref={modal}
        aria-label={common.share[lang]}
        onClose={() => {
          setUrl('')
          setPng('loading')
        }}
      >
        {url && (
          <>
            <div class="share-head">
              <h2>{label || t('Share this exhibit', '分享这件展品')}</h2>
              <button
                class="icon-button"
                onClick={() => modal.current?.close()}
                aria-label={common.close[lang]}
              >
                <X size={21} />
              </button>
            </div>
            {Object.keys(frames).length > 1 && (
              <div class="share-tabs">
                {Object.entries(frames).map(([key, title]) => (
                  <button
                    key={key}
                    aria-pressed={frame === key}
                    onClick={() => {
                      setFrame(key)
                      setFeedback('')
                    }}
                  >
                    {title}
                  </button>
                ))}
              </div>
            )}
            {embed ? (
              <>
                <div class="badge-example">
                  <img src={badgeSrc} alt={'Before 100 Stars · ' + main.title} />
                </div>
                <p>
                  {t(
                    'Paste this Markdown into a README. The SVG updates with each new museum build.',
                    '将以下 Markdown 粘贴到 README。每次博物馆重新构建后，SVG 会同步更新。',
                  )}
                </p>
              </>
            ) : (
              <>
                <div class="poster-frame">
                  <canvas
                    width={width}
                    height={height}
                    ref={canvas}
                    aria-label={poster.title + ' · ' + poster.feature}
                  />
                  {typeof png === 'string' && (
                    <div role="status">
                      {png === 'loading' ? (
                        t('Drawing the card…', '正在绘制卡片…')
                      ) : (
                        <>
                          <span>
                            {t(
                              'Image unavailable. You can still copy the link.',
                              '图片暂不可用，仍可复制链接。',
                            )}
                          </span>
                          <button class="button small" onClick={() => setAttempt((n) => n + 1)}>
                            {common.retry[lang]}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
                <div class="row">
                  <button
                    class="button small solid"
                    disabled={typeof png === 'string'}
                    onClick={download}
                  >
                    <Download size={16} />
                    {t('Save PNG', '保存 PNG')}
                  </button>
                  {typeof navigator.share === 'function' && (
                    <button class="button small" onClick={send}>
                      <Share2 size={15} />
                      {t('Share link', '分享链接')}
                    </button>
                  )}
                </div>
              </>
            )}
            <div class="copy-group">
              <input
                readOnly
                ref={input}
                aria-label={embed ? 'Markdown' : t('Share URL', '分享地址')}
                value={copyText}
                onFocus={(e) => e.currentTarget.select()}
              />
              <button class="button small" onClick={copy}>
                {feedback === 'copied' ? (
                  <>
                    <Check size={15} />
                    {common.copied[lang]}
                  </>
                ) : (
                  <>
                    <Copy size={15} />
                    {embed ? t('Copy Markdown', '复制 Markdown') : common.copy[lang]}
                  </>
                )}
              </button>
            </div>
            <p role="status">
              {feedback === 'manual'
                ? t('Copy the selected text with your keyboard.', '请用键盘复制已选中的文字。')
                : feedback === 'failed'
                  ? t('Unable to share. You can still copy the link.', '操作未成功，仍可复制链接。')
                  : localOnly
                    ? t(
                        'Local preview. This link only works on this computer.',
                        '本地预览。链接仅在当前电脑上有效。',
                      )
                    : ''}
            </p>
          </>
        )}
      </dialog>
    </>
  )
}
