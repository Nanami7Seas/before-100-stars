import { lstatSync, readFileSync, readdirSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { validateSha } from './history.ts'

const archives = join('data', 'git')
const trees = join('data', 'trees')

function directory(path: string) {
  const info = lstatSync(path)
  if (info.isSymbolicLink() || !info.isDirectory()) {
    throw new Error('Expected a real directory, without links or junctions: ' + path)
  }
}

function regular(path: string) {
  const info = lstatSync(path)
  if (!info.isFile()) throw new Error('Expected a regular file: ' + path)
  return info
}

function inventory(dir: string) {
  directory(dir)
  return readdirSync(dir)
    .sort()
    .map((name) => {
      const path = join(dir, name)
      if (name.endsWith('.tmp')) throw new Error('Check for a collection in progress: ' + path)
      return { name, path, info: regular(path) }
    })
}

// Every saved snapshot protects its SHA, even for an unpublished project,
// a shared commit, or a former partial tree that now fits in the archive.
function references() {
  directory('data')
  const used = new Set<string>()
  for (const { name, path } of inventory(archives)) {
    if (!/\.json$/i.test(name)) continue
    const rows = JSON.parse(readFileSync(path, 'utf8'))?.snapshots
    if (!Array.isArray(rows) || !rows.length) throw new Error('Invalid Git archive: ' + path)
    for (const row of rows) used.add(validateSha(row?.sha))
  }
  if (!used.size) throw new Error('No Git snapshots to check in ' + archives)
  return used
}

function main() {
  const { values } = parseArgs({
    options: { write: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } },
  })
  if (values.help) return console.log('node scripts/git/prune.ts [--write]  (default: preview)')
  const used = references()
  if (!lstatSync(trees, { throwIfNoEntry: false })) return console.log('No tree files')

  // Validate the entire plan before unlinking anything. Only collector-style
  // JSON path arrays with an exact, lowercase Git filename are candidates.
  const plan = []
  for (const file of inventory(trees)) {
    const sha = /^([a-f0-9]{40})\.json$/.exec(file.name)?.[1]
    if (!sha || used.has(sha)) continue
    const paths: unknown = JSON.parse(readFileSync(file.path, 'utf8'))
    if (!Array.isArray(paths) || !paths.every((p) => typeof p === 'string' && p.length > 0)) {
      throw new Error('Unexpected tree content: ' + file.path)
    }
    plan.push({ ...file, sha })
  }
  for (const { sha, path, info } of plan) {
    if (values.write) {
      if (references().has(sha)) throw new Error('New snapshot references ' + path)
      directory(trees)
      const current = regular(path)
      if (current.dev !== info.dev || current.ino !== info.ino || current.ctimeMs !== info.ctimeMs) {
        throw new Error('Tree file changed during cleanup: ' + path)
      }
      unlinkSync(path)
    }
    console.log(values.write ? 'Removed' : 'Would remove', path)
  }
  console.log(values.write ? 'Removed' : 'Preview only', plan.length, 'unreferenced tree files')
}

try {
  main()
} catch (error) {
  console.error((error as Error).message)
  process.exitCode = 1
}
