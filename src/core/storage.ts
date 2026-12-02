import { meta } from './workspace'
import type { State } from './types'

const key = meta.slug + ':workspace:v1'

function normalize(data: Partial<State> & Record<string, unknown>): State | undefined {
  if (!data || !Array.isArray(data.items) || !Array.isArray(data.runs) || !Array.isArray(data.handoffs)) return
  if (!['operator', 'reviewer', 'reader'].includes(String(data.role))) return
  return {
    items: data.items,
    runs: (data.runs as State['runs']).map(run => ({ ...run, revisions: run.revisions ?? {} })),
    handoffs: data.handoffs,
    conflicts: Array.isArray(data.conflicts) ? data.conflicts : [],
    role: data.role as State['role'],
  }
}

export function readState(): State | undefined {
  try {
    return normalize(JSON.parse(localStorage.getItem(key) ?? 'null'))
  } catch {
    return undefined
  }
}

export function writeState(state: State) {
  try {
    localStorage.setItem(key, JSON.stringify(state))
    return ''
  } catch {
    return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。'
  }
}

export const storageKey = key
