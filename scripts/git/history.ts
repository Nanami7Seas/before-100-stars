import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { isSlug } from '../../src/lib/schema.ts'

export interface FileRef {
  path: string
  blob: string
}

export function validateSlug(slug: string) {
  if (!isSlug(slug)) throw new Error('Expected a lowercase collection slug')
}

export function validateRepo(repo: string) {
  if (!/^[\w-]+\/[\w.-]+$/.test(repo) || repo.includes('..') || /\/\.?$|\.git$/i.test(repo)) {
    throw new Error('Expected a GitHub owner/repository, without a URL, credentials or .git suffix')
  }
}

export function validateSha(sha: unknown) {
  if (typeof sha !== 'string' || !/^[a-f0-9]{40}$/.test(sha))
    throw new Error('Expected a full lowercase Git SHA-1')
  return sha
}

export function tagCommit(refs: string, tag: string) {
  const ref = 'refs/tags/' + tag
  const tags = new Map(
    refs
      .trimEnd()
      .split(/\r?\n/)
      .map((row) => {
        const [sha, name] = row.split('\t')
        return [name, sha]
      }),
  )
  if (!tags.has(ref)) throw new Error('Missing release tag ' + tag)
  // Annotated tags have their own object ID. The ^{} line identifies the commit.
  return validateSha(tags.get(ref + '^{}') ?? tags.get(ref)!)
}

// Never check out an upstream file, run a filter or traverse a submodule.
// In particular, a missing object must not silently trigger one request per path.
function run(args: string[], input?: string) {
  return execFileSync(
    'git',
    [
      '--no-lazy-fetch',
      '-c',
      'core.hooksPath=/dev/null',
      '-c',
      'log.mailmap=false',
      '-c',
      'log.showSignature=false',
      ...args,
    ],
    {
      env: {
        ...process.env,
        GIT_TERMINAL_PROMPT: '0',
        GIT_NO_REPLACE_OBJECTS: '1',
        GIT_ALLOW_PROTOCOL: 'https',
      },
      input,
      maxBuffer: 64 * 1024 * 1024,
      timeout: 5 * 60_000,
      windowsHide: true,
    },
  )
}

