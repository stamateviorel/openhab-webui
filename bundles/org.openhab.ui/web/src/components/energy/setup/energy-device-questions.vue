<template>
  <div class="energy-device-questions">
    <f7-block-title class="energy-device-question">{{ $t('energy.setup.device.phases') }}</f7-block-title>
    <f7-block-footer class="padding-horizontal">{{ $t('energy.setup.device.phases.hint') }}</f7-block-footer>
    <f7-segmented strong tag="div" class="energy-device-phases">
      <f7-button :active="phases.kind === 'one'" @click="choosePhases({ kind: 'one', phase: phases.kind === 'one' ? phases.phase : 1 })">{{
        $t('energy.setup.fuse.phases.one')
      }}</f7-button>
      <f7-button :active="phases.kind === 'three'" @click="choosePhases({ kind: 'three' })">{{
        $t('energy.setup.fuse.phases.three')
      }}</f7-button>
    </f7-segmented>
    <template v-if="phases.kind === 'one'">
      <f7-block-footer class="padding-horizontal">{{ $t('energy.setup.device.phases.which') }}</f7-block-footer>
      <f7-segmented strong tag="div" class="energy-device-phases">
        <f7-button v-for="n in 3" :key="n" :active="phases.phase === n" @click="choosePhases({ kind: 'one', phase: n })"
          >L{{ n }}</f7-button
        >
      </f7-segmented>
    </template>
    <f7-list v-else-if="phases.kind === 'other'" strong-ios dividers-ios class="no-margin-top">
      <f7-list-input
        type="text"
        :label="$t('energy.setup.device.phases.other')"
        :info="$t('energy.setup.device.phases.other.hint')"
        :value="phases.text"
        @input="choosePhases({ kind: 'other', text: $event.target.value.trim() })" />
    </f7-list>
    <f7-block-footer v-else-if="phases.kind === 'none' && fuseLimited" class="padding-horizontal text-color-orange">{{
      $t('energy.setup.device.phases.missing')
    }}</f7-block-footer>

    <f7-block-title class="energy-device-question">{{ $t('energy.setup.device.ready.' + (charger ? 'charger' : 'other')) }}</f7-block-title>
    <energy-item-select
      :model-value="config.ready"
      :items="items"
      role="any"
      :exclude="exclude"
      :label="$t('energy.setup.device.ready.label')"
      @update:model-value="(value) => setKey('ready', value || '')" />
    <f7-block-footer class="padding-horizontal">{{
      $t('energy.setup.device.ready.hint.' + (charger ? 'charger' : 'other'))
    }}</f7-block-footer>

    <f7-block-title class="energy-device-question">{{
      $t(charger ? 'energy.setup.device.belowMinimum.charger' : 'energy.setup.device.belowMinimum')
    }}</f7-block-title>
    <f7-list class="no-margin-top energy-below-minimum" strong-ios dividers-ios>
      <f7-list-item
        v-for="option in ['stop', 'hold']"
        :key="option"
        radio
        radio-icon="start"
        :name="'belowMinimum-' + uid"
        :value="option"
        :checked="belowMinimum === option"
        :title="$t('energy.setup.device.belowMinimum.' + option)"
        :footer="$t('energy.setup.device.belowMinimum.' + option + '.hint')"
        @change="setKey('belowMinimum', option === 'hold' ? 'hold' : '')" />
    </f7-list>
  </div>
</template>

<style lang="stylus">
.energy-device-questions
  .energy-device-question
    margin-top 20px
    white-space normal
    line-height 1.3
  .energy-device-phases
    max-width 280px
    margin 4px var(--f7-block-padding-horizontal) 8px
</style>

<script>
import EnergyItemSelect from './energy-item-select.vue'

import { phaseChoice, setPhaseChoice } from '@/js/energy/energy-setup-plain'

let next = 0

/** The plain questions of a device whose power can be set, such as a car charger: phases, readiness and the floor. */
export default {
  name: 'EnergyDeviceQuestions',
  components: { EnergyItemSelect },
  props: {
    /** The declaration's configuration, edited in place. */
    config: { type: Object, required: true },
    items: { type: Array, required: true },
    exclude: { type: Array, default: () => [] },
    /** The kind the person picked; a charger gets questions about the car. */
    kind: { type: String, default: null },
    fuseLimited: Boolean
  },
  emits: ['change'],
  data() {
    return { uid: next++ }
  },
  computed: {
    charger() {
      return this.kind === 'charger'
    },
    phases() {
      return phaseChoice(this.config.phases)
    },
    belowMinimum() {
      return String(this.config.belowMinimum ?? 'stop')
        .trim()
        .toLowerCase() === 'hold'
        ? 'hold'
        : 'stop'
    }
  },
  methods: {
    choosePhases(choice) {
      setPhaseChoice(this.config, choice)
      this.$emit('change', 'phases')
    },
    // the default is not written: a declaration only names what differs
    setKey(key, value) {
      if (value === '' || value === null || value === undefined) delete this.config[key]
      else this.config[key] = value
      this.$emit('change', key)
    }
  }
}
</script>
