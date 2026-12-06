<template>
  <energy-card-shell :context="context" :title="config.title || $t('energy.card.gauges')" :note="label">
    <energy-history-state :loading="loading" :problem="problem" :warnings="history?.warnings">
      <energy-gauges :history="history" :locale="locale" :shown="listOf(config.gauges, ['selfSufficiency', 'selfConsumption'])" />
    </energy-history-state>
  </energy-card-shell>
</template>

<script>
import { computed } from 'vue'

import EnergyCardShell from '@/components/energy/energy-card-shell.vue'
import EnergyHistoryState from '@/components/energy/energy-history-state.vue'
import EnergyGauges from '@/components/energy/energy-gauges.vue'
import { OhEnergyGaugesCardDefinition } from '@/assets/definitions/widgets/standard/cards'
import { count, flag, listOf, useEnergyCard } from '@/js/energy/dashboard-card'

export default {
  components: { EnergyCardShell, EnergyHistoryState, EnergyGauges },
  props: {
    context: Object
  },
  widget: OhEnergyGaugesCardDefinition,
  setup(props) {
    const context = computed(() => props.context)
    return { ...useEnergyCard(context), count, flag, listOf }
  }
}
</script>
