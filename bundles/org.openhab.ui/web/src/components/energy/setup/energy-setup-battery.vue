<template>
  <f7-block class="block-narrow energy-setup-step">
    <f7-col>
      <f7-block-title>{{ $t('energy.setup.battery.title') }}</f7-block-title>
      <energy-yes-no :model-value="answer" @update:model-value="toggleBattery" />

      <template v-if="draft.battery || pending">
        <energy-item-select
          :model-value="draft.battery?.item"
          :items="items"
          role="battery"
          :exclude="exclude"
          :label="$t('energy.setup.battery.power')"
          @update:model-value="selectPower" />
        <energy-item-select
          v-if="draft.battery"
          :model-value="config.soc"
          :items="items"
          role="soc"
          :exclude="exclude"
          :label="$t('energy.setup.battery.soc')"
          @update:model-value="(value) => setSlotKey(draft.battery, 'soc', value)" />

        <f7-card v-if="draft.battery" class="no-margin-horizontal">
          <f7-card-content class="no-padding">
            <energy-sign-check
              role="battery"
              :watts="states[draft.battery.item] ?? null"
              :invert="isInverted(draft.battery)"
              @update:invert="(value) => setInvert(draft.battery, value)" />
          </f7-card-content>
        </f7-card>

        <f7-list v-if="draft.battery" accordion-list class="energy-setup-more">
          <f7-list-item accordion-item :title="$t('energy.setup.battery.more')">
            <f7-accordion-content>
              <template v-if="draft.battery">
                <f7-block-title>{{ $t('energy.setup.meter.title') }}</f7-block-title>
                <energy-meter-select
                  :model-value="config.meter"
                  :items="items"
                  :exclude="exclude"
                  :hint="false"
                  :label="$t('energy.setup.meter.battery.charged')"
                  @update:model-value="(value) => setSlotKey(draft.battery, 'meter', value)" />
                <energy-meter-select
                  :model-value="config.returnMeter"
                  :items="items"
                  :exclude="exclude"
                  :label="$t('energy.setup.meter.battery.discharged')"
                  @update:model-value="(value) => setSlotKey(draft.battery, 'returnMeter', value)" />

                <f7-block-title>{{ $t('energy.setup.battery.control') }}</f7-block-title>
                <f7-list strong-ios dividers-ios class="no-margin-top">
                  <f7-list-item :title="$t('energy.setup.battery.control.on')" :footer="$t('energy.setup.battery.control.hint')">
                    <template #after>
                      <f7-toggle :checked="controlled" :aria-label="$t('energy.setup.battery.control.on')" @toggle:change="toggleControl" />
                    </template>
                  </f7-list-item>
                </f7-list>
                <template v-if="controlled">
                  <energy-item-select
                    :model-value="config.control"
                    :items="items"
                    role="setpoint"
                    :exclude="exclude"
                    :label="$t('energy.setup.battery.setpoint')"
                    @update:model-value="(value) => setSlotKey(draft.battery, 'control', value || '')" />
                  <f7-list strong-ios dividers-ios>
                    <f7-list-input
                      type="text"
                      inputmode="numeric"
                      :label="$t('energy.setup.battery.min')"
                      :info="$t('energy.setup.battery.min.hint')"
                      :value="config.min"
                      @input="(e) => setSlotKey(draft.battery, 'min', e.target.value.trim())" />
                    <f7-list-input
                      type="text"
                      inputmode="numeric"
                      :label="$t('energy.setup.battery.max')"
                      :info="$t('energy.setup.battery.max.hint')"
                      :value="config.max"
                      @input="(e) => setSlotKey(draft.battery, 'max', e.target.value.trim())" />
                  </f7-list>
                </template>
              </template>
            </f7-accordion-content>
          </f7-list-item>
        </f7-list>
      </template>
    </f7-col>
  </f7-block>
</template>

<script>
import EnergyItemSelect from './energy-item-select.vue'
import EnergyMeterSelect from './energy-meter-select.vue'
import EnergyYesNo from './energy-yes-no.vue'
import EnergySignCheck from './energy-sign-check.vue'

import { isInverted, setInvert, setSlotKey, slotFor, usedItems } from '@/js/energy/energy-setup'

export default {
  name: 'EnergySetupBattery',
  components: { EnergyItemSelect, EnergyMeterSelect, EnergySignCheck, EnergyYesNo },
  props: {
    draft: { type: Object, required: true },
    items: { type: Array, required: true },
    originals: { type: Object, required: true },
    states: { type: Object, required: true }
  },
  data() {
    // the person said there is a battery but has not picked its Item yet
    return { pending: false, controlOn: false, no: false }
  },
  computed: {
    answer() {
      if (this.draft.battery || this.pending) return true
      return this.no ? false : null
    },
    config() {
      return this.draft.battery?.decl.config ?? {}
    },
    controlled() {
      return this.controlOn || !!this.config.control || this.config.min != null || this.config.max != null
    },
    exclude() {
      return [...usedItems(this.draft)]
    }
  },
  methods: {
    isInverted,
    setInvert,
    setSlotKey,
    toggleBattery(on) {
      this.pending = on
      this.no = !on
      if (!on) this.draft.battery = null
    },
    selectPower(name) {
      this.pending = !name
      this.draft.battery = name ? slotFor(name, this.originals, 'provider', 'battery') : null
    },
    toggleControl(on) {
      this.controlOn = on
      if (!on && this.draft.battery) ['control', 'min', 'max'].forEach((key) => setSlotKey(this.draft.battery, key, ''))
    }
  }
}
</script>
