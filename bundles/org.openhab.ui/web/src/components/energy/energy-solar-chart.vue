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
import { getEnergyStatus } from '@/js/energy/energy-api'
import { formatKwh, solarSeries } from '@/js/energy/history-transform'

use([AriaComponent, CanvasRenderer, BarChart, LineChart, GridComponent, LegendComponent, TooltipComponent])

/** Solar production per bucket as bars, the forecast as a line over them. */
export default {
  components: { VChart },
  props: {
    history: { type: Object, required: true },
    kind: { type: String, required: true },
    locale: String,
    showForecast: { type: Boolean, default: true },
    height: { type: Number, default: 240 }
  },
  setup() {
    return { theme: useChartTheme(), animate: useFirstDrawAnimation() }
  },
  data() {
    return { correction: null }
  },
  async mounted() {
    const status = await getEnergyStatus()
    const learned = status?.lastCycle?.solarForecast?.learnedFactor
    if (typeof learned === 'number' && Number.isFinite(learned) && learned > 0) this.correction = learned
  },
  computed: {
    data() {
      return solarSeries(this.history, this.kind, this.locale, this.correction)
    },
    option() {
      const base = baseChartOption(this.$t('energy.solar.aria'), this.animate)
      const forecast = this.showForecast && this.data.hasForecast
      const production = this.$t('energy.solar.production')
      const forecastName = this.$t(this.correction ? 'energy.solar.forecastCorrected' : 'energy.solar.forecast')
      const series = [
        {
          name: production,
          type: 'bar',
          barMaxWidth: 28,
          itemStyle: { color: ENERGY_COLORS.solar },
          data: this.data.production
        }
      ]
      if (forecast) {
        series.push({
          name: forecastName,
          type: 'line',
          showSymbol: false,
          smooth: true,
          lineStyle: { width: 2, type: 'dashed', color: ENERGY_COLORS.solarForecast },
          itemStyle: { color: ENERGY_COLORS.solarForecast },
          data: this.data.forecast
        })
      }
      return {
        ...base,
        color: [ENERGY_COLORS.solar, ENERGY_COLORS.solarForecast],
        legend: { ...base.legend, show: forecast, data: series.map((s) => s.name) },
        grid: { ...base.grid, top: forecast ? 44 : 28 },
        tooltip: {
          ...base.tooltip,
          valueFormatter: (value) => (typeof value === 'number' ? formatKwh(value, this.locale) : '–')
        },
        xAxis: {
          type: 'category',
          data: this.data.labels,
          axisTick: { alignWithLabel: true },
          axisLabel: this.kind === 'year' ? { interval: 0, fontSize: 10 } : { hideOverlap: true }
        },
        yAxis: { type: 'value', name: 'kWh', nameGap: 8, splitLine: { lineStyle: { opacity: 0.4 } } },
        series
      }
    }
  }
}
</script>
