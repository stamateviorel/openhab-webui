import { isNumber } from './energy-format'
import { periodRange, shiftAnchor } from './history-period'
import { formatKwh, formatMoney, gaugeFigures, netCost, usageParts } from './history-transform'
import type { EnergyHistory, HistoryBucket, HistoryFigures, HistoryTotals, PeriodKind, PeriodRange } from './history-types'

type Translate = (key: string, params?: Record<string, string | number>) => string

function num(value: number | null | undefined): number | null {
  return isNumber(value) ? value : null
}

/** The period of the same kind before the one of `range`. */
export function previousRange(range: PeriodRange, weekStart: number = 1): PeriodRange {
  return periodRange(range.kind, shiftAnchor(range.kind, range.from, -1), weekStart)
}

/** Whole percent change from `previous` to `current`; null when there is nothing to compare with. */
export function changePercent(current: number | null | undefined, previous: number | null | undefined): number | null {
  const now = num(current)
  const before = num(previous)
  if (now === null || before === null || before < 0.05) return null
  return Math.round(((now - before) / before) * 100)
}

export interface Matched {
  current: number
  previous: number
  /** How many buckets both periods have a figure for. */
  buckets: number
  /** How many buckets of the current period are complete. */
  complete: number
}

function sumMatched(
  current: EnergyHistory,
  previous: EnergyHistory,
  now: number,
  figure: (bucket: HistoryBucket) => number | null
): Matched | null {
  const complete = current.buckets.filter((b) => new Date(b.end).getTime() <= now).length
  let cur = 0
  let prev = 0
  let buckets = 0
  for (let i = 0; i < complete && i < previous.buckets.length; i++) {
    const a = figure(current.buckets[i])
    const b = figure(previous.buckets[i])
    if (a === null || b === null) continue
    cur += a
    prev += b
    buckets++
  }
  // a previous period that covers less than half of what is compared says nothing
  if (buckets === 0 || buckets * 2 < complete) return null
  return { current: cur, previous: prev, buckets, complete }
}

/**
 * What the home used so far against the same stretch of the period before it: only buckets that are complete in the
 * current period and have a figure in both, so a month that is half over is not set against a whole one.
 */
export function matchedUse(current: EnergyHistory, previous: EnergyHistory, now: number = Date.now()): Matched | null {
  return sumMatched(current, previous, now, (b) => num(b.home))
}

export interface Summary {
  kWh: number
  /** Share of the use that came from own solar or battery, 0..1. */
  own: number | null
  battery: boolean
  /** Cost of the grid import minus what the export earned; negative: earned. */
  cost: number | null
  currency: string | null
  /** Percent change against the period before; null when it cannot be told. */
  change: number | null
}

export function summarize(history: EnergyHistory, previous?: EnergyHistory | null, now: number = Date.now()): Summary | null {
  const totals = history.totals
  const kWh = num(totals.home)
  if (kWh === null) return null
  const matched = previous ? matchedUse(history, previous, now) : null
  return {
    kWh,
    own: gaugeFigures(totals).selfSufficiency,
    battery: (num(totals.batteryDischarge) ?? 0) > 0.05,
    cost: netCost(totals),
    currency: totals.currency ?? null,
    change: matched ? changePercent(matched.current, matched.previous) : null
  }
}

/** Where `kind` zooms in on a bar: the days of a week or month, the months of a year. A day has nothing below it. */
export function drillTarget(kind: PeriodKind, start: Date): { kind: PeriodKind; anchor: Date } | null {
  if (kind === 'year') return { kind: 'month', anchor: new Date(start.getFullYear(), start.getMonth(), 1) }
  if (kind === 'week' || kind === 'month') return { kind: 'day', anchor: new Date(start.getFullYear(), start.getMonth(), start.getDate()) }
  return null
}

export interface SentenceLabels {
  t: Translate
  locale?: string
  /** The heading of a period that is over, such as `November 2026`. */
  periodLabel: string
  current: boolean
  kind: PeriodKind
}

const pct = (n: number) => `${n} %`

