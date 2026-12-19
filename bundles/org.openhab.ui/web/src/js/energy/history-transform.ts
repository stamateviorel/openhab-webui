import { isNumber } from './energy-format'
import { bucketLabel } from './history-period'
import type { EnergyHistory, HistoryBucket, HistoryConsumer, HistoryFigures, HistoryTotals, PeriodKind } from './history-types'

/** Energy below this is noise from rounding and is not shown (kWh). */
const EPSILON = 0.0005

function round(value: number): number {
  return Math.round(value * 1000) / 1000
}

function num(value: number | null | undefined): number | null {
  return isNumber(value) ? value : null
}

function positive(value: number | null | undefined): number {
  return isNumber(value) && value > 0 ? value : 0
}

/** The Wh-to-kWh style figure with the digits a person reads: 12.3 kWh, 0.42 kWh, 1,234 kWh. */
export function formatKwh(value: number | null | undefined, locale?: string, unit: boolean = true): string {
  if (!isNumber(value)) return '–'
  const abs = Math.abs(value)
  const digits = abs >= 100 ? 0 : abs >= 10 ? 1 : 2
  const text = new Intl.NumberFormat(locale, { minimumFractionDigits: abs >= 100 ? 0 : digits, maximumFractionDigits: digits }).format(
    value
  )
  return unit ? `${text} kWh` : text
}

export function formatMoney(value: number | null | undefined, currency: string | null | undefined, locale?: string): string {
  if (!isNumber(value)) return '–'
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency: currency || 'EUR' }).format(value)
  } catch {
    return `${new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)} ${currency ?? ''}`.trim()
  }
}

export function formatPercent(fraction: number | null | undefined, locale?: string): string {
  return isNumber(fraction) ? `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(fraction * 100)} %` : '–'
}

export interface UsageParts {
  fromSolar: number
  fromBattery: number
  fromGrid: number
  /** Negative: energy that left the home, to the grid. */
  toGrid: number
  /** Negative: energy that went into the battery. */
  toBattery: number
}

/**
 * Splits one bucket the way Home Assistant's energy usage chart does. What the home drew is covered first by solar that
 * was neither exported nor stored, then by the battery, and the rest came from the grid. Without a home figure the
 * grid import and the battery discharge stand for themselves.
 */
export function usageParts(figures: HistoryFigures): UsageParts {
  const solar = positive(figures.solar)
  const exported = positive(figures.gridExport)
  const imported = positive(figures.gridImport)
  const charge = positive(figures.batteryCharge)
  const discharge = positive(figures.batteryDischarge)
  const solarToHome = Math.max(0, solar - exported - charge)
  const home = num(figures.home)
  let fromSolar: number
  let fromBattery: number
  let fromGrid: number
  if (home === null) {
    fromSolar = solarToHome
    fromBattery = discharge
    fromGrid = imported
  } else {
    fromSolar = Math.min(home, solarToHome)
    fromBattery = Math.min(discharge, home - fromSolar)
    fromGrid = Math.max(0, home - fromSolar - fromBattery)
  }
  const clean = (v: number) => (v < EPSILON ? 0 : round(v))
  return {
    fromSolar: clean(fromSolar),
    fromBattery: clean(fromBattery),
    fromGrid: clean(fromGrid),
    toGrid: -clean(exported),
    toBattery: -clean(charge)
  }
}

export interface ChartBucket {
  start: Date
  label: string
  /** Whether the bucket has any figure at all; an empty one is still drawn, as a gap. */
  known: boolean
}

function hasFigures(bucket: HistoryFigures): boolean {
  return ['gridImport', 'gridExport', 'solar', 'batteryCharge', 'batteryDischarge', 'home'].some((k) =>
    isNumber(bucket[k as keyof HistoryFigures])
  )
}

export function chartBuckets(history: EnergyHistory, kind: PeriodKind, locale?: string): ChartBucket[] {
  return history.buckets.map((bucket) => {
    const start = new Date(bucket.start)
    return { start, label: bucketLabel(kind, start, locale), known: hasFigures(bucket) }
  })
}

