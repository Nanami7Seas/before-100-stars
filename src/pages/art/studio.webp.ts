import sharp from 'sharp'
import type { APIRoute } from 'astro'

export const GET: APIRoute = async () => {
  const webp = await sharp('src/assets/studio.png').resize(960).webp({ quality: 91 }).toBuffer()
  return new Response(new Uint8Array(webp), { headers: { 'Content-Type': 'image/webp' } })
}