/** "This month you used 312 kWh — 41 % from your own solar. Cost €54." */
export function summarySentence(summary: Summary, labels: SentenceLabels): string {
  const { t, locale } = labels
  const lead = t(`energy.insight.lead.${labels.kind}.${labels.current ? 'now' : 'past'}`, {
    period: labels.periodLabel,
    kwh: formatKwh(summary.kWh, locale)
  })
  let text = lead
  if (summary.own !== null && summary.kWh > 0.05)
    text += ` — ${t(summary.battery ? 'energy.insight.ownBattery' : 'energy.insight.own', { percent: pct(Math.round(summary.own * 100)) })}`
  text += '.'
  if (summary.cost !== null) {
    const money = formatMoney(Math.abs(summary.cost), summary.currency, locale)
    text += ` ${t(summary.cost < 0 ? 'energy.insight.earned' : 'energy.insight.cost', { money })}.`
  }
  return text
}

/** "8 % less than November"; `than` names the period before. */
export function changeSentence(change: number, than: string, t: Translate): string {
  if (change === 0) return t('energy.insight.same', { than })
  return t(change < 0 ? 'energy.insight.less' : 'energy.insight.more', { percent: pct(Math.abs(change)), than })
}

/** How the period before is called in a sentence. */
export function thanLabel(range: PeriodRange, locale: string | undefined, t: Translate): string {
  const before = previousRange(range)
  if (range.kind === 'month') {
    const sameYear = before.from.getFullYear() === range.from.getFullYear()
    return new Intl.DateTimeFormat(locale, sameYear ? { month: 'long' } : { month: 'long', year: 'numeric' }).format(before.from)
  }
  if (range.kind === 'year') return String(before.from.getFullYear())
  return t(`energy.insight.than.${range.kind}`)
}

export interface DeviceRank {
  id: string
  label: string
  kWh: number
  /** Share of everything the home used, 0..1; null when the home figure is unknown. */
  share: number | null
  /** The grid price of that energy on average, an estimate; null without prices. */
  cost: number | null
  untracked?: boolean
}

/** The average price of a kWh the grid delivered, from the totals. */
export function averagePrice(totals: HistoryTotals): number | null {
  const imported = num(totals.gridImport)
  const cost = num(totals.cost)
  return imported !== null && cost !== null && imported > 0.5 ? cost / imported : null
}

/**
 * Devices by energy, most first, with the untracked rest of the home last. `top` biggest devices are listed, the others
 * are folded into "other devices".
 */
export function rankDevices(history: EnergyHistory, labels: { untracked: string; others: string }, top: number = 8): DeviceRank[] {
  const totals = history.totals
  const figures = totals.consumers ?? {}
  const names = new Map(history.consumers.map((c) => [c.id, c.label || c.id]))
  const entries = Object.keys(figures)
    .map((id) => ({ id, label: names.get(id) ?? id, kWh: num(figures[id]) }))
    .filter((e): e is { id: string; label: string; kWh: number } => e.kWh !== null && e.kWh > 0.005)
    .sort((a, b) => b.kWh - a.kWh)
  const home = num(totals.home)
  const price = averagePrice(totals)
  const row = (id: string, label: string, kWh: number, untracked?: boolean): DeviceRank => ({
    id,
    label,
    kWh,
    share: home !== null && home > 0.05 ? kWh / home : null,
    cost: price === null ? null : kWh * price,
    untracked
  })
  const shown = entries.slice(0, Math.max(1, top))
  const rest = entries.slice(shown.length).reduce((sum, e) => sum + e.kWh, 0)
  const rows = shown.map((e) => row(e.id, e.label, e.kWh))
  if (rest > 0.005) rows.push(row('__others', labels.others, rest))
  const tracked = entries.reduce((sum, e) => sum + e.kWh, 0)
  if (home !== null && home - tracked > 0.005) rows.push(row('__untracked', labels.untracked, home - tracked, true))
  return rows
}

export interface DeviceTimeSeries {
  ids: string[]
  /** One array per id, a value per bucket. */
  values: Record<string, (number | null)[]>
}

