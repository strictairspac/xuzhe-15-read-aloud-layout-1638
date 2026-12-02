import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { readState, storageKey, writeState } from './storage'
import { createSnapshot } from './snapshots'
import { mergeItem, revisionOf } from './merge'
import { validateFields } from './validation'
import type { Conflict, Item, Parameters, Role, Snapshot, State } from './types'

function blankState(): State {
  return { items: structuredClone(seedRecords), runs: [], handoffs: [], conflicts: [], role: 'operator' }
}

export function createWorkspace() {
  let current: State = readState() ?? blankState()
  const observers = new Set<() => void>()

  function notify() {
    for (const refresh of observers) refresh()
  }

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      notify()
    }
    return error
  }

  /** 每次都从浏览器存储取最新版本，避免另一标签页的改动被本页覆盖。 */
  function freshest(): State {
    return readState() ?? current
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (event) => {
      if (event.key !== storageKey) return
      const next = readState()
      if (next) {
        current = next
        notify()
      }
    })
  }

  function conflict(itemId: string, reason: Conflict['reason'], note: string, variants: [Item | null, Item | null]): Conflict {
    return { id: crypto.randomUUID(), itemId, at: new Date().toISOString(), reason, note, variants }
  }

  /** 演算之后原稿又改过、被删，或该段还有两版待定，都会阻止签发。 */
  function staleReasons(run: Snapshot, latest: State): string[] {
    const reasons: string[] = []
    for (const item of latest.items) {
      const revision = run.revisions[item.id]
      if (revision !== undefined && revisionOf(item) !== revision) reasons.push(`${item.name}在演算后又改过`)
    }
    for (const id of Object.keys(run.revisions)) {
      if (!latest.items.some(item => item.id === id)) reasons.push('相关段落已被删除')
    }
    if (latest.conflicts.some(entry => run.revisions[entry.itemId] !== undefined)) reasons.push('原稿还有两版未定稿')
    return [...new Set(reasons)]
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) { return commit({ ...freshest(), role }) },
    save(source: Item, base: Item | null) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error

      const latest = freshest()
      if (!item.id) {
        return commit({ ...latest, items: [...latest.items, { ...item, id: crypto.randomUUID() }] })
      }
      if (latest.conflicts.some(entry => entry.itemId === item.id)) return '这一段还有两版待定稿，请先在原稿页留一版再编辑。'
      const stored = latest.items.find(existing => existing.id === item.id) ?? null
      const outcome = mergeItem(base, item, stored)
      if (outcome.kind === 'clean') {
        const merged = outcome.item
        const items = merged
          ? (stored ? latest.items.map(existing => existing.id === item.id ? merged : existing) : [...latest.items, merged])
          : latest.items.filter(existing => existing.id !== item.id)
        return commit({ ...latest, items, conflicts: latest.conflicts.filter(entry => entry.itemId !== item.id) })
      }
      // 改到同一处：原稿保留两版，等编辑定稿；该段旧演算随之暂停签发。
      const entry = conflict(item.id, outcome.reason, outcome.note, outcome.variants)
      return commit({ ...latest, conflicts: [entry, ...latest.conflicts.filter(previous => previous.itemId !== item.id)] })
    },
    remove(id: string, base: Item | null) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const latest = freshest()
      if (latest.conflicts.some(entry => entry.itemId === id)) return '这一段还有两版待定稿，请先在原稿页留一版再处理。'
      const stored = latest.items.find(item => item.id === id) ?? null
      if (!stored) return ''
      const untouched = base ? JSON.stringify(base) === JSON.stringify(stored) : false
      if (!untouched) {
        const entry = conflict(id, 'delete', '另一标签页改过这一段，删除与改动都保留，请选择。', [null, stored])
        return commit({ ...latest, conflicts: [entry, ...latest.conflicts.filter(previous => previous.itemId !== id)] })
      }
      return commit({ ...latest, items: latest.items.filter(item => item.id !== id), conflicts: latest.conflicts.filter(entry => entry.itemId !== id) })
    },
    resolve(conflictId: string, choice: 0 | 1) {
      if (current.role !== 'operator') return '请切换到录入员定稿。'
      const latest = freshest()
      const entry = latest.conflicts.find(row => row.id === conflictId)
      if (!entry) return '这份待定稿已经处理过了。'
      const picked = entry.variants[choice]
      const exists = latest.items.some(item => item.id === entry.itemId)
      const items = picked
        ? (exists ? latest.items.map(item => item.id === entry.itemId ? picked : item) : [...latest.items, picked])
        : latest.items.filter(item => item.id !== entry.itemId)
      return commit({ ...latest, items, conflicts: latest.conflicts.filter(row => row.id !== conflictId) })
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const latest = freshest()
      const items = latest.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        const run = createSnapshot(items, parameters, scenario)
        return commit({ ...latest, runs: [run, ...latest.runs] })
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    /** 列出阻止这份演算签发的原稿问题：段落改过、被删，或仍有两版待定。 */
    blockers(run: Snapshot) {
      return staleReasons(run, freshest())
    },
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      const latest = freshest()
      const run = latest.runs.find(row => row.id === runId)
      if (!run) return '这份演算记录已经不存在。'
      if (latest.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      const reasons = staleReasons(run, latest)
      if (reasons.length) return `暂停签发：${reasons.join('；')}。请定稿后重新演算。`
      const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...latest.handoffs]
      return commit({ ...latest, handoffs })
    },
  }
}

export const workspace = createWorkspace()
