<template>
  <energy-card-shell :context="context" :title="config.title || $t('energy.card.live')" :note="$t('energy.flow.live')">
    <energy-live :store="context?.store" :show-kpis="flag(config.showKpis, true)" :show-flow="flag(config.showFlow, true)" />
  </energy-card-shell>
</template>

<script>
import { computed } from 'vue'

import EnergyCardShell from '@/components/energy/energy-card-shell.vue'
import EnergyLive from '@/components/energy/energy-live.vue'
import { OhEnergyLiveCardDefinition } from '@/assets/definitions/widgets/standard/cards'
import { flag } from '@/js/energy/dashboard-card'
import { useWidgetContext } from '@/components/widgets/useWidgetContext'

export default {
  components: { EnergyCardShell, EnergyLive },
  props: {
    context: Object
  },
  widget: OhEnergyLiveCardDefinition,
  setup(props) {
    const context = computed(() => props.context)
    const { config } = useWidgetContext(context)
    return { config, flag }
  }
}
</script>
