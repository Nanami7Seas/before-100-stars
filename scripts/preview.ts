import { preview } from 'astro'

/** Start a loopback-only preview. Astro can choose a free port when the preferred one is busy. */
export async function startPreview() {
  const server = await preview({ server: { host: '127.0.0.1', port: 4399 }, logLevel: 'error' })
  const base = (process.env.SITE_URL ? new URL(process.env.SITE_URL).pathname : '/').replace(/\/?$/, '/')
  const url = 'http://127.0.0.1:' + server.port + base
  try {
    const response = await fetch(url)
    if (!response.ok || !(await response.text()).includes('Before 100 Stars'))
      throw new Error('Build the site before starting the preview')
    return { url, close: () => server.stop() }
  } catch (error) {
    await server.stop()
    throw error
  }
}
