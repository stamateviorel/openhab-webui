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

        <template v-if="draft.battery">
          <f7-block-title medium class="energy-battery-question">{{ $t('energy.setup.battery.control.on') }}</f7-block-title>
          <f7-block-footer class="padding-horizontal">{{ $t('energy.setup.battery.control.hint') }}</f7-block-footer>
          <energy-yes-no :model-value="controlled" @update:model-value="toggleControl" />

          <template v-if="controlled">
            <energy-item-select
              :model-value="config.control"
              :items="items"
              role="setpoint"
              :exclude="exclude"
              :label="$t('energy.setup.battery.setpoint')"
              @update:model-value="(value) => setSlotKey(draft.battery, 'control', value || '')" />
            <f7-block-footer class="padding-horizontal">{{ $t('energy.setup.battery.setpoint.hint') }}</f7-block-footer>
            <f7-list strong-ios dividers-ios>
              <f7-list-input
                type="text"
                inputmode="numeric"
                :label="$t('energy.setup.battery.min')"
                :info="$t('energy.setup.battery.min.hint')"
                :value="config.min"
                :error-message="limitError('min')"
                :error-message-force="!!limitError('min')"
                @input="(e) => setSlotKey(draft.battery, 'min', e.target.value.trim())" />
              <f7-list-input
                type="text"
                inputmode="numeric"
                :label="$t('energy.setup.battery.max')"
                :info="$t('energy.setup.battery.max.hint')"
                :value="config.max"
                :error-message="limitError('max')"
                :error-message-force="!!limitError('max')"
                @input="(e) => setSlotKey(draft.battery, 'max', e.target.value.trim())" />
            </f7-list>

            <template v-if="config.control && engine && hasEngineSetting('batteryStrategy')">
              <f7-block-title medium class="energy-battery-question">{{ $t('energy.setup.battery.questions') }}</f7-block-title>
              <f7-block-footer class="padding-horizontal">{{ $t('energy.setup.battery.questions.hint') }}</f7-block-footer>
              <f7-list strong-ios dividers-ios>
                <f7-list-input
                  type="number"
                  min="0"
                  step="any"
                  inputmode="decimal"
                  :label="$t('energy.setup.battery.capacity')"
                  :info="$t('energy.setup.battery.capacity.hint')"
                  :value="engine.desired.batteryCapacity ?? ''"
                  :error-message="issueText('capacity') || issueText('priceAware')"
                  :error-message-force="!!(issueText('capacity') || issueText('priceAware'))"
                  clear-button
                  @input="setEngineNumber('batteryCapacity', $event.target.value)" />
                <f7-list-input
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  inputmode="numeric"
                  :label="$t('energy.setup.battery.reserve')"
                  :info="$t('energy.setup.battery.reserve.hint')"
                  :placeholder="reserveDefault"
                  :value="engine.desired.batteryReserveSoc ?? ''"
                  :error-message="issueText('reserve')"
                  :error-message-force="!!issueText('reserve')"
                  clear-button
                  @input="setEngineNumber('batteryReserveSoc', $event.target.value)" />
              </f7-list>
              <f7-block-title class="energy-battery-question">{{ $t('energy.setup.battery.grid') }}</f7-block-title>
              <f7-list strong-ios dividers-ios class="no-margin-top">
                <f7-list-item
                  v-for="value in ['self-consumption', 'price-aware']"
                  :key="value"
                  radio
                  radio-icon="start"
                  name="energy-battery-strategy"
                  :title="$t('energy.setup.battery.grid.' + value)"
                  :footer="$t('energy.setup.battery.grid.' + value + '.hint')"
                  :checked="strategy === value ? true : null"
                  @change="setStrategy(value)" />
              </f7-list>
            </template>
          </template>

          <f7-list accordion-list class="energy-setup-more">
            <f7-list-item accordion-item :title="$t('energy.setup.battery.more')">
              <f7-accordion-content>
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
                <f7-block-footer class="padding-horizontal margin-top">{{ $t('energy.setup.battery.more.hint') }}</f7-block-footer>
              </f7-accordion-content>
            </f7-list-item>
          </f7-list>
        </template>
      </template>
    </f7-col>
  </f7-block>
</template>

<style lang="stylus">
.energy-setup-step
  .energy-battery-question
    margin-top 24px
    white-space normal
    line-height 1.3
</style>

<script>
import EnergyItemSelect from './energy-item-select.vue'
import EnergyMeterSelect from './energy-meter-select.vue'
import EnergyYesNo from './energy-yes-no.vue'
import EnergySignCheck from './energy-sign-check.vue'

import { numberOrUndefined } from '@/js/energy/energy-prices'
import { isInverted, SERVICE_ENGINE, setInvert, setSlotKey, slotFor, usedItems } from '@/js/energy/energy-setup'
import { batteryIssues, batteryStrategyOf, setBatteryStrategy } from '@/js/energy/energy-setup-plain'

export default {
  name: 'EnergySetupBattery',
  components: { EnergyItemSelect, EnergyMeterSelect, EnergySignCheck, EnergyYesNo },
  props: {
    draft: { type: Object, required: true },
    items: { type: Array, required: true },
    originals: { type: Object, required: true },
    services: { type: Object, default: () => ({}) },
    states: { type: Object, required: true }
  },
  data() {
    // the person said there is a battery but has not picked its Item yet
    return { pending: false, controlOn: null, no: false }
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
      if (this.controlOn !== null) return this.controlOn
      return !!this.config.control || this.config.min != null || this.config.max != null ? true : null
    },
    exclude() {
      return [...usedItems(this.draft)]
    },
    engine() {
      return this.services[SERVICE_ENGINE] ?? null
    },
    strategy() {
      return batteryStrategyOf(this.engine?.desired ?? {})
    },
    issues() {
      return batteryIssues(this.engine?.desired ?? {})
    },
    reserveDefault() {
      const parameter = this.engine?.parameters.find((p) => p.name === 'batteryReserveSoc')
      return parameter?.default != null ? String(parameter.default) : ''
    }
  },
  methods: {
    isInverted,
    setInvert,
    setSlotKey,
    hasEngineSetting(name) {
      return (this.engine?.parameters ?? []).some((p) => p.name === name)
    },
    issueText(key) {
      const issue = this.issues.find((i) => i.key === key)
      return issue ? this.$t('energy.setup.battery.issue.' + issue.key, issue.params) : ''
    },
    limitError(key) {
      const text = String(this.config[key] ?? '').trim()
      if (!this.config.control) return ''
      if (!text) return this.$t('energy.setup.battery.' + key + '.missing')
      return /^[-+]?\d+(?:[.,]\d+)?\s*(?:k?W|A)?$/.test(text) ? '' : this.$t('energy.setup.battery.limit.invalid', { value: text })
    },
    setEngineNumber(key, text) {
      const value = numberOrUndefined(text)
      if (value === undefined && String(text ?? '').trim() === '') delete this.engine.desired[key]
      else this.engine.desired[key] = value ?? String(text).trim()
    },
    setStrategy(value) {
      setBatteryStrategy(this.engine.desired, value, this.engine.original)
    },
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