export function openRepository(slug: string, repo: string, offline: boolean, pinned?: string) {
  validateSlug(slug)
  validateRepo(repo)
  if (pinned) validateSha(pinned)
  const address = 'https://github.com/' + repo + '.git'
  const dir = join('.cache', 'git', slug + '.git')
  const cached = existsSync(dir)
  if (!cached) {
    if (offline) throw new Error('No local Git cache for ' + repo)
    mkdirSync(join('.cache', 'git'), { recursive: true })
    run([
      'clone',
      '--bare',
      '--single-branch',
      '--no-tags',
      '--filter=tree:0',
      '--template=',
      address,
      dir,
    ])
  }
  const git = (args: string[], input?: string) => run(['--git-dir=' + dir, ...args], input)
  const text = (...args: string[]) => git(args).toString('utf8').trimEnd()
  if (text('config', '--get', 'remote.origin.url').toLowerCase() !== address.toLowerCase()) {
    throw new Error(
      'Cache origin differs from ' + repo + '. Check the repository identity before collecting.',
    )
  }
  if (text('rev-parse', '--is-shallow-repository') !== 'false') throw new Error('Incomplete Git history')

  let branch = text('symbolic-ref', '--short', 'HEAD')
  let head = validateSha(text('rev-parse', 'HEAD'))
  const fetchFlags = ['fetch', '--no-write-fetch-head', '--no-tags', '--no-recurse-submodules']
  if (!offline && cached && !pinned) {
    const ref = text('ls-remote', '--symref', 'origin', 'HEAD')
    const match = /^ref: refs\/heads\/(.+)\tHEAD\n([0-9a-f]{40})\tHEAD$/.exec(ref)
    if (!match) throw new Error('Cannot resolve upstream default branch for ' + repo)
    const [, name, sha] = match
    if (head !== sha || branch !== name) {
      git([...fetchFlags, '--filter=tree:0', 'origin', sha])
      // Refuse to carry a collection across an upstream history rewrite unnoticed.
      git(['merge-base', '--is-ancestor', head, sha])
      git(['update-ref', 'refs/heads/' + name, sha])
      git(['symbolic-ref', 'HEAD', 'refs/heads/' + name])
      branch = name
      head = sha
    }
  }
  function sizes(ids: string[]) {
    const result = new Map<string, number>()
    if (!ids.length) return result
    const rows = git(['cat-file', '--batch-check'], ids.join('\n') + '\n').toString('ascii')
    for (const row of rows.trimEnd().split('\n')) {
      const [id, type, size] = row.split(' ')
      if (type !== 'missing') result.set(id, Number(size))
    }
    return result
  }
  function fetchObjects(ids: string[], filter = 'blob:none') {
    const available = sizes(ids)
    const missing = ids.filter((id) => !available.has(id))
    if (offline && missing.length) throw new Error('Missing cached Git object ' + missing[0])
    const fetch = (batch: string[]) =>
      git(
        [
          '-c',
          'fetch.negotiationAlgorithm=noop',
          ...fetchFlags,
          '--filter=' + filter,
          '--stdin',
          'origin',
        ],
        batch.join('\n') + '\n',
      )
    for (let i = 0; i < missing.length; i += 1000) {
      const batch = missing.slice(i, i + 1000).map(validateSha)
      try {
        fetch(batch)
      } catch (error) {
        // On a broken transport, first check what Git retained. Retry only
        // unresolved objects once. Never retry auth failures or rate limits.
        if (
          !/connection (?:was )?reset|recv failure|early EOF|stream .* was not closed cleanly/i.test(
            (error as Error).message,
          )
        )
          throw error
        const saved = sizes(batch)
        const pending = batch.filter((id) => !saved.has(id))
        if (pending.length) fetch(pending)
      }
    }
    return missing.length ? sizes(ids) : available
  }
  if (pinned && pinned !== head) {
    fetchObjects([pinned], 'tree:0')
    if (!isAncestor(pinned, head) && !isAncestor(head, pinned)) {
      throw new Error('Pinned head belongs to a different Git history')
    }
    head = pinned
  }

  function verifyTag(tag: string, sha: string) {
    if (offline) throw new Error('Remote tag verification is unavailable offline')
    const ref = 'refs/tags/' + tag
    const refs = text('ls-remote', '--tags', 'origin', ref, ref + '^{}')
    if (tagCommit(refs, tag) !== sha) throw new Error('The upstream tag has moved: ' + tag)
  }

  function inspect(sha: string) {
    const [commit, tree, timestamp, subject] = text(
      'log',
      '-1',
      '--format=%H%x00%T%x00%ct%x00%s',
      validateSha(sha),
    ).split('\0')
    if (commit !== sha) throw new Error('Expected a commit object at ' + sha)
    return {
      tree: validateSha(tree),
      committedAt: new Date(Number(timestamp) * 1000).toISOString(),
      subject,
    }
  }

  function authors(sha: string) {
    const rows = text('log', '--format=%H%x09%ae', validateSha(sha)).split('\n')
    const emails = new Set(rows.map((row) => row.slice(41).trim().toLowerCase()).filter(Boolean))
    return { commits: rows.length, contributors: emails.size }
  }

  function treeFiles(tree: string) {
    return parseTree(git(['ls-tree', '--full-tree', '-r', '-z', validateSha(tree)]))
  }

  // Parse by byte count, not lines. A file can contain arbitrary data, including
  // NULs, newlines and strings that look exactly like another object header.
  function* readBlobs(ids: string[], lengths: Map<string, number>) {
    for (let i = 0; i < ids.length;) {
      let bytes = 0
      const start = i
      while (i < ids.length && bytes < 8 * 1024 * 1024) bytes += lengths.get(ids[i++])!
      const batch = ids.slice(start, i)
      const data = git(['cat-file', '--batch'], batch.join('\n') + '\n')
      let offset = 0
      for (const id of batch) {
        const next = data.indexOf(10, offset)
        const length = lengths.get(id)!
        if (next < 0 || data.toString('ascii', offset, next) !== id + ' blob ' + length) {
          throw new Error('Invalid git cat-file header for ' + id)
        }
        offset = next + 1 + length
        if (data[offset] !== 10) throw new Error('Incomplete git cat-file output for ' + id)
        yield [id, data.subarray(next + 1, offset)] as const
        offset++
      }
    }
  }

  function firstParentRoot(sha: string) {
    return validateSha(text('rev-list', '--first-parent', '--max-parents=0', validateSha(sha)))
  }
  function isAncestor(from: string, to: string) {
    try {
      git(['merge-base', '--is-ancestor', validateSha(from), validateSha(to)])
      return true
    } catch (error) {
      if ((error as { status?: number }).status === 1) return false
      throw error
    }
  }
  return {
    firstParentRoot,
    head,
    branch,
    inspect,
    authors,
    isAncestor,
    verifyTag,
    fetchObjects,
    treeFiles,
    readBlobs,
  }
}

export function parseTree(raw: Buffer): FileRef[] {
  const files: FileRef[] = []
  const listing = new TextDecoder('utf-8', { fatal: true }).decode(raw)
  for (const row of listing.split('\0')) {
    const entry = /^100(?:644|755) blob ([a-f0-9]{40})\t(.+)$/s.exec(row)
    if (entry) files.push({ path: entry[2], blob: entry[1] })
  }
  return files
}
