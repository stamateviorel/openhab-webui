import { onBeforeUnmount, ref, watch, type Ref } from 'vue'

import { getEnergyHistory, watchEnergyHistory } from './history-api'
import type { EnergyHistory, HistoryFailure, HistoryResult, PeriodRange } from './history-types'
import { containsNow, isFuture } from './history-period'
import { shouldReplace } from './history-refresh'

export type HistoryProblem = HistoryFailure | 'future' | 'empty'

function isEmpty(history: EnergyHistory): boolean {
  const t = history.totals
  const figures = [t.solar, t.gridImport, t.gridExport, t.batteryCharge, t.batteryDischarge, t.home]
  return (
    !figures.some((v) => typeof v === 'number') && !history.buckets.some((b) => b.solar != null || b.gridImport != null || b.home != null)
  )
}

/**
 * Loads the history of `range` and keeps it fresh while the range contains the current moment. Several cards asking
 * for the same range share one request.
 */
export function useHistoryData(range: Ref<PeriodRange>, serviceId: () => string | undefined) {
  const history = ref<EnergyHistory | null>(null)
  const loading = ref(true)
  const problem = ref<HistoryProblem | null>(null)
  let unwatch: (() => void) | null = null
  let generation = 0

  function show(result: HistoryResult, background: boolean = false) {
    // a read in the background changes nothing the viewer can see unless the numbers changed
    if (!shouldReplace(history.value, result, background)) {
      loading.value = false
      return
    }
    if (result.data) {
      history.value = result.data
      problem.value = isEmpty(result.data) ? 'empty' : null
    } else {
      history.value = null
      problem.value = result.error
    }
    loading.value = false
  }

  async function load() {
    const mine = ++generation
    if (isFuture(range.value)) {
      history.value = null
      problem.value = 'future'
      loading.value = false
      return
    }
    const result = await getEnergyHistory(range.value, serviceId() || undefined)
    // an older answer must not overwrite the one of the period chosen since
    if (mine !== generation) return
    show(result)
  }

  // the minute refresh is shared per period in history-api; here only the answer is taken
  function follow() {
    if (unwatch) unwatch()
    unwatch = null
    if (!isFuture(range.value) && containsNow(range.value)) {
      unwatch = watchEnergyHistory(range.value, serviceId() || undefined, (result) => show(result, true))
    }
  }

  // by what the period is, not by the object: a card given a new settings object every time its page redraws has the same period
  watch(
    () => [range.value.kind, range.value.from.getTime(), range.value.to.getTime(), range.value.interval, serviceId() || ''].join('|'),
    () => {
      loading.value = true
      void load()
      follow()
    },
    { immediate: true }
  )
  onBeforeUnmount(() => {
    if (unwatch) unwatch()
    unwatch = null
    generation++
  })

  return { history, loading, problem }
}
