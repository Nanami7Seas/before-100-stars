import { startPreview } from '../../scripts/preview.ts'

export default async function start() {
  const server = await startPreview()
  process.env.B100_TEST_SITE = server.url
  return server.close
}