export interface UsageSeries {
  labels: string[]
  starts: number[]
  fromSolar: (number | null)[]
  fromBattery: (number | null)[]
  fromGrid: (number | null)[]
  toGrid: (number | null)[]
  toBattery: (number | null)[]
  /** Whether any bucket has a figure. */
  any: boolean
}

export function usageSeries(history: EnergyHistory, kind: PeriodKind, locale?: string): UsageSeries {
  const buckets = chartBuckets(history, kind, locale)
  const out: UsageSeries = { labels: [], starts: [], fromSolar: [], fromBattery: [], fromGrid: [], toGrid: [], toBattery: [], any: false }
  history.buckets.forEach((bucket, i) => {
    out.labels.push(buckets[i].label)
    out.starts.push(buckets[i].start.getTime())
    if (!buckets[i].known) {
      for (const key of ['fromSolar', 'fromBattery', 'fromGrid', 'toGrid', 'toBattery'] as const) out[key].push(null)
      return
    }
    out.any = true
    const parts = usageParts(bucket)
    out.fromSolar.push(parts.fromSolar)
    out.fromBattery.push(parts.fromBattery)
    out.fromGrid.push(parts.fromGrid)
    out.toGrid.push(parts.toGrid)
    out.toBattery.push(parts.toBattery)
  })
  return out
}

export interface SolarSeries {
  labels: string[]
  starts: number[]
  production: (number | null)[]
  /** Forecast per bucket; null in every bucket when the core has no forecast. */
  forecast: (number | null)[]
  hasForecast: boolean
  any: boolean
}

/**
 * @param correction what the site has learned the provider's forecast is off by, applied to the forecast line so it
 *   shows what the planner works with; omitted or not a positive number leaves the provider's figure
 */
export function solarSeries(history: EnergyHistory, kind: PeriodKind, locale?: string, correction?: number | null): SolarSeries {
  const buckets = chartBuckets(history, kind, locale)
  const factor = typeof correction === 'number' && Number.isFinite(correction) && correction > 0 ? correction : 1
  const slots = (history.solarForecast ?? []).map((s) => ({ at: new Date(s.start).getTime(), kWh: s.kWh * factor }))
  const hasForecast = slots.length > 0
  const production: (number | null)[] = []
  const forecast: (number | null)[] = []
  history.buckets.forEach((bucket) => {
    const solar = num(bucket.solar)
    production.push(solar === null ? null : round(solar))
    if (!hasForecast) {
      forecast.push(null)
      return
    }
    const from = new Date(bucket.start).getTime()
    const to = new Date(bucket.end).getTime()
    forecast.push(round(slots.filter((s) => s.at >= from && s.at < to).reduce((sum, s) => sum + s.kWh, 0)))
  })
  return {
    labels: buckets.map((b) => b.label),
    starts: buckets.map((b) => b.start.getTime()),
    production,
    forecast,
    hasForecast,
    any: production.some((v) => v !== null)
  }
}

export interface SourceRow {
  id: 'gridImport' | 'gridExport' | 'solar' | 'batteryCharge' | 'batteryDischarge'
  kWh: number | null
  /** The price of an import, the payment for an export; absent for the other rows. */
  money: number | null
}

/** The rows of the sources table, only the ones the site has a figure for. */
export function sourceRows(totals: HistoryTotals): SourceRow[] {
  const rows: SourceRow[] = [
    { id: 'solar', kWh: num(totals.solar), money: null },
    { id: 'gridImport', kWh: num(totals.gridImport), money: num(totals.cost) },
    { id: 'gridExport', kWh: num(totals.gridExport), money: num(totals.compensation) },
    { id: 'batteryDischarge', kWh: num(totals.batteryDischarge), money: null },
    { id: 'batteryCharge', kWh: num(totals.batteryCharge), money: null }
  ]
  return rows.filter((row) => row.kWh !== null)
}

/** Cost minus compensation, or null when neither is known. */
export function netCost(totals: HistoryTotals): number | null {
  const cost = num(totals.cost)
  const compensation = num(totals.compensation)
  if (cost === null && compensation === null) return null
  return round((cost ?? 0) - (compensation ?? 0))
}

