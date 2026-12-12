import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { GitArchive, GitSnapshot, StarObservation } from '../../src/lib/schema.ts'
import { openRepository, validateSha } from './history.ts'
import type { FileRef } from './history.ts'
import {
  artifact,
  decodeText,
  displayTree,
  maxBlobBytes,
  parseManifest,
  redact,
  scriptLanguage,
  sourceCandidate,
  sourceLanguage,
  sourceLines,
} from './metrics.ts'
import { releases } from './releases.ts'
import { readmeStops, reviewed } from './reviewed.ts'
import { selectFiles } from './selection.ts'

interface Request {
  slug: string
  repo: string
  early: string
  later?: Pick<StarObservation, 'sha' | 'at'>[]
  now?: string
  previousHead?: string
  offline?: boolean
  verifyTags?: boolean
}

type Stage = Pick<GitSnapshot, 'id' | 'sha' | 'tag'>

function addLicense(
  repo: string,
  selected: ReturnType<typeof selectFiles>,
  contents: Map<string, string>,
  notices: GitArchive['notices'],
): GitSnapshot['license'] {
  const { license, nestedLicenses } = selected
  if (!license || ![license, ...nestedLicenses].every((f) => reviewed[repo]?.includes(f.blob)))
    return undefined
  const text = [license, ...nestedLicenses, ...selected.notices].map((file) => {
    const content = contents.get(file.blob)
    if (!content || redact(content) !== content)
      throw new Error('Review required for notice ' + file.path)
    const original = file.path === 'fzf' ? content.split('\n\n', 1)[0] : content
    return file.path + '\n\n' + original
  })
  // The historical Grafana file explicitly grants Apache 2.0 but contains only
  // its short header. Distribute the complete terms alongside that original.
  if (license.blob === '1d66924e955a043024acc228876b5f24b7ea10b7') {
    const full = readFileSync(new URL('./Apache-2.0.txt', import.meta.url), 'utf8')
    text.push(
      'Supplemental Apache 2.0 license text (https://www.apache.org/licenses/LICENSE-2.0)\n\n' + full,
    )
  }
  // License.txt includes Microsoft's MIT notice and refers to Polymer's BSD
  // terms externally. All three reviewed commits point to this same version.
  if (license.blob === 'e37ac9ef55acbea3334f2d2ec025ac4958b930e7') {
    const source =
      'https://github.com/Polymer/polymer.github.io/blob/77e2f9b445d82eb182ead6951a4079aaaf473183/'
    const licenseText = readFileSync(new URL('./Polymer-BSD.txt', import.meta.url), 'utf8')
    text.push(
      source +
        'LICENSE.txt\n\n' +
        licenseText +
        '\nAdditional IP rights grant: ' +
        source +
        'PATENTS.txt',
    )
  }
  const bundle = text.join('\n\n')
  const notice = createHash('sha256').update(bundle).digest('hex')
  notices[notice] = bundle
  return { path: license.path, notice }
}

