<template>
  <energy-card-shell :context="context" :title="config.title || $t('energy.card.usage')" :note="label">
    <energy-history-state :loading="loading" :problem="problem" :warnings="history?.warnings">
      <energy-usage-chart
        :history="history"
        :kind="range.kind"
        :locale="locale"
        :series="listOf(config.series, ['fromSolar', 'fromBattery', 'fromGrid', 'toGrid', 'toBattery'])"
        :height="count(config.height, 300, 120)" />
    </energy-history-state>
  </energy-card-shell>
</template>

<script>
import { computed } from 'vue'

import EnergyCardShell from '@/components/energy/energy-card-shell.vue'
import EnergyHistoryState from '@/components/energy/energy-history-state.vue'
import EnergyUsageChart from '@/components/energy/energy-usage-chart.vue'
import { OhEnergyUsageCardDefinition } from '@/assets/definitions/widgets/standard/cards'
import { count, flag, listOf, useEnergyCard } from '@/js/energy/dashboard-card'

export default {
  components: { EnergyCardShell, EnergyHistoryState, EnergyUsageChart },
  props: {
    context: Object
  },
  widget: OhEnergyUsageCardDefinition,
  setup(props) {
    const context = computed(() => props.context)
    return { ...useEnergyCard(context), count, flag, listOf }
  }
}
</script>
