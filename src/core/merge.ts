import type { ConflictReason, InputValue, Item } from './types'

/** 意群以竖线分隔；空串与多余空白在拆分时忽略。 */
export function splitPhrases(text: string): string[] {
  return text.split(/[|｜]/u).map(part => part.trim()).filter(Boolean)
}

function joinPhrases(phrases: string[]) {
  return phrases.join('|')
}

/** 稳定的内容指纹，用于判断演算之后原稿是否又被改过。 */
export function fingerprint(value: string): string {
  let hash = 0x811c9dc5
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

export function revisionOf(item: Item): string {
  const values = Object.keys(item.values).sort().map(key => [key, item.values[key]])
  return fingerprint(JSON.stringify([item.name, item.group, item.note, values]))
}

function valuesEqual(a: Record<string, InputValue>, b: Record<string, InputValue>) {
  const keysA = Object.keys(a).sort()
  const keysB = Object.keys(b).sort()
  return keysA.length === keysB.length && keysA.every((key, index) => key === keysB[index] && a[key] === b[key])
}

export function itemsEqual(a: Item | null, b: Item | null): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return a.name === b.name && a.group === b.group && a.note === b.note && valuesEqual(a.values, b.values)
}

type Hunk = { start: number; end: number; items: string[] }

function diffHunks(base: string[], other: string[]): Hunk[] {
  const rows = base.length
  const cols = other.length
  const table: number[][] = Array.from({ length: rows + 1 }, () => new Array<number>(cols + 1).fill(0))
  for (let row = rows - 1; row >= 0; row -= 1) {
    for (let col = cols - 1; col >= 0; col -= 1) {
      table[row][col] = base[row] === other[col]
        ? table[row + 1][col + 1] + 1
        : Math.max(table[row + 1][col], table[row][col + 1])
    }
  }
  const matches: Array<[number, number]> = []
  let row = 0
  let col = 0
  while (row < rows && col < cols) {
    if (base[row] === other[col]) {
      matches.push([row, col])
      row += 1
      col += 1
    } else if (table[row + 1][col] >= table[row][col + 1]) {
      row += 1
    } else {
      col += 1
    }
  }
  const hunks: Hunk[] = []
  let baseCursor = 0
  let otherCursor = 0
  for (const [matchRow, matchCol] of matches) {
    if (matchRow > baseCursor || matchCol > otherCursor) {
      hunks.push({ start: baseCursor, end: matchRow, items: other.slice(otherCursor, matchCol) })
    }
    baseCursor = matchRow + 1
    otherCursor = matchCol + 1
  }
  if (baseCursor < rows || otherCursor < cols) {
    hunks.push({ start: baseCursor, end: rows, items: other.slice(otherCursor, cols) })
  }
  return hunks
}

function sameHunk(a: Hunk, b: Hunk) {
  return a.start === b.start && a.end === b.end && a.items.length === b.items.length && a.items.every((item, index) => item === b.items[index])
}

function conflictingHunks(a: Hunk, b: Hunk): boolean {
  const aInsert = a.start === a.end
  const bInsert = b.start === b.end
  if (aInsert && bInsert) return a.start === b.start && !sameHunk(a, b)
  if (aInsert) return b.start < a.start && a.start < b.end
  if (bInsert) return a.start < b.start && b.start < a.end
  return Math.max(a.start, b.start) < Math.min(a.end, b.end)
}

/** 返回合并后的意群序列；两页改到同一处时返回 null。 */
function mergePhrases(base: string[], mine: string[], theirs: string[]): string[] | null {
  const mineHunks = diffHunks(base, mine)
  const theirsHunks = diffHunks(base, theirs)
  if (!mineHunks.length) return theirs
  if (!theirsHunks.length) return mine
  for (const left of mineHunks) {
    for (const right of theirsHunks) {
      if (conflictingHunks(left, right) && !sameHunk(left, right)) return null
    }
  }
  const hunks: Hunk[] = []
  for (const hunk of [...mineHunks, ...theirsHunks]) {
    if (!hunks.some(existing => sameHunk(existing, hunk))) hunks.push(hunk)
  }
  hunks.sort((a, b) => a.start - b.start || a.end - b.end)
  const merged: string[] = []
  let cursor = 0
  for (const hunk of hunks) {
    if (hunk.start < cursor) continue
    merged.push(...base.slice(cursor, hunk.start), ...hunk.items)
    cursor = hunk.end
  }
  merged.push(...base.slice(cursor))
  return merged
}

