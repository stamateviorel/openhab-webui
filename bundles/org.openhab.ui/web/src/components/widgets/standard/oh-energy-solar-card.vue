<template>
  <energy-card-shell :context="context" :title="config.title || $t('energy.card.solar')" :note="label">
    <energy-history-state :loading="loading" :problem="problem" :warnings="history?.warnings">
      <energy-solar-chart
        :history="history"
        :kind="range.kind"
        :locale="locale"
        :show-forecast="flag(config.showForecast, true)"
        :height="count(config.height, 240, 120)" />
    </energy-history-state>
  </energy-card-shell>
</template>

<script>
import { computed } from 'vue'

import EnergyCardShell from '@/components/energy/energy-card-shell.vue'
import EnergyHistoryState from '@/components/energy/energy-history-state.vue'
import EnergySolarChart from '@/components/energy/energy-solar-chart.vue'
import { OhEnergySolarCardDefinition } from '@/assets/definitions/widgets/standard/cards'
import { count, flag, listOf, useEnergyCard } from '@/js/energy/dashboard-card'

export default {
  components: { EnergyCardShell, EnergyHistoryState, EnergySolarChart },
  props: {
    context: Object
  },
  widget: OhEnergySolarCardDefinition,
  setup(props) {
    const context = computed(() => props.context)
    return { ...useEnergyCard(context), count, flag, listOf }
  }
}
</script>
