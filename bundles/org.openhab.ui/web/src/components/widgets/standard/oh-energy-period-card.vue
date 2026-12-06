<template>
  <energy-card-shell :context="context" :title="config.title">
    <energy-period-bar :periods="listOf(config.periods, ['day', 'week', 'month', 'year'])">
      <template v-if="$slots.actions" #actions><slot name="actions" /></template>
      <template v-if="$slots.footer" #footer><slot name="footer" /></template>
    </energy-period-bar>
  </energy-card-shell>
</template>

<script>
import { computed } from 'vue'

import EnergyCardShell from '@/components/energy/energy-card-shell.vue'
import EnergyPeriodBar from '@/components/energy/energy-period-bar.vue'
import { OhEnergyPeriodCardDefinition } from '@/assets/definitions/widgets/standard/cards'
import { listOf } from '@/js/energy/dashboard-card'
import { useWidgetContext } from '@/components/widgets/useWidgetContext'

export default {
  components: { EnergyCardShell, EnergyPeriodBar },
  props: {
    context: Object
  },
  widget: OhEnergyPeriodCardDefinition,
  setup(props) {
    const context = computed(() => props.context)
    const { config } = useWidgetContext(context)
    return { config, listOf }
  }
}
</script>
