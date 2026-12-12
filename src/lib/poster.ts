import type { Lang } from './schema.ts'
import type { Exhibit } from './museum.ts'
import { stageTitle } from './museum.ts'
import { date, local, number, countStars } from './words.ts'
import { moment, sum } from './time.ts'

export interface Poster {
  title: string
  label: string
  feature: string
  body: string
  foot: string
  screen: [string, string, string]
  stars?: boolean
  activity?: number[]
}

interface Reading {
  at: string
  label: string
  files: number
  lines: number
  sha: string
}

export function comparisonPoster(
  lang: Lang,
  title: string,
  left: Reading,
  right: Reading,
  shared?: number,
): Poster {
  const t = local(lang)
  if (shared !== undefined)
    return {
      title,
      label: t('File paths in common', '文件路径对比'),
      feature: t(
        number(shared) + (shared === 1 ? ' shared path' : ' shared paths'),
        number(shared) + ' 个相同路径',
      ),
      body: t(
        `${number(left.files)} ${left.files === 1 ? 'file' : 'files'} on one side, ${number(right.files)} on the other. Matching paths can hold different code.`,
        `两个版本分别有 ${number(left.files)} 和 ${number(right.files)} 个文件。完整路径相同，代码也可能不同。`,
      ),
      foot: left.at.slice(0, 10) + '  /  ' + right.at.slice(0, 10),
      screen: [
        number(shared),
        shared === 1 ? 'MATCH' : 'MATCHES',
        left.sha.slice(0, 7) + '/' + right.sha.slice(0, 7),
      ],
    }
  return {
    title,
    label: t('Files across two snapshots', '两个快照的文件数'),
    feature: number(left.files) + ' → ' + number(right.files),
    body: t(
      `${left.label} to ${right.label}. Nonblank source lines changed from ${number(left.lines)} to ${number(right.lines)}.`,
      `${left.label} → ${right.label}。非空源码行数从 ${number(left.lines)} 变为 ${number(right.lines)}。`,
    ),
    foot: left.at.slice(0, 10) + '  /  ' + right.at.slice(0, 10),
    screen: [number(right.files), 'FILES', right.sha.slice(0, 7)],
  }
}

export function overviewPoster(lang: Lang, page = 'museum'): Poster {
  const t = local(lang)
  const explore = page === 'explore'
  return {
    label: explore ? t('Repository explorer', '仓库探索') : t('Open source museum', '开源历史博物馆'),
    title: explore ? t('Rewind your', '重温你的') : t('Every great repository', '每个伟大的仓库，'),
    feature: explore
      ? t('own repository.', '仓库起点。')
      : t('started with zero stars.', '都从零颗星开始。'),
    body: explore
      ? t(
          'Explore the roots of a public GitHub repository and compare its files over time.',
          '输入公开 GitHub 仓库地址，追溯它的起点，对比文件的变化。',
        )
      : t(
          'What did popular GitHub projects look like before they had 100 stars?',
          '今天流行的 GitHub 项目，\n不到 100 颗星时长什么样？',
        ),
    foot: 'Before 100 Stars',
    screen: ['0', 'STARS', 'git init'],
  }
}

export function projectPosters(lang: Lang, project: Exhibit) {
  const t = local(lang)
  const { name, stars, current, article, git } = project
  const main: Poster = {
    title: name,
    label: t('Then vs. now', '今昔对比'),
    feature: number(stars.stars) + ' → ' + number(current.stars),
    stars: true,
    body: article.hook[lang],
    foot: date(lang, stars.at) + '  /  ' + date(lang, current.capturedAt),
    screen: [number(stars.stars), stars.stars === 1 ? 'STAR' : 'STARS', stars.at.slice(0, 10)],
  }
  const stages: Record<string, Poster> = {}
  const readings: Record<string, Reading> = {}
  for (const s of git.snapshots) {
    const at = moment(project, s)
    readings[s.id] = {
      at: at.at,
      label: stageTitle(lang, project, s),
      files: s.files,
      lines: s.lines,
      sha: s.sha,
    }
    stages[s.id] = {
      title: name,
      label: stageTitle(lang, project, s),
      feature: at.stars === undefined ? s.sha.slice(0, 7) : countStars(lang, at.stars),
      stars: at.stars !== undefined,
      body: t(
        `${number(s.files)} ${s.files === 1 ? 'file' : 'files'}. ${number(s.lines)} nonblank source ${s.lines === 1 ? 'line' : 'lines'}. ${number(s.commits)} ${s.commits === 1 ? 'commit' : 'commits'} in the history of this snapshot.`,
        `这份快照包含 ${number(s.files)} 个文件、${number(s.lines)} 行非空源码，可追溯到 ${number(s.commits)} 次提交。`,
      ),
      foot: date(lang, at.at) + '  /  ' + s.sha.slice(0, 7),
      screen: [number(s.files), s.files === 1 ? 'FILE' : 'FILES', at.at.slice(0, 10)],
    }
  }
  const activity = stars.growth.next30
  const total = sum(activity)
  const growth: Poster = {
    label: t('30 days in the archive', '档案中的 30 天'),
    title: name,
    feature: t(
      number(total) + (total === 1 ? ' star event' : ' star events'),
      number(total) + ' 次加星',
    ),
    body: stars.growth.eligible
      ? t('Daily additions recorded after the snapshot.', '早期快照后每天记录到的加星次数。')
      : t('Daily additions. This window has known gaps.', '每日加星次数。这段档案存在已知缺口。'),
    activity,
    foot: stars.at.slice(0, 19).replace('T', ' ') + ' UTC',
    screen: ['30', 'DAYS', stars.at.slice(0, 10)],
  }
  return { main, stages, growth, readings }
}

