<template>
  <f7-block class="block-narrow energy-setup-step">
    <f7-col>
      <f7-block-title>{{ $t('energy.setup.solar.title') }}</f7-block-title>
      <energy-yes-no :model-value="answer" @update:model-value="answerSolar" />
      <template v-if="answer">
        <f7-block-footer class="padding-horizontal">{{ $t('energy.setup.solar.intro') }}</f7-block-footer>

        <f7-card v-for="(slot, index) in draft.pv" :key="slot.item" class="no-margin-horizontal">
          <f7-card-header>
            <span>{{ title(slot.item) }}</span>
            <f7-link :text="$t('energy.setup.solar.remove')" color="red" @click="remove(index)" />
          </f7-card-header>
          <f7-card-content class="no-padding">
            <energy-sign-check
              role="pv"
              :watts="states[slot.item] ?? null"
              :invert="isInverted(slot)"
              @update:invert="(value) => setInvert(slot, value)" />
            <energy-meter-select
              :model-value="slot.decl.config.meter"
              :items="items"
              :exclude="exclude"
              :label="$t('energy.setup.meter.pv')"
              @update:model-value="(value) => setSlotKey(slot, 'meter', value)" />
          </f7-card-content>
        </f7-card>

        <energy-item-select
          :key="draft.pv.length"
          :model-value="null"
          :items="items"
          role="pv"
          :exclude="exclude"
          :label="draft.pv.length ? $t('energy.setup.solar.add') : $t('energy.setup.solar.item')"
          @update:model-value="add" />

        <f7-list v-if="forecast" accordion-list class="energy-setup-more">
          <f7-list-item accordion-item :title="$t('energy.setup.solar.forecast.title')">
            <f7-accordion-content>
              <f7-block-footer class="padding-horizontal margin-top">{{ $t('energy.setup.solar.forecast.hint') }}</f7-block-footer>
              <f7-list strong-ios dividers-ios class="no-margin-top">
                <f7-list-input
                  type="text"
                  :label="$t('energy.setup.solar.forecast.source')"
                  :info="$t('energy.setup.solar.forecast.sourceHint')"
                  :value="forecastSource"
                  clear-button
                  @input="onSource($event.target.value)" />
              </f7-list>
              <energy-config-fields :parameters="forecastParameters" :configuration="forecast.desired" :f7router="f7router" />
            </f7-accordion-content>
          </f7-list-item>
        </f7-list>
      </template>
    </f7-col>
  </f7-block>
</template>

<script>
import EnergyConfigFields from './energy-config-fields.vue'
import EnergyItemSelect from './energy-item-select.vue'
import EnergyMeterSelect from './energy-meter-select.vue'
import EnergyYesNo from './energy-yes-no.vue'
import EnergySignCheck from './energy-sign-check.vue'

import {
  isInverted,
  SERVICE_FORECAST,
  setInvert,
  setSlotKey,
  slotFor,
  solarForecastSource,
  usedItems,
  withSolarForecastSource
} from '@/js/energy/energy-setup'

export default {
  name: 'EnergySetupSolar',
  components: { EnergyConfigFields, EnergyItemSelect, EnergyMeterSelect, EnergySignCheck, EnergyYesNo },
  props: {
    draft: { type: Object, required: true },
    items: { type: Array, required: true },
    originals: { type: Object, required: true },
    services: { type: Object, required: true },
    states: { type: Object, required: true },
    f7router: Object
  },
  data() {
    return { answer: this.draft.pv.length ? true : null }
  },
  computed: {
    forecast() {
      return this.services[SERVICE_FORECAST] || null
    },
    forecastParameters() {
      return (this.forecast?.parameters ?? []).filter((p) => p.name === 'staleAfter')
    },
    forecastSource() {
      return solarForecastSource(this.forecast?.desired.sources)
    },
    exclude() {
      return [...usedItems(this.draft)]
    }
  },
  methods: {
    isInverted,
    setInvert,
    setSlotKey,
    title(name) {
      return this.items.find((i) => i.name === name)?.label || name
    },
    answerSolar(value) {
      this.answer = value
      if (!value) this.draft.pv.splice(0)
    },
    add(name) {
      if (name) this.draft.pv.push(slotFor(name, this.originals, 'provider', 'pv'))
    },
    remove(index) {
      this.draft.pv.splice(index, 1)
    },
    onSource(value) {
      const sources = withSolarForecastSource(this.forecast.desired.sources, value)
      if (sources.length) this.forecast.desired.sources = sources
      else delete this.forecast.desired.sources
    }
  }
}
</script>
