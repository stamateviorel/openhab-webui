import type { EnergyHistory, HistoryResult, PeriodKind } from './history-types'

const MINUTE = 60000

/** How often a period that contains the current moment is read again. */
const CADENCE: Record<PeriodKind, number> = { day: MINUTE, week: 5 * MINUTE, month: 15 * MINUTE, year: 15 * MINUTE }

/** While the server is still building the rollups of a period the answer changes quickly. */
const INCOMPLETE_MS = 30000

/** The wait before a period is read again; `incomplete` is what the last answer said. */
export function refreshDelay(kind: PeriodKind, incomplete: boolean): number {
  return incomplete ? Math.min(INCOMPLETE_MS, CADENCE[kind]) : CADENCE[kind]
}

/** Whether two answers draw the same picture: the buckets, the totals and what goes with them. */
export function sameHistory(a: EnergyHistory | null | undefined, b: EnergyHistory | null | undefined): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return JSON.stringify(a) === JSON.stringify(b)
}

/**
 * Whether a background answer should replace what is shown: never an error over a picture that is already there, and
 * never an identical picture.
 */
export function shouldReplace(current: EnergyHistory | null, result: HistoryResult, background: boolean): boolean {
  if (!result.data) return !(background && current)
  return !sameHistory(current, result.data)
}
