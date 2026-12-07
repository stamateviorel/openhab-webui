<template>
  <div class="energy-usage-chart">
    <v-chart
      ref="chart"
      :key="mode"
      class="energy-chart"
      :class="{ 'energy-chart-drill': canDrill }"
      :style="{ height: height + 'px' }"
      :option="option"
      :theme="theme"
      autoresize
      @zr:click="onClick" />
    <div v-if="canDrill" class="energy-chart-caption">{{ $t('energy.insight.tapHint.' + kind) }}</div>
    <div v-if="hasNegative && mode === 'energy'" class="energy-chart-caption">{{ $t('energy.usage.axis') }}</div>
  </div>
</template>

<style lang="stylus">
.energy-chart
  width 100%
.energy-chart-drill
  cursor pointer
.energy-chart-caption
  margin-top 4px
  font-size 12px
  text-align center
  color var(--f7-list-item-footer-text-color)
</style>

<script>
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { BarChart, LineChart } from 'echarts/charts'
import { AriaComponent, GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import 'echarts/theme/dark.js'
import VChart from 'vue-echarts'

import { ENERGY_COLORS, baseChartOption, legendRows, legendTop, useChartTheme, useFirstDrawAnimation } from '@/js/energy/dashboard-chart'
import { setSharedPeriod } from '@/js/energy/dashboard-period'
import { bucketFigures, drillTarget, tooltipLines } from '@/js/energy/history-insight'
import { firstDayOfWeek } from '@/js/energy/history-period'
import { usageSeries } from '@/js/energy/history-transform'

use([AriaComponent, CanvasRenderer, BarChart, LineChart, GridComponent, LegendComponent, TooltipComponent])

const SERIES = [
  { id: 'fromSolar', color: ENERGY_COLORS.solar, stack: 'use' },
  { id: 'fromBattery', color: ENERGY_COLORS.battery, stack: 'use' },
  { id: 'fromGrid', color: ENERGY_COLORS.gridImport, stack: 'use' },
  { id: 'toGrid', color: ENERGY_COLORS.gridExport, stack: 'out' },
  { id: 'toBattery', color: ENERGY_COLORS.batteryCharge, stack: 'out' }
]
const GHOST = '#8d8d8d'

/**
 * Home consumption per bucket by source above zero, export and battery charging below. A tap on a bar opens the day or
 * month it stands for. `previous` draws the same buckets of the period before as a dashed line.
 */
export default {
  components: { VChart },
  props: {
    history: { type: Object, required: true },
    kind: { type: String, required: true },
    locale: String,
    /** The ids of the series drawn. */
    series: { type: Array, default: () => SERIES.map((s) => s.id) },
    height: { type: Number, default: 300 },
    /** `energy` for the kWh by source, `cost` for the money per bucket. */
    mode: { type: String, default: 'energy' },
    /** The history of the period before, or null. */
    previous: { type: Object, default: null },
    previousLabel: { type: String, default: '' },
    drill: { type: Boolean, default: false }
  },
  setup() {
    return { theme: useChartTheme(), animate: useFirstDrawAnimation() }
  },
  data() {
    return { width: 360, observer: null }
  },
  mounted() {
    const measure = () => (this.width = this.$el.clientWidth || this.width)
    measure()
    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver(measure)
      this.observer.observe(this.$el)
    }
  },
  beforeUnmount() {
    this.observer?.disconnect()
  },
  computed: {
    data() {
      return usageSeries(this.history, this.kind, this.locale)
    },
    currency() {
      return this.history.totals?.currency
    },
    canDrill() {
      return this.drill && this.kind !== 'day'
    },
    hasNegative() {
      return ['toGrid', 'toBattery'].some(
        (id) => this.series.includes(id) && (this.data[id] || []).some((v) => typeof v === 'number' && v < 0)
      )
    },
    figures() {
      return this.history.buckets.map((b) => bucketFigures(b))
    },
    previousFigures() {
      return this.previous ? this.previous.buckets.map((b) => bucketFigures(b)) : []
    },
    ghost() {
      if (!this.previous) return null
      return this.history.buckets.map((_, i) => {
        const f = this.previousFigures[i]
        return f ? (this.mode === 'cost' ? f.cost : f.used) : null
      })
    },
    option() {
      const names = (id) => this.$t('energy.usage.' + id)
      const cost = this.mode === 'cost'
      const chosen = cost ? [] : SERIES.filter((s) => this.series.includes(s.id))
      const legendNames = chosen.map((s) => names(s.id))
      const base = baseChartOption(this.$t('energy.usage.aria'), this.animate)
      const series = chosen.map((s) => ({
        name: names(s.id),
        type: 'bar',
        stack: s.stack,
        barMaxWidth: 28,
        cursor: this.canDrill ? 'pointer' : 'default',
        emphasis: { focus: 'series' },
        itemStyle: { color: s.color },
        data: this.data[s.id]
      }))
      if (cost) {
        series.push({
          name: this.$t('energy.insight.costSeries'),
          type: 'bar',
          barMaxWidth: 28,
          cursor: this.canDrill ? 'pointer' : 'default',
          data: this.figures.map((f) => ({
            value: f.cost === null ? null : Math.round(f.cost * 100) / 100,
            itemStyle: { color: f.cost !== null && f.cost < 0 ? ENERGY_COLORS.gridExport : ENERGY_COLORS.gridImport }
          }))
        })
        legendNames.push(this.$t('energy.insight.costSeries'))
      }
      if (this.ghost) {
        series.push({
          name: this.previousLabel,
          type: 'line',
          showSymbol: this.history.buckets.length <= 14,
          symbolSize: 5,
          z: 5,
          silent: true,
          lineStyle: { width: 2, type: 'dashed', color: GHOST },
          itemStyle: { color: GHOST },
          data: this.ghost
        })
        legendNames.push(this.previousLabel)
      }
      return {
        ...base,
        color: [...chosen.map((s) => s.color), GHOST],
        legend: { ...base.legend, data: legendNames },
        grid: { ...base.grid, top: legendTop(legendRows(legendNames, this.width)) },
        tooltip: { ...base.tooltip, formatter: (params) => this.tip(params) },
        xAxis: {
          type: 'category',
          data: this.data.labels,
          axisTick: { alignWithLabel: true },
          axisLabel: this.kind === 'year' ? { interval: 0, fontSize: this.width < 420 ? 10 : 12 } : { hideOverlap: true }
        },
        yAxis: {
          type: 'value',
          name: cost ? this.currency || '' : 'kWh',
          nameGap: 8,
          splitLine: { lineStyle: { opacity: 0.4 } },
          axisLabel: { formatter: (value) => Math.abs(value) }
        },
        series
      }
    }
  },
  methods: {
    heading(index) {
      const start = new Date(this.history.buckets[index].start)
      const fmt = (options) => new Intl.DateTimeFormat(this.locale, options).format(start)
      if (this.kind === 'year') return fmt({ month: 'long', year: 'numeric' })
      if (this.kind === 'day') return fmt({ weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
      return fmt({ weekday: 'short', day: 'numeric', month: 'short' })
    },
    tip(params) {
      const list = Array.isArray(params) ? params : [params]
      const index = list[0]?.dataIndex
      if (index === undefined || !this.history.buckets[index]) return ''
      const before = this.previousFigures[index]
      const last = this.previous && before ? { label: this.previousLabel, used: before.used, cost: before.cost } : null
      const lines = tooltipLines(this.figures[index], this.currency, this.locale, (k, p) => this.$t(k, p), last, this.mode)
      return `<b>${this.heading(index)}</b><br>${lines.join('<br>')}`
    },
    onClick(event) {
      if (!this.canDrill) return
      const chart = this.$refs.chart
      const point = [event.offsetX, event.offsetY]
      if (!chart || !chart.containPixel('grid', point)) return
      const index = Math.round(chart.convertFromPixel('grid', point)[0])
      const bucket = this.history.buckets[index]
      const target = bucket && drillTarget(this.kind, new Date(bucket.start))
      if (target) setSharedPeriod(target.kind, target.anchor, firstDayOfWeek(this.locale))
    }
  }
}
</script>
