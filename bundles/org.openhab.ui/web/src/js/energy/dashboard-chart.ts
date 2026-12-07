import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

import { useUIOptionsStore } from '@/js/stores/useUIOptionsStore'

/** The colors of the energy cards, the same ones the live chart and the flow diagram use. */
export const ENERGY_COLORS = {
  solar: '#ffb300',
  solarForecast: '#fb8c00',
  gridImport: '#e53935',
  gridExport: '#43a047',
  battery: '#26a69a',
  batteryCharge: '#80cbc4',
  home: '#42a5f5',
  untracked: '#9e9e9e'
}

/** Whether the charts take the dark ECharts theme. */
export function useChartTheme() {
  const store = useUIOptionsStore()
  return computed(() => (store.darkMode === 'dark' ? 'dark' : undefined))
}

/** How long the first draw of a chart may animate; a refresh of the numbers after that changes them in place. */
export const FIRST_DRAW_MS = 800

/** True while a chart is new. The option of a chart carries it as `animation`, so that later refreshes do not replay it. */
export function useFirstDrawAnimation() {
  const animate = ref(true)
  let timer: ReturnType<typeof setTimeout> | null = null
  onMounted(() => {
    timer = setTimeout(() => (animate.value = false), FIRST_DRAW_MS)
  })
  onBeforeUnmount(() => {
    if (timer) clearTimeout(timer)
  })
  return animate
}

/** The axis, grid, tooltip and screen reader settings the bar charts of the cards share; `description` says what the chart shows. */
export function baseChartOption(description?: string, animate: boolean = true) {
  return {
    animation: animate,
    aria: { enabled: true, label: description ? { description } : undefined },
    backgroundColor: 'transparent',
    animationDuration: 300,
    grid: { left: 4, right: 8, top: 44, bottom: 4, containLabel: true },
    tooltip: { trigger: 'axis', confine: true, axisPointer: { type: 'shadow' } },
    legend: { top: 0, type: 'plain', textStyle: { fontSize: 12 } }
  }
}

const LEGEND_ROW = 22
const LEGEND_ENTRY = (name: string) => 38 + name.length * 6.5

/** How many rows a plain legend of these names needs in a chart of this width: it wraps instead of paging. */
export function legendRows(names: string[], width: number): number {
  if (!names.length) return 0
  const usable = Math.max(width - 16, 100)
  let rows = 1
  let used = 0
  for (const name of names) {
    const entry = LEGEND_ENTRY(name)
    if (used > 0 && used + entry > usable) {
      rows += 1
      used = 0
    }
    used += entry
  }
  return rows
}

/** The top margin of the plot that leaves room for a legend of that many rows. */
export function legendTop(rows: number): number {
  return Math.max(rows, 1) * LEGEND_ROW + 22
}