type TextMerge = { text: string } | { reason: ConflictReason; note: string }

function mergeText(base: string, mine: string, theirs: string): TextMerge {
  if (mine === theirs) return { text: mine }
  if (mine === base) return { text: theirs }
  if (theirs === base) return { text: mine }
  const basePhrases = splitPhrases(base)
  const seen = new Set<string>()
  const duplicated = basePhrases.some(phrase => {
    if (seen.has(phrase)) return true
    seen.add(phrase)
    return false
  })
  if (duplicated) {
    return { reason: 'duplicate', note: '原稿含重复意群，认不准两页的改动落在哪一处，保留两版供编辑定稿。' }
  }
  const merged = mergePhrases(basePhrases, splitPhrases(mine), splitPhrases(theirs))
  if (!merged) {
    return { reason: 'phrase', note: '两个标签页改到同一意群，保留两版供编辑定稿。' }
  }
  return { text: joinPhrases(merged) }
}

function pickField<T>(base: T, mine: T, theirs: T): { value: T; conflict: boolean } {
  if (mine === theirs) return { value: mine, conflict: false }
  if (mine === base) return { value: theirs, conflict: false }
  if (theirs === base) return { value: mine, conflict: false }
  return { value: mine, conflict: true }
}

export type MergeOutcome =
  | { kind: 'clean'; item: Item | null }
  | { kind: 'conflict'; reason: ConflictReason; note: string; variants: [Item | null, Item | null] }

/**
 * 三方合并。base 是本页打开时的版本，mine 是本页这次的改动，theirs 是浏览器存储里的最新版本。
 * 改到不同意群时两边的增删改都保留；改到同一处、重复意群或同字段相撞时保留两版。
 */
export function mergeItem(base: Item | null, mine: Item, theirs: Item | null): MergeOutcome {
  if (!theirs) {
    if (!base) return { kind: 'clean', item: mine }
    if (itemsEqual(mine, base)) return { kind: 'clean', item: null }
    return {
      kind: 'conflict', reason: 'delete',
      note: '另一标签页已删除这一段，本页又有改动，删除与改动都保留，请选择。',
      variants: [mine, null],
    }
  }
  if (!base) {
    if (itemsEqual(mine, theirs)) return { kind: 'clean', item: mine }
    return {
      kind: 'conflict', reason: 'field',
      note: '另一标签页已留下同名记录，保留两版供编辑定稿。',
      variants: [mine, theirs],
    }
  }
  if (itemsEqual(mine, base)) return { kind: 'clean', item: theirs }
  if (itemsEqual(theirs, base)) return { kind: 'clean', item: mine }

  const values: Record<string, InputValue> = { ...base.values }
  const textMerge = mergeText(String(base.values.text ?? ''), String(mine.values.text ?? ''), String(theirs.values.text ?? ''))
  if ('reason' in textMerge) {
    return { kind: 'conflict', reason: textMerge.reason, note: textMerge.note, variants: [mine, theirs] }
  }
  values.text = textMerge.text
  let fieldConflict = false
  const keys = new Set([...Object.keys(base.values), ...Object.keys(mine.values), ...Object.keys(theirs.values)])
  for (const key of keys) {
    if (key === 'text') continue
    const picked = pickField(base.values[key], mine.values[key], theirs.values[key])
    if (picked.conflict) fieldConflict = true
    values[key] = picked.value
  }
  const name = pickField(base.name, mine.name, theirs.name)
  const group = pickField(base.group, mine.group, theirs.group)
  const note = pickField(base.note, mine.note, theirs.note)
  if (fieldConflict || name.conflict || group.conflict || note.conflict) {
    return {
      kind: 'conflict', reason: 'field',
      note: '两个标签页改了同一字段，保留两版供编辑定稿。',
      variants: [mine, theirs],
    }
  }
  return {
    kind: 'clean',
    item: { ...mine, name: name.value, group: group.value, note: note.value, values },
  }
}
