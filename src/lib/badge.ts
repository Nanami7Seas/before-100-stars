import type { Exhibit } from './museum.ts'
import { number } from './words.ts'

function xml(input: string) {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

export function badge({ name, stars, current }: Pick<Exhibit, 'name' | 'stars' | 'current'>) {
  const then = stars.at.slice(0, 10)
  const now = current.capturedAt.slice(0, 10)
  const label = xml(name)
  const text = number(stars.stars) + ' → ' + number(current.stars)
  const width = Math.round(239 + name.length * 8 + text.length * 8)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="34" viewBox="0 0 ${width} 34" role="img" aria-label="Before 100 Stars · ${label} · ${text}">
  <title>${label} · ${number(stars.stars)} ${stars.stars === 1 ? 'star' : 'stars'} on ${then}, ${number(current.stars)} on ${now}</title>
  <rect x=".5" y=".5" width="${width - 1}" height="33" rx="5" fill="#fff9e8" stroke="#24241f"/>
  <path d="M5 0H167V34H5Q0 34 0 29V5Q0 0 5 0" fill="#24241f"/>
  <path d="M18 8h3v3h2v3h6v3h-3v2h-2v3h1v4h-3v-2h-5v2h-3v-4h1v-3h-2v-2h-3v-3h6v-3h2z" fill="#ffcc55"/>
  <g font-size="14" font-family="Arial,sans-serif" font-weight="bold">
    <text fill="#fff9e8" x="37" y="22">Before 100 Stars</text>
    <text fill="#24241f" x="181" y="22">${label}</text>
    <text fill="#ac3415" text-anchor="end" x="${width - 13}" y="22">${text}</text>
  </g>
</svg>`.replace(/>\s+</g, '><')
}
