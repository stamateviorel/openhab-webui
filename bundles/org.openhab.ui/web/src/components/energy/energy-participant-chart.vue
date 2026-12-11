<template>
  <v-chart class="energy-chart" :style="{ height: height + 'px' }" :option="option" :theme="theme" autoresize />
</template>

<script>
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { BarChart, LineChart } from 'echarts/charts'
import { AriaComponent, GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import 'echarts/theme/dark.js'
import VChart from 'vue-echarts'

import { ENERGY_COLORS, baseChartOption, useChartTheme, useFirstDrawAnimation } from '@/js/energy/dashboard-chart'
import { formatKwh } from '@/js/energy/history-transform'

use([AriaComponent, CanvasRenderer, BarChart, LineChart, GridComponent, LegendComponent, TooltipComponent])

const COLORS = {
  produced: ENERGY_COLORS.solar,
  bought: ENERGY_COLORS.gridImport,
  sold: ENERGY_COLORS.gridExport,
  charged: ENERGY_COLORS.batteryCharge,
  discharged: ENERGY_COLORS.battery,
  used: '#8a5cc2',
  fromSolar: ENERGY_COLORS.solar,
  fromBattery: ENERGY_COLORS.battery,
  fromGrid: ENERGY_COLORS.gridImport
}

/** One participant per bucket: bars above the axis for what it gives or uses, below it for what goes the other way. */
export default {
  components: { VChart },
  props: {
    /** See `participantChart`. */
    chart: { type: Object, required: true },
    kind: { type: String, required: true },
    locale: String,
    height: { type: Number, default: 240 }
  },
  setup() {
    return { theme: useChartTheme(), animate: useFirstDrawAnimation() }
  },
  computed: {
    option() {
      const base = baseChartOption(this.$t('energy.detail.aria'), this.animate)
      const names = this.chart.series.map((s) => this.$t('energy.detail.series.' + s.id))
      const series = this.chart.series.map((s, i) => ({
        name: names[i],
        type: 'bar',
        stack: s.stack,
        barMaxWidth: 28,
        itemStyle: { color: COLORS[s.id] },
        data: s.values
      }))
      const forecast = this.chart.forecast
      if (forecast) {
        series.push({
          name: this.$t('energy.solar.forecast'),
          type: 'line',
          showSymbol: false,
          smooth: true,
          lineStyle: { width: 2, type: 'dashed', color: ENERGY_COLORS.solarForecast },
          itemStyle: { color: ENERGY_COLORS.solarForecast },
          data: forecast
        })
      }
      const legend = series.length > 1
      return {
        ...base,
        legend: { ...base.legend, show: legend, data: series.map((s) => s.name) },
        grid: { ...base.grid, top: legend ? 44 : 28 },
        tooltip: {
          ...base.tooltip,
          // below the axis is only a drawing convention: the figure is the energy
          valueFormatter: (value) => (typeof value === 'number' ? formatKwh(Math.abs(value), this.locale) : '–')
        },
        xAxis: {
          type: 'category',
          data: this.chart.labels,
          axisTick: { alignWithLabel: true },
          axisLabel: this.kind === 'year' ? { interval: 0, fontSize: 10 } : { hideOverlap: true }
        },
        yAxis: {
          type: 'value',
          name: 'kWh',
          nameGap: 8,
          axisLabel: { formatter: (value) => String(Math.abs(value)) },
          splitLine: { lineStyle: { opacity: 0.4 } }
        },
        series
      }
    }
  }
}
</script>
