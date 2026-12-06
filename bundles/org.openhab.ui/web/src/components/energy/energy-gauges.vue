<template>
  <div class="energy-gauges">
    <energy-gauge
      v-if="shown.includes('selfSufficiency')"
      :value="figures.selfSufficiency"
      :label="$t('energy.gauges.selfSufficiency')"
      color="var(--f7-color-green)"
      :locale="locale" />
    <energy-gauge
      v-if="shown.includes('selfConsumption')"
      :value="figures.selfConsumption"
      :label="$t('energy.gauges.selfConsumption')"
      color="var(--f7-color-yellow)"
      :locale="locale" />
  </div>
</template>

<style lang="stylus">
.energy-gauges
  display grid
  grid-template-columns repeat(auto-fit, minmax(140px, 1fr))
  gap 16px
</style>

<script>
import EnergyGauge from '@/components/energy/energy-gauge.vue'
import { gaugeFigures } from '@/js/energy/history-transform'

export default {
  components: { EnergyGauge },
  props: {
    history: { type: Object, required: true },
    locale: String,
    shown: { type: Array, default: () => ['selfSufficiency', 'selfConsumption'] }
  },
  computed: {
    figures() {
      return gaugeFigures(this.history.totals)
    }
  }
}
</script>
