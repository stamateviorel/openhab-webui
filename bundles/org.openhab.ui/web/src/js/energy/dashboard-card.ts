import { computed, type Ref } from 'vue'

import { useWidgetContext } from '@/components/widgets/useWidgetContext'
import type { WidgetContext } from '@/components/widgets/types'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'

import { usePeriod } from './dashboard-period'
import { useHistoryData } from './history-data'
import { periodLabel } from './history-period'

export interface EnergyCardConfig {
  title?: string
  energyPeriod?: string
  serviceId?: string
  height?: number | string
  [key: string]: unknown
}

/** A setting given as a boolean, the strings "true" and "false", or not at all. */
export function flag(value: unknown, fallback: boolean): boolean {
  if (value === undefined || value === null || value === '') return fallback
  return value === true || value === 'true'
}

/** A positive integer setting, or the fallback. */
export function count(value: unknown, fallback: number, min: number = 0): number {
  const n = typeof value === 'string' ? Number(value) : value
  return typeof n === 'number' && Number.isFinite(n) && n >= min ? Math.floor(n) : fallback
}

/** The ids of a multi-value setting, which arrives as a list or as a comma separated string. */
export function listOf(value: unknown, all: string[]): string[] {
  const list: unknown[] = Array.isArray(value)
    ? value
    : typeof value === 'string' && value
      ? value.split(',').map((v: string) => v.trim())
      : []
  const picked = list.filter((id): id is string => typeof id === 'string' && all.includes(id))
  return picked.length ? picked : all
}

/** What every card that shows the history of a period needs: its settings, its period and its figures. */
export function useEnergyCard(context: Ref<WidgetContext>) {
  const { config } = useWidgetContext<EnergyCardConfig>(context)
  const locale = computed(() => useRuntimeStore().locale)
  const view = usePeriod(
    () => config.value.energyPeriod,
    () => locale.value
  )
  const data = useHistoryData(view.range, () => config.value.serviceId || undefined)
  const label = computed(() => periodLabel(view.range.value, locale.value))
  return { config, locale, label, ...view, ...data }
}
