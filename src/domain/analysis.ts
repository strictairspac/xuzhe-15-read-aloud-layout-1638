import type { Item, Parameters, Result } from '../core/types'

const readableLength = (text: string) => [...text].filter(letter => /[\p{L}\p{N}]/u.test(letter)).length
const clean = (value: string | number | undefined, fallback: number, min: number, max: number) => {
  const numeric = Number(value)
  return Number.isFinite(numeric) ? Math.min(max, Math.max(min, numeric)) : fallback
}
const stop = /[。！？!?；;]$/u
const pause = /[，、：,:]$/u

function linesFor(text: string, width: number): string[] {
  const phrases = text.split(/[|｜]/u).filter(group => group.trim())
  const lengths = phrases.map(readableLength)
  const prefix = [0]
  for (const length of lengths) prefix.push(prefix[prefix.length - 1] + length)
  const ideal = width * 0.82
  const cost = new Array<number>(phrases.length + 1).fill(Infinity)
  const next = new Array<number>(phrases.length)
  cost[phrases.length] = 0
  for (let start = phrases.length - 1; start >= 0; start -= 1) {
    for (let end = start + 1; end <= phrases.length; end += 1) {
      const length = prefix[end] - prefix[start]
      if (length > width && end > start + 1) break
      const last = end === phrases.length
      const breakWord = phrases[end - 1].trimEnd()
      const over = Math.max(0, length - width)
      const balance = (length - ideal) ** 2 * (last ? 0.22 : 1)
      const interruption = last || stop.test(breakWord) ? 0 : pause.test(breakWord) ? 1 : 6
      const widowed = last && start > 0 && length < width * 0.35 ? 9 : 0
      const total = balance + 16 * over ** 2 + interruption + widowed + 4 + cost[end]
      if (total >= cost[start]) continue
      cost[start] = total
      next[start] = end
    }
  }
  const lines: string[] = []
  for (let index = 0; index < phrases.length; index = next[index]) {
    lines.push(phrases.slice(index, next[index]).join('').trim())
  }
  return lines
}

export function evaluate(items: Item[], parameters: Parameters): Result {
  const width = clean(parameters.width, 16, 4, 40)
  const speed = clean(parameters.speed, 132, 40, 360)
  const breath = clean(parameters.breath, 0.6, 0, 5)
  const response = clean(parameters.response, 3, 0, 30)
  const entries = [...items].sort((a, b) => Number(a.values.order) - Number(b.values.order)).map(item => {
    const lines = linesFor(String(item.values.text ?? ''), width)
    const over = lines.filter(line => readableLength(line) > width).length
    const duration = lines.reduce((sum, line) => {
      const punctuation = [...line].reduce((wait, letter) => wait + (stop.test(letter) ? 0.8 : pause.test(letter) ? 0.28 : 0), 0)
      return sum + readableLength(line) * 60 / speed + punctuation
    }, 0) + Math.max(0, lines.length - 1) * breath + (item.values.voices === '问答' && lines.length ? response : 0)
    return {item, lines, over, duration}
  })
  const lines = entries.reduce((sum, entry) => sum + entry.lines.length, 0)
  const exceptions = entries.reduce((sum, entry) => sum + entry.over, 0)
  const duration = entries.reduce((sum, entry) => sum + entry.duration, 0)
  return {
    headline: lines ? `编排 ${lines} 行，${exceptions} 组超出行宽` : '请录入要领读的意群',
    summary: '「／」为建议换气处。复核超宽意群是否需要重新标组，再交给领读人。',
    metrics: [
      {label: '段落朗读总时长', value: `${duration.toFixed(1)} 秒`, detail: '包含句间停顿、换气与问答留时'},
      {label: '建议换气点', value: String(entries.reduce((sum, entry) => sum + Math.max(0, entry.lines.length - 1), 0)), detail: '统计同一段内的换行'},
      {label: '未拆超宽意群', value: String(exceptions), detail: `参考行宽 ${width} 字`},
    ],
    findings: entries.map(({item, lines, duration, over}) => ({
      id: item.id,
      title: item.name,
      detail: lines.length ? lines.join(' ／ ') : '该段没有可排的意群。',
      value: `${lines.length} 行 · ${duration.toFixed(1)} 秒`,
      tone: over ? 'warn' : lines.length ? 'good' : 'neutral',
    })),
    plot: {title: '逐段领读节拍', unit: '秒', variant: 'bars', marks: entries.map(entry => ({label: entry.item.name, value: Number(entry.duration.toFixed(1)), group: String(entry.item.values.voices)}))},
  }
}
