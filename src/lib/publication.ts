import { readFile, readdir } from 'node:fs/promises'
import sharp from 'sharp'
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas'
import { width, height, paintPoster, type Poster } from './poster.ts'

async function loadAssets() {
  const fonts = [
    ['@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2', 'DM Sans Variable'],
    [
      '@fontsource-variable/newsreader/files/newsreader-latin-standard-normal.woff2',
      'Newsreader Variable',
    ],
    ['@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff', 'IBM Plex Mono'],
    ['@fontsource/silkscreen/files/silkscreen-latin-400-normal.woff', 'Silkscreen'],
  ]
  const dir = '@fontsource-variable/noto-sans-sc/files/'
  for (const file of await readdir('node_modules/' + dir)) {
    if (/^noto-sans-sc-\d+/.test(file)) fonts.push([dir + file, 'B100 CJK'])
  }
  for (const [file, name] of fonts) {
    if (!GlobalFonts.register(await readFile('node_modules/' + file), name))
      throw new Error('Unable to load ' + file)
  }
  return Promise.all([loadImage('src/assets/studio.png'), loadImage('public/mark.svg')])
}
let assets: ReturnType<typeof loadAssets> | undefined

export async function publication(poster: Poster, source: string) {
  const [studio, mark] = await (assets ??= loadAssets())
  const page = createCanvas(width, height)
  paintPoster(
    page.getContext('2d') as unknown as CanvasRenderingContext2D,
    poster,
    source,
    studio as unknown as CanvasImageSource,
    mark as unknown as CanvasImageSource,
  )
  // The poster is painted on opaque paper. Preserve RGB pixels and avoid
  // encoding the transparency channel on every social image.
  return sharp(page.data(), { raw: { width, height, channels: 4 } })
    .removeAlpha()
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toBuffer()
}