export const width = 1200
export const height = 630

const font = {
  sans: '"DM Sans Variable", "B100 CJK", "Microsoft YaHei", "PingFang SC", sans-serif',
  serif: '"Newsreader Variable", "B100 CJK", "Songti SC", "Microsoft YaHei", serif',
  mono: '"IBM Plex Mono", "B100 CJK", "Microsoft YaHei", "PingFang SC", monospace',
  pixel: '"Silkscreen", "IBM Plex Mono", monospace',
}
const ink = '#211f1b'
const red = '#c93d18'
const paper = '#fbf8ed'

export function paintPoster(
  ctx: CanvasRenderingContext2D,
  poster: Poster,
  source: string,
  computer: CanvasImageSource,
  logo: CanvasImageSource,
) {
  function draw(
    text: string,
    x: number,
    y: number,
    size: number,
    family: keyof typeof font,
    color = ink,
    max = 680,
    weight = 400,
    align: CanvasTextAlign = 'left',
  ) {
    ctx.textAlign = align
    ctx.fillStyle = color
    do {
      ctx.font = `${weight} ${size}px ${font[family]}`
      size--
    } while (ctx.measureText(text).width > max && size > 13)
    ctx.fillText(text, x, y, max)
  }
  const box = (x: number, y: number, w: number, h: number, fill: string) => {
    ctx.fillStyle = fill
    ctx.fillRect(x, y, w, h)
  }
  box(0, 0, width, height, paper)
  for (let y = 126; y < 555; y += 18) for (let x = 12; x < width; x += 18) box(x, y, 1.5, 1.5, '#dcd7c8')
  box(0, 103, width, 2, ink)
  ctx.drawImage(logo, 54, 28, 64, 46)
  draw('Before 100 Stars', 130, 64, 36, 'sans', ink, 495, 780)
  draw(poster.label.toUpperCase(), 1144, 62, 24, 'mono', red, 430, 400, 'right')
  draw(poster.title, 57, 237, 99, 'serif', ink, 674, 570)
  const stars = !!poster.stars
  if (stars) {
    ctx.drawImage(logo, 49, 266, 80, 58)
  }
  draw(
    poster.feature,
    stars ? 148 : 58,
    stars ? 322 : 324,
    stars ? 70 : 74,
    stars ? 'sans' : 'serif',
    red,
    stars ? 564 : 650,
    stars ? 700 : 560,
  )
  if (poster.activity) {
    draw(poster.body, 61, 385, 28, 'sans', '#46433a', 642, 460)
    const peak = Math.max(1, ...poster.activity)
    box(61, 502, 627, 2, ink)
    poster.activity.forEach((value, i) => {
      if (value > 0)
        box(61 + i * 21, 502, 16, -Math.max(1, (90 * value) / peak), value === peak ? red : '#367261')
    })
  } else {
    // Reserve the right edge for the hardware.
    const parts = poster.body.match(/[^\s\u3000-\u9fff，。？！、：；]+ *|\n|./gu) ?? []
    let size = 29
    const lines: string[] = []
    for (; size >= 21; size--) {
      lines.length = 0
      ctx.font = `460 ${size}px ${font.sans}`
      let line = ''
      for (const part of parts) {
        const close = /^[，。？！、：；」）]/.test(part)
        if (part === '\n' || (line && !close && ctx.measureText(line + part).width > 603)) {
          lines.push(line)
          line = ''
        }
        if (part !== '\n') line += part
      }
      if (line) lines.push(line)
      if (lines.length <= 4) break
    }
    const step = lines.length > 3 ? 36 : 40
    lines
      .slice(0, 4)
      .forEach((str, i) =>
        draw(
          str.trim() + (i === 3 && lines.length > 4 ? '…' : ''),
          61,
          (lines.length > 3 ? 390 : 405) + i * step,
          size,
          'sans',
          '#46433a',
          642,
          460,
        ),
      )
  }
  ctx.drawImage(computer, 696, 163, 448, 336)
  const [count, unit, tail] = poster.screen
  draw(count, 912, 271, 45, 'pixel', '#ffda6a', 146, 400, 'center')
  draw(unit, 912, 302, 22, 'pixel', '#c6efdc', 145, 400, 'center')
  draw(tail, 912, 328, 16, 'mono', '#a5d1bc', 145, 400, 'center')
  box(0, 548, width, 82, ink)
  const shown = source.replace(/^https?:\/\//, '').replace(/\/$/, '')
  if (shown.length <= 64) draw(shown, 58, 597, 21, 'mono', paper, 635)
  else {
    const middle = Math.ceil(shown.length / 2)
    const boundary = shown.slice(middle - 12, middle + 12).search(/[/?&]/)
    const cut = boundary < 0 ? middle : middle - 12 + boundary + 1
    draw(shown.slice(0, cut), 58, 582, 18, 'mono', paper, 635)
    draw(shown.slice(cut), 58, 607, 18, 'mono', paper, 635)
  }
  draw(poster.foot, 1142, 597, 20, 'mono', '#ffdd89', 437, 400, 'right')
}
