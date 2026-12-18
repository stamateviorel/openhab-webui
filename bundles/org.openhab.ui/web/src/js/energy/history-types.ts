export type PeriodKind = 'day' | 'week' | 'month' | 'year'
export type HistoryInterval = 'hour' | 'day' | 'month'

/** The figures every bucket and the totals carry. Null or absent: unknown, not zero. */
export interface HistoryFigures {
  gridImport?: number | null
  gridExport?: number | null
  solar?: number | null
  batteryCharge?: number | null
  batteryDischarge?: number | null
  home?: number | null
  consumers?: Record<string, number | null>
  cost?: number | null
  compensation?: number | null
  saved?: HistorySaved | null
}

/** What the site saved, in the currency of the totals. Absent or null: it could not be worked out. */
export interface HistorySaved {
  /** What buying the import when it was bought saved over buying it evenly over the period; negative when it cost more. */
  loadShifting?: number | null
  averageImportPrice?: number | null
  pricedImport?: number | null
  selfConsumedSolar?: number | null
  /** What the self-consumed solar would have cost from the grid in the same hours. */
  selfConsumption?: number | null
  total?: number | null
}

export interface HistoryBucket extends HistoryFigures {
  start: string
  end: string
}

export interface HistoryTotals extends HistoryFigures {
  selfSufficiency?: number | null
  selfConsumption?: number | null
  currency?: string | null
}

export interface HistoryConsumer {
  id: string
  label: string
  itemName?: string
  equipmentName?: string
}

export interface HistorySolarSlot {
  start: string
  kWh: number
}

export interface EnergyHistory {
  from: string
  to: string
  interval: HistoryInterval
  serviceId?: string
  unit: string
  buckets: HistoryBucket[]
  totals: HistoryTotals
  consumers: HistoryConsumer[]
  solarForecast?: HistorySolarSlot[] | null
  /** How each figure of `saved` is worked out, in the server's words, by its name. */
  savingsBasis?: Record<string, string> | null
  warnings: string[]
  /** The server is still building rollups for part of the period: the answer is worth asking for again soon. */
  incomplete?: boolean
}

export type HistoryFailure = 'unavailable' | 'no-persistence' | 'bad-range' | 'failed'

export interface HistoryResult {
  data: EnergyHistory | null
  error: HistoryFailure | null
}

export interface PeriodRange {
  kind: PeriodKind
  /** Local start of the period. */
  from: Date
  /** Local start of the next period (exclusive). */
  to: Date
  interval: HistoryInterval
}
