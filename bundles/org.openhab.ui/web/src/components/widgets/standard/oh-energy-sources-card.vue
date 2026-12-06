<template>
  <energy-card-shell :context="context" :title="config.title || $t('energy.card.sources')" :note="label">
    <energy-history-state :loading="loading" :problem="problem" :warnings="history?.warnings">
      <energy-sources-table :history="history" :locale="locale" :show-cost="flag(config.showCost, true)" />
    </energy-history-state>
  </energy-card-shell>
</template>

<script>
import { computed } from 'vue'

import EnergyCardShell from '@/components/energy/energy-card-shell.vue'
import EnergyHistoryState from '@/components/energy/energy-history-state.vue'
import EnergySourcesTable from '@/components/energy/energy-sources-table.vue'
import { OhEnergySourcesCardDefinition } from '@/assets/definitions/widgets/standard/cards'
import { count, flag, listOf, useEnergyCard } from '@/js/energy/dashboard-card'

export default {
  components: { EnergyCardShell, EnergyHistoryState, EnergySourcesTable },
  props: {
    context: Object
  },
  widget: OhEnergySourcesCardDefinition,
  setup(props) {
    const context = computed(() => props.context)
    return { ...useEnergyCard(context), count, flag, listOf }
  }
}
</script>
