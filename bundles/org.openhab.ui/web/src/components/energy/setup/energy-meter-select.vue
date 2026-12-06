<template>
  <div class="energy-meter-select">
    <energy-item-select
      :model-value="modelValue"
      :items="items"
      role="meter"
      :exclude="available"
      :label="label"
      @update:model-value="(value) => $emit('update:modelValue', value || '')" />
    <f7-block-footer v-if="hint" class="padding-horizontal">{{ $t('energy.setup.meter.hint') }}</f7-block-footer>
  </div>
</template>

<script>
import EnergyItemSelect from './energy-item-select.vue'

/** The optional picker of a cumulative energy counter (a kWh Item that only goes up). */
export default {
  name: 'EnergyMeterSelect',
  components: { EnergyItemSelect },
  props: {
    modelValue: String,
    items: { type: Array, required: true },
    /** The Items other places already use. The Item chosen here is not left out of its own list. */
    exclude: { type: Array, default: () => [] },
    label: String,
    /** Shows the sentence that says why a counter helps. */
    hint: { type: Boolean, default: true }
  },
  emits: ['update:modelValue'],
  computed: {
    available() {
      return this.exclude.filter((name) => name !== this.modelValue)
    }
  }
}
</script>
