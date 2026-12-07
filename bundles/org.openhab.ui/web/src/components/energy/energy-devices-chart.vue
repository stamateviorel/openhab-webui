<template>
  <v-chart
    ref="chart"
    class="energy-chart"
    :class="{ 'energy-chart-drill': canDrill }"
    :style="{ height: height + 'px' }"
    :option="option"
    :theme="theme"
    autoresize
    @zr:click="onClick" />
</template>

<script>
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { BarChart } from 'echarts/charts'
import { AriaComponent, GridComponent, TooltipComponent } from 'echarts/components'
import 'echarts/theme/dark.js'
import VChart from 'vue-echarts'

import { baseChartOption, useChartTheme, useFirstDrawAnimation } from '@/js/energy/dashboard-chart'
import { setSharedPeriod } from '@/js/energy/dashboard-period'
import { deviceTimeSeries, drillTarget } from '@/js/energy/history-insight'
import { bucketLabel, firstDayOfWeek } from '@/js/energy/history-period'
import { formatKwh } from '@/js/energy/history-transform'

use([AriaComponent, CanvasRenderer, BarChart, GridComponent, TooltipComponent])

/** What each device used per bucket, stacked, with what no device accounts for on top. The ranking list is its legend. */
export default {
  components: { VChart },
  props: {
    history: { type: Object, required: true },
    kind: { type: String, required: true },
    /** The ranked devices, see `rankDevices`; the order is the order of the stack. */
    rows: { type: Array, required: true },
    colors: { type: Array, required: true },
    locale: String,
    height: { type: Number, default: 260 }
  },
  setup() {
    return { theme: useChartTheme(), animate: useFirstDrawAnimation() }
  },
  computed: {
    canDrill() {
      return this.kind !== 'day'
    },
    series() {
      return deviceTimeSeries(this.history, this.rows)
    },
    labels() {
      return this.history.buckets.map((b) => bucketLabel(this.kind, new Date(b.start), this.locale))
    },
    option() {
      const base = baseChartOption(this.$t('energy.devices.aria'), this.animate)
      return {
        aria: base.aria,
        backgroundColor: 'transparent',
        animation: this.animate,
        animationDuration: 300,
        grid: { left: 4, right: 8, top: 24, bottom: 4, containLabel: true },
        tooltip: { ...base.tooltip, formatter: (params) => this.tip(params) },
        xAxis: {
          type: 'category',
          data: this.labels,
          axisTick: { alignWithLabel: true },
          axisLabel: this.kind === 'year' ? { interval: 0, fontSize: 10 } : { hideOverlap: true }
        },
        yAxis: { type: 'value', name: 'kWh', nameGap: 8, splitLine: { lineStyle: { opacity: 0.4 } } },
        series: this.rows.map((row, i) => ({
          name: row.label,
          type: 'bar',
          stack: 'devices',
          barMaxWidth: 28,
          cursor: this.canDrill ? 'pointer' : 'default',
          emphasis: { focus: 'series' },
          itemStyle: { color: this.colors[i] },
          data: this.series.values[row.id]
        }))
      }
    }
  },
  methods: {
    tip(params) {
      const list = (Array.isArray(params) ? params : [params]).filter((p) => typeof p.value === 'number' && p.value > 0.004)
      if (!list.length) return ''
      const total = list.reduce((sum, p) => sum + p.value, 0)
      const lines = [...list].reverse().map((p) => `${p.marker}${p.seriesName}: ${formatKwh(p.value, this.locale)}`)
      return `<b>${list[0].name}</b> · ${formatKwh(total, this.locale)}<br>${lines.join('<br>')}`
    },
    onClick(event) {
      if (!this.canDrill) return
      const chart = this.$refs.chart
      const point = [event.offsetX, event.offsetY]
      if (!chart || !chart.containPixel('grid', point)) return
      const bucket = this.history.buckets[Math.round(chart.convertFromPixel('grid', point)[0])]
      const target = bucket && drillTarget(this.kind, new Date(bucket.start))
      if (target) setSharedPeriod(target.kind, target.anchor, firstDayOfWeek(this.locale))
    }
  }
}
</script>
