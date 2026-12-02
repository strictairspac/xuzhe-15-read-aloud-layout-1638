import { evaluate } from '../domain/analysis'
import { revisionOf } from './merge'
import type { Item, Parameters, Snapshot } from './types'

export function createSnapshot(items: Item[], values: Parameters, scenario: string): Snapshot {
  const inputs = items.map(item => item.name + ' · ' + item.id)
  const revisions: Record<string, string> = {}
  for (const item of items) revisions[item.id] = revisionOf(item)
  const parameters = { ...values }
  return {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    scenario, parameters, inputs, revisions,
    result: evaluate(items, parameters)
  }
}