export function reconstruct(request: Request) {
  const { slug, repo, later = [] } = request
  const early = validateSha(request.early)
  const remote = openRepository(slug, repo, request.offline ?? false, request.now)
  // A fresh CI clone has no prior local ref to compare. Check the saved head
  // itself before allowing an automatic update across a possible rewrite.
  if (!request.now && request.previousHead && request.previousHead !== remote.head) {
    const previous = validateSha(request.previousHead)
    remote.fetchObjects([previous], 'tree:0')
    if (!remote.isAncestor(previous, remote.head)) {
      throw new Error('The saved Git head is outside the new history. Review the upstream change.')
    }
  }
  const release = Object.hasOwn(releases, slug) ? releases[slug] : undefined
  if (release && request.verifyTags) remote.verifyTag(release.tag, release.sha)
  const observed: Stage[] = later.map((s, i) => {
    if (!Number.isFinite(Date.parse(s.at)) || (i > 0 && Date.parse(s.at) <= Date.parse(later[i - 1].at)))
      throw new Error('Observations out of order')
    return { id: 'later' + (i + 1), sha: validateSha(s.sha) }
  })
  if (release) observed.push({ id: 'release', ...release })
  remote.fetchObjects([early, ...observed.map((s) => s.sha)], 'tree:0')

  // Vue's v1 branch and v2 branch have different roots. Follow the precise
  // archived branch backwards, never today's default branch in its place.
  const first = remote.firstParentRoot(early)
  const stages: Stage[] = [
    { id: 'first', sha: first },
    { id: 'early', sha: early },
    ...observed,
    { id: 'now', sha: remote.head },
  ]
  const revisions = stages.map((stage) => ({ ...stage, ...remote.inspect(stage.sha) }))
  remote.fetchObjects([...new Set(revisions.map((r) => r.tree))])
  const display = new Set<string>()
  const all = new Set<string>()
  const plans = revisions.map((rev) => {
    const files = remote.treeFiles(rev.tree)
    const selection = selectFiles(slug, files)
    const { code, readme, manifest, license, notices, nestedLicenses } = selection
    for (const file of [code, readme, manifest, license, ...notices, ...nestedLicenses]) {
      if (file) display.add(file.blob)
    }
    const candidates = files.filter((f) => sourceCandidate(slug, f.path))
    for (const file of candidates) all.add(file.blob)
    return { rev, files, candidates, selection }
  })

  // Deduplicate unchanged objects across all dates, count by path within each
  // date. Retain only tiny statistics and the selected exhibit text in memory.
  for (const id of display) all.add(id)
  const ids = Array.from(all)
  const sizes = remote.fetchObjects(ids)
  if (ids.some((id) => !Number.isSafeInteger(sizes.get(id)))) throw new Error('Missing Git blob size')
  const lines = new Map<string, number>()
  const scripts = new Map<string, string>()
  const contents = new Map<string, string>()
  const small = ids.filter((id) => sizes.get(id)! <= maxBlobBytes)
  for (const [id, data] of remote.readBlobs(small, sizes)) {
    const text = decodeText(data)
    if (text === undefined) continue
    const count = sourceLines(text)
    if (count !== undefined) lines.set(id, count)
    const language = scriptLanguage(text)
    if (language) scripts.set(id, language)
    if (display.has(id)) contents.set(id, text)
  }

  const notices: GitArchive['notices'] = {}
  const trees = new Map<string, string[]>()
  const snapshots: GitSnapshot[] = plans.map(({ rev, files, candidates, selection }) => {
    const { readme, code, manifest } = selection
    const license = addLicense(repo, selection, contents, notices)
    function exhibit(file: FileRef, limit: number, stopBefore?: RegExp) {
      return artifact(
        file,
        sizes.get(file.blob)!,
        license ? contents.get(file.blob) : undefined,
        limit,
        stopBefore,
      )
    }
    const languages: Record<string, number> = {}
    let total = 0
    let sourceFiles = 0
    for (const { path, blob } of candidates) {
      const language = sourceLanguage(path) ?? scripts.get(blob)
      const count = lines.get(blob)
      if (!language || count === undefined) continue
      languages[language] = (languages[language] ?? 0) + count
      sourceFiles++
      total += count
    }
    const paths = files.map((f) => f.path)
    const listing = displayTree(paths)
    if (listing.treePartial) trees.set(rev.sha, paths)
    const snapshot: GitSnapshot = {
      id: rev.id,
      ...(rev.tag && { tag: rev.tag }),
      sha: rev.sha,
      committedAt: rev.committedAt,
      subject: redact(rev.subject),
      files: files.length,
      ...listing,
      lines: total,
      sourceFiles,
      languages: Object.fromEntries(Object.entries(languages).sort((a, b) => b[1] - a[1])),
      ...remote.authors(rev.sha),
    }
    if (manifest && contents.has(manifest.blob))
      snapshot.manifest = parseManifest(manifest.path, contents.get(manifest.blob)!)
    if (readme) snapshot.readme = exhibit(readme, 24 * 1024, readmeStops.get(slug))
    if (code) snapshot.code = exhibit(code, 3 * 1024)
    if (license) snapshot.license = license
    return snapshot
  })

  snapshots.sort((a, b) => Date.parse(a.committedAt) - Date.parse(b.committedAt))
  if (snapshots[0].id !== 'first' || snapshots[1].id !== 'early' || snapshots.at(-1)?.id !== 'now') {
    throw new Error(
      'Non-chronological Git dates. Inspect the branch and release before including this project.',
    )
  }
  const archive: GitArchive = {
    repo,
    defaultBranch: remote.branch,
    capturedAt: new Date().toISOString(),
    ...(!remote.isAncestor(early, remote.head) && { separateHistory: true }),
    snapshots,
    notices,
  }
  return { archive, trees }
}
