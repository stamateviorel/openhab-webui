import { isNumber } from './energy-format'
import { bucketLabel } from './history-period'
import { averagePrice } from './history-insight'
import { netCost, solarSeries, usageParts } from './history-transform'
import type { EnergyHistory, HistoryFigures, PeriodKind } from './history-types'

/** What the detail sheet is about: one of the sources, the home, or one device. */
export type DetailKind = 'solar' | 'grid' | 'battery' | 'home' | 'device'

export interface DetailTarget {
  kind: DetailKind
  /** Devices: the participant id, which is also the id of the device in the history. */
  id?: string
  label?: string
  /** Devices: the Items, to look the device up by when the id differs and to open from the sheet. */
  itemName?: string
  controlItemName?: string
}

export type SeriesId = 'produced' | 'bought' | 'sold' | 'charged' | 'discharged' | 'used' | 'fromSolar' | 'fromBattery' | 'fromGrid'

export interface DetailSeries {
  id: SeriesId
  /** One value per bucket in kWh; null: unknown. Below zero is drawn under the axis. */
  values: (number | null)[]
  stack: string
}

export interface DetailChart {
  labels: string[]
  starts: number[]
  series: DetailSeries[]
  /** Solar only: the forecast per bucket. */
  forecast: (number | null)[] | null
  /** Whether any bucket has a figure for this participant. */
  any: boolean
}

export interface DetailStat {
  id: SeriesId
  kWh: number | null
  /** What the energy cost (bought), what it paid (sold) or an estimate (a device); null: no price. */
  money: number | null
}

export interface DetailSummary {
  stats: DetailStat[]
  /** Share of everything the home used that came from or went to this participant, 0..1. */
  share: number | null
  /** The cost of a device or the home; an estimate for a device. */
  cost: number | null
  estimated: boolean
  currency: string | null
  any: boolean
}

const EPSILON = 0.0005

function num(value: number | null | undefined): number | null {
  return isNumber(value) ? value : null
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000
}

/** The same figure under the axis; a zero stays a zero. */
function below(value: number | null): number | null {
  return value === null ? null : value === 0 ? 0 : -value
}

const FIGURES: (keyof HistoryFigures)[] = ['gridImport', 'gridExport', 'solar', 'batteryCharge', 'batteryDischarge', 'home']

function hasFigures(bucket: HistoryFigures, ...keys: (keyof HistoryFigures)[]): boolean {
  return (keys.length ? keys : FIGURES).some((k) => isNumber(bucket[k]))
}

/**
 * The id the history knows a device by: the target's own id, else the one whose label or Item is the target's. Null when
 * the history has no figure for it.
 */
