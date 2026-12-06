<template>
  <energy-card-shell :context="context" :title="config.title || $t('energy.card.distribution')" :note="label">
    <energy-history-state :loading="loading" :problem="problem" :warnings="history?.warnings">
      <energy-distribution
        :history="history"
        :locale="locale"
        :top-devices="count(config.topDevices, 4)"
        :live="isToday && flag(config.showLive, true)" />
    </energy-history-state>
  </energy-card-shell>
</template>

<script>
import { computed } from 'vue'

import EnergyCardShell from '@/components/energy/energy-card-shell.vue'
import EnergyHistoryState from '@/components/energy/energy-history-state.vue'
import EnergyDistribution from '@/components/energy/energy-distribution.vue'
import { OhEnergyDistributionCardDefinition } from '@/assets/definitions/widgets/standard/cards'
import { count, flag, listOf, useEnergyCard } from '@/js/energy/dashboard-card'

export default {
  components: { EnergyCardShell, EnergyHistoryState, EnergyDistribution },
  props: {
    context: Object
  },
  widget: OhEnergyDistributionCardDefinition,
  setup(props) {
    const context = computed(() => props.context)
    return { ...useEnergyCard(context), count, flag, listOf }
  }
}
</script>