export interface GaugeFigures {
  selfSufficiency: number | null
  selfConsumption: number | null
}

/** The two shares from the totals, derived from the sums when the core did not send them. */
export function gaugeFigures(totals: HistoryTotals): GaugeFigures {
  const clamp = (v: number) => Math.max(0, Math.min(1, v))
  let selfSufficiency = num(totals.selfSufficiency)
  let selfConsumption = num(totals.selfConsumption)
  const home = num(totals.home)
  const imported = num(totals.gridImport)
  const solar = num(totals.solar)
  const exported = num(totals.gridExport)
  if (selfSufficiency === null && home !== null && home > EPSILON && imported !== null) selfSufficiency = 1 - imported / home
  if (selfConsumption === null && solar !== null && solar > EPSILON && exported !== null) selfConsumption = 1 - exported / solar
  return {
    selfSufficiency: selfSufficiency === null ? null : clamp(selfSufficiency),
    selfConsumption: selfConsumption === null ? null : clamp(selfConsumption)
  }
}

export interface DeviceRow {
  id: string
  label: string
  kWh: number
  untracked?: boolean
}

/**
 * The consumers by energy, most first, cut to the `top` biggest. "Untracked" is the home load minus what the devices
 * add up to; it is always last, and left out when it is not positive or the home load is unknown.
 */
export function deviceRows(history: EnergyHistory, top: number = 8, untrackedLabel: string = 'Untracked'): DeviceRow[] {
  const figures = history.totals.consumers ?? {}
  const labels = new Map<string, HistoryConsumer>(history.consumers.map((c) => [c.id, c]))
  const ids = new Set([...Object.keys(figures), ...history.consumers.map((c) => c.id)])
  const rows: DeviceRow[] = []
  let sum = 0
  for (const id of ids) {
    const value = num(figures[id] ?? null) ?? sumBuckets(history.buckets, id)
    if (value === null) continue
    sum += value
    rows.push({ id, label: labels.get(id)?.label || id, kWh: round(value) })
  }
  rows.sort((a, b) => b.kWh - a.kWh)
  const limit = Math.max(1, Math.floor(top))
  const shown = rows.slice(0, limit)
  const home = num(history.totals.home)
  if (home !== null && home - sum > EPSILON)
    shown.push({ id: '__untracked', label: untrackedLabel, kWh: round(home - sum), untracked: true })
  return shown
}

function sumBuckets(buckets: HistoryBucket[], id: string): number | null {
  let total: number | null = null
  for (const bucket of buckets) {
    const v = num(bucket.consumers?.[id] ?? null)
    if (v !== null) total = (total ?? 0) + v
  }
  return total
}

export interface DistributionFigures {
  solar: number | null
  /** Positive: exported, negative: imported, the sign convention of the flow diagram. */
  grid: number | null
  /** Positive: charged, negative: discharged. */
  battery: number | null
  home: number | null
  consumers: { id: string; label: string; kWh: number }[]
  hasGrid: boolean
  hasBattery: boolean
  hasSolar: boolean
}

export function distributionFigures(history: EnergyHistory, top: number = 4): DistributionFigures {
  const t = history.totals
  const imp = num(t.gridImport)
  const exp = num(t.gridExport)
  const charge = num(t.batteryCharge)
  const discharge = num(t.batteryDischarge)
  const hasGrid = imp !== null || exp !== null
  const hasBattery = charge !== null || discharge !== null
  return {
    solar: num(t.solar),
    grid: hasGrid ? round((exp ?? 0) - (imp ?? 0)) : null,
    battery: hasBattery ? round((charge ?? 0) - (discharge ?? 0)) : null,
    home: num(t.home),
    consumers: deviceRows(history, top)
      .filter((row) => !row.untracked)
      .map(({ id, label, kWh }) => ({ id, label, kWh })),
    hasGrid,
    hasBattery,
    hasSolar: num(t.solar) !== null
  }
}