export function deviceKey(history: EnergyHistory, target: DetailTarget): string | null {
  const known = (id: string) =>
    isNumber(history.totals.consumers?.[id]) ||
    history.buckets.some((b) => isNumber(b.consumers?.[id])) ||
    history.consumers.some((c) => c.id === id)
  if (target.id && known(target.id)) return target.id
  const same = (a?: string, b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase()
  const found = history.consumers.find(
    (c) =>
      same(c.label, target.label) ||
      (!!target.itemName && c.itemName === target.itemName) ||
      (!!target.controlItemName && c.itemName === target.controlItemName)
  )
  return found?.id ?? null
}

/** Whether a participant is one the history can say something about. */
export function canInspect(target: DetailTarget): boolean {
  return target.kind !== 'device' || !!target.id
}

/**
 * The picture of one participant over a period. Signs: a source or device is drawn above the axis when it gives or uses
 * energy (solar produced, grid bought, battery discharged), and below it when the energy goes the other way (grid sold,
 * battery charged). The home is stacked by where its energy came from.
 */
export function participantChart(history: EnergyHistory, target: DetailTarget, kind: PeriodKind, locale?: string): DetailChart {
  const starts = history.buckets.map((b) => new Date(b.start).getTime())
  const labels = starts.map((t) => bucketLabel(kind, new Date(t), locale))
  const column = (figure: (b: (typeof history.buckets)[number]) => number | null) => history.buckets.map((b) => figure(b))
  const chart = (series: DetailSeries[], forecast: (number | null)[] | null = null): DetailChart => ({
    labels,
    starts,
    series,
    forecast,
    any: series.some((s) => s.values.some((v) => v !== null))
  })
  switch (target.kind) {
    case 'solar': {
      const solar = solarSeries(history, kind, locale)
      return chart([{ id: 'produced', values: solar.production, stack: 'a' }], solar.hasForecast ? solar.forecast : null)
    }
    case 'grid': {
      const known = (b: HistoryFigures) => hasFigures(b, 'gridImport', 'gridExport')
      return chart([
        { id: 'bought', values: column((b) => (known(b) ? round(num(b.gridImport) ?? 0) : null)), stack: 'a' },
        { id: 'sold', values: column((b) => (known(b) ? below(round(num(b.gridExport) ?? 0)) : null)), stack: 'b' }
      ])
    }
    case 'battery': {
      const known = (b: HistoryFigures) => hasFigures(b, 'batteryCharge', 'batteryDischarge')
      return chart([
        { id: 'discharged', values: column((b) => (known(b) ? round(num(b.batteryDischarge) ?? 0) : null)), stack: 'a' },
        { id: 'charged', values: column((b) => (known(b) ? below(round(num(b.batteryCharge) ?? 0)) : null)), stack: 'b' }
      ])
    }
    case 'home': {
      const parts = history.buckets.map((b) => (hasFigures(b) ? usageParts(b) : null))
      return chart([
        { id: 'fromSolar', values: parts.map((p) => p && p.fromSolar), stack: 'a' },
        { id: 'fromBattery', values: parts.map((p) => p && p.fromBattery), stack: 'a' },
        { id: 'fromGrid', values: parts.map((p) => p && p.fromGrid), stack: 'a' }
      ])
    }
    default: {
      const id = deviceKey(history, target)
      return chart([{ id: 'used', values: column((b) => (id === null ? null : num(b.consumers?.[id]))), stack: 'a' }])
    }
  }
}

/** The totals of the period for one participant, from the totals the core sent. */
export function participantSummary(history: EnergyHistory, target: DetailTarget): DetailSummary {
  const t = history.totals
  const home = num(t.home)
  const share = (kWh: number | null) => (kWh !== null && home !== null && home > 0.05 ? Math.max(0, Math.min(1, kWh / home)) : null)
  const currency = t.currency ?? null
  const summary = (stats: DetailStat[], rest: Partial<DetailSummary> = {}): DetailSummary => ({
    stats,
    share: null,
    cost: null,
    estimated: false,
    currency,
    any: stats.some((s) => s.kWh !== null),
    ...rest
  })
  const parts = usageParts(t)
  switch (target.kind) {
    case 'solar':
      return summary([{ id: 'produced', kWh: num(t.solar), money: null }], { share: share(num(t.solar) === null ? null : parts.fromSolar) })
    case 'grid':
      return summary(
        [
          { id: 'bought', kWh: num(t.gridImport), money: num(t.cost) },
          { id: 'sold', kWh: num(t.gridExport), money: num(t.compensation) }
        ],
        { share: share(num(t.gridImport) === null ? null : parts.fromGrid), cost: netCost(t) }
      )
    case 'battery':
      return summary(
        [
          { id: 'discharged', kWh: num(t.batteryDischarge), money: null },
          { id: 'charged', kWh: num(t.batteryCharge), money: null }
        ],
        { share: share(num(t.batteryDischarge) === null ? null : parts.fromBattery) }
      )
    case 'home':
      return summary(
        [
          { id: 'used', kWh: home, money: null },
          { id: 'fromSolar', kWh: num(t.solar) === null ? null : parts.fromSolar, money: null },
          { id: 'fromBattery', kWh: num(t.batteryDischarge) === null ? null : parts.fromBattery, money: null },
          { id: 'fromGrid', kWh: num(t.gridImport) === null ? null : parts.fromGrid, money: null }
        ],
        { cost: netCost(t) }
      )
    default: {
      const id = deviceKey(history, target)
      const kWh = id === null ? null : (num(t.consumers?.[id]) ?? sumOf(history, id))
      const price = averagePrice(t)
      const money = kWh !== null && price !== null ? kWh * price : null
      return summary([{ id: 'used', kWh, money }], { share: share(kWh), cost: money, estimated: money !== null })
    }
  }
}

function sumOf(history: EnergyHistory, id: string): number | null {
  let total: number | null = null
  for (const bucket of history.buckets) {
    const v = num(bucket.consumers?.[id])
    if (v !== null) total = (total ?? 0) + v
  }
  return total === null || Math.abs(total) < EPSILON ? total : round(total)
}
