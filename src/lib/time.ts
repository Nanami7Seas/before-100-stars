import type { GitSnapshot } from './schema.ts'
import { findSnapshot, observation, type Exhibit } from './museum.ts'
import { isPathScope, type PathScope } from './tree.ts'

export const artifactTabs = ['readme', 'tree', 'code'] as const
export type ArtifactTab = (typeof artifactTabs)[number]
export interface MachineState {
  stage: string
  tab: ArtifactTab
  compare: boolean
  left: string
  right: string
  paths?: PathScope
}

export function initialState(project: Exhibit): MachineState {
  const early = findSnapshot(project.git, 'early')
  return {
    stage: 'early',
    tab: early.readme?.text ? 'readme' : 'tree',
    compare: false,
    left: 'early',
    right: 'now',
  }
}

export function readTime(project: Exhibit, url: URL): MachineState {
  const defaults = initialState(project)
  const params = url.searchParams
  const get = (key: 'stage' | 'left' | 'right') =>
    project.git.snapshots.find((s) => s.id === params.get(key))?.id ?? defaults[key]
  const tab = params.get('tab') as ArtifactTab
  const left = get('left')
  const right = get('right')
  const stage = get('stage')
  const compare = params.get('view') === 'compare'
  const paths = params.get('paths')
  return {
    stage,
    tab: artifactTabs.includes(tab) ? tab : defaults.tab,
    compare,
    ...(compare && isPathScope(paths) ? { paths } : {}),
    left,
    right: right === left ? (left === 'now' ? 'early' : 'now') : right,
  }
}

export function timeQuery(state: MachineState) {
  return {
    stage: state.compare ? '' : state.stage,
    tab: state.tab,
    view: state.compare ? 'compare' : '',
    left: state.compare ? state.left : '',
    right: state.compare ? state.right : '',
    paths: state.compare ? state.paths : '',
  }
}

export function moment(project: Exhibit, snapshot: GitSnapshot) {
  const { stars, current } = project
  const witness = observation(stars, snapshot.id)
  if (witness)
    return { at: witness.at, stars: witness.stars, repo: witness.repo, description: witness.description }
  if (snapshot.id === 'now')
    return {
      at: current.capturedAt,
      stars: current.stars,
      repo: current.repo,
      description: current.description,
    }
  return {
    at: snapshot.committedAt,
    stars: undefined,
    repo: undefined,
    description: snapshot.manifest?.description,
  }
}

export function percent(part: number, total: number) {
  if (part === 0 || !total) return '0%'
  const value = (part / total) * 100
  if (value < 0.1) return '<0.1%'
  if (value < 100 && value > 99.9) return '>99.9%'
  return Number(value.toFixed(1)) + '%'
}

export function sum(samples: number[]) {
  return samples.reduce((a, b) => a + b, 0)
}