/** The energy of each ranked device per bucket; what the ranking leaves out of a bucket goes to its own row. */
export function deviceTimeSeries(history: EnergyHistory, ranking: DeviceRank[]): DeviceTimeSeries {
  const ids = ranking.map((r) => r.id)
  const values: Record<string, (number | null)[]> = Object.fromEntries(ids.map((id) => [id, [] as (number | null)[]]))
  const listed = new Set(ids)
  for (const bucket of history.buckets) {
    const consumers = bucket.consumers ?? {}
    const home = num(bucket.home)
    let tracked = 0
    let others = 0
    let any = false
    for (const [id, v] of Object.entries(consumers)) {
      const kWh = num(v)
      if (kWh === null) continue
      any = true
      tracked += kWh
      if (listed.has(id)) values[id].push(kWh)
      else others += kWh
    }
    for (const id of ids) {
      if (id === '__others') values[id].push(any ? others : null)
      else if (id === '__untracked') values[id].push(any && home !== null ? Math.max(0, home - tracked) : null)
      else if (!(consumers[id] != null)) values[id].push(null)
    }
  }
  return { ids, values }
}

export interface BucketFigures {
  used: number | null
  solar: number
  battery: number
  grid: number
  sold: number
  cost: number | null
}

export function bucketFigures(bucket: HistoryFigures): BucketFigures {
  const parts = usageParts(bucket)
  const used =
    num(bucket.home) ??
    (isNumber(bucket.gridImport) || isNumber(bucket.solar) ? parts.fromSolar + parts.fromBattery + parts.fromGrid : null)
  return { used, solar: parts.fromSolar, battery: parts.fromBattery, grid: parts.fromGrid, sold: -parts.toGrid, cost: netCost(bucket) }
}

/** "14.2 kWh used — 5.1 solar, 9.1 grid · €2.73", lines for the tooltip of a bar. */
export function tooltipLines(
  figures: BucketFigures,
  currency: string | null | undefined,
  locale: string | undefined,
  t: Translate,
  last?: { label: string; used: number | null; cost: number | null } | null,
  mode: 'energy' | 'cost' = 'energy'
): string[] {
  if (figures.used === null && figures.cost === null) return [t('energy.insight.noData')]
  const lines: string[] = []
  const money = figures.cost === null ? '' : formatMoney(figures.cost, currency, locale)
  if (mode === 'cost') {
    if (money)
      lines.push(figures.cost! < 0 ? t('energy.insight.tip.earned', { money: formatMoney(-figures.cost!, currency, locale) }) : money)
    if (figures.used !== null) lines.push(t('energy.insight.tip.used', { kwh: formatKwh(figures.used, locale) }))
    if (last && last.cost !== null) lines.push(`${last.label}: ${formatMoney(last.cost, currency, locale)}`)
    return lines
  }
  const from: string[] = []
  const k = (v: number) => formatKwh(v, locale, false)
  if (figures.solar > 0) from.push(t('energy.insight.tip.solar', { kwh: k(figures.solar) }))
  if (figures.battery > 0) from.push(t('energy.insight.tip.battery', { kwh: k(figures.battery) }))
  if (figures.grid > 0) from.push(t('energy.insight.tip.grid', { kwh: k(figures.grid) }))
  let head = t('energy.insight.tip.used', { kwh: formatKwh(figures.used ?? 0, locale) })
  if (from.length) head += ` — ${from.join(', ')}`
  if (money)
    head += ` · ${figures.cost! < 0 ? t('energy.insight.tip.earned', { money: formatMoney(-figures.cost!, currency, locale) }) : money}`
  lines.push(head)
  if (figures.sold > 0) lines.push(t('energy.insight.tip.sold', { kwh: formatKwh(figures.sold, locale) }))
  if (last && last.used !== null) {
    const change = changePercent(figures.used, last.used)
    lines.push(`${last.label}: ${formatKwh(last.used, locale)}${change === null ? '' : ` (${change > 0 ? '+' : ''}${change} %)`}`)
  }
  return lines
}
