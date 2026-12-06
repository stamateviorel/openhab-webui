<template>
  <f7-block class="block-narrow energy-setup-step">
    <f7-col>
      <f7-block-title>{{ $t('energy.setup.objective.title') }}</f7-block-title>
      <f7-block-footer class="padding-horizontal">{{ $t('energy.setup.objective.intro') }}</f7-block-footer>
      <energy-card-select :cards="cards" :model-value="current" @update:model-value="choose" />
    </f7-col>
  </f7-block>
</template>

<script>
import EnergyCardSelect from '../energy-card-select.vue'

import { OBJECTIVES, objectiveOf, setObjective } from '@/js/energy/energy-setup-plain'
import { SERVICE_ENGINE } from '@/js/energy/energy-setup'

const ICONS = { cost: 'money_euro_circle', 'self-consumption': 'sun_max_fill', carbon: 'cloud_fill' }

export default {
  name: 'EnergySetupObjective',
  components: { EnergyCardSelect },
  props: { services: { type: Object, required: true } },
  computed: {
    service() {
      return this.services[SERVICE_ENGINE]
    },
    current() {
      return objectiveOf(this.service.desired)
    },
    cards() {
      return OBJECTIVES.map((value) => ({
        value,
        icon: ICONS[value],
        label: this.$t('energy.setup.objective.' + value),
        example: this.$t('energy.setup.objective.' + value + '.text')
      }))
    }
  },
  methods: {
    choose(value) {
      setObjective(this.service.desired, value, this.service.original)
    }
  }
}
</script>
