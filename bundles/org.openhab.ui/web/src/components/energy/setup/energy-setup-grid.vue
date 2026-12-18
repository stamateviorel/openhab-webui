<template>
  <f7-block class="block-narrow energy-setup-step">
    <f7-col>
      <f7-block-title>{{ $t('energy.setup.grid.title') }}</f7-block-title>
      <f7-block-footer class="padding-horizontal">{{ $t('energy.setup.grid.intro') }}</f7-block-footer>
      <energy-item-select
        :model-value="draft.grid?.item"
        :items="items"
        role="grid"
        :exclude="exclude"
        :label="$t('energy.setup.grid.item')"
        @update:model-value="selectGrid" />

      <f7-card v-if="draft.grid" class="no-margin-horizontal">
        <f7-card-content class="no-padding">
          <energy-sign-check
            role="grid"
            :watts="watts(draft.grid.item)"
            :invert="isInverted(draft.grid)"
            @update:invert="(value) => setInvert(draft.grid, value)" />
        </f7-card-content>
      </f7-card>

      <f7-list accordion-list class="energy-setup-more">
        <f7-list-item accordion-item :title="$t(showPrices ? 'energy.setup.grid.more' : 'energy.setup.grid.more.noprices')">
          <f7-accordion-content>
            <template v-if="draft.grid">
              <f7-block-title>{{ $t('energy.setup.meter.title') }}</f7-block-title>
              <energy-meter-select
                :model-value="draft.grid.decl.config.meter"
                :items="items"
                :exclude="exclude"
                :hint="false"
                :label="$t('energy.setup.meter.grid.import')"
                @update:model-value="(value) => setSlotKey(draft.grid, 'meter', value)" />
              <energy-meter-select
                :model-value="draft.grid.decl.config.returnMeter"
                :items="items"
                :exclude="exclude"
                :label="$t('energy.setup.meter.grid.export')"
                @update:model-value="(value) => setSlotKey(draft.grid, 'returnMeter', value)" />
              <f7-list accordion-list class="energy-setup-more">
                <f7-list-item accordion-item :title="$t('energy.setup.grid.phases.title')">
                  <f7-accordion-content>
                    <f7-block-footer class="padding-horizontal margin-top">{{ $t('energy.setup.grid.phases.hint') }}</f7-block-footer>
                    <energy-item-select
                      v-for="n in 3"
                      :key="n"
                      :model-value="draft.grid.decl.config['phase' + n]"
                      :items="items"
                      role="grid"
                      :exclude="exclude"
                      :label="$t('energy.setup.grid.phase', { n })"
                      @update:model-value="(value) => setSlotKey(draft.grid, 'phase' + n, value)" />
                  </f7-accordion-content>
                </f7-list-item>
              </f7-list>
            </template>

            <energy-setup-prices v-if="showPrices" :items="items" :services="services" />
          </f7-accordion-content>
        </f7-list-item>
      </f7-list>
    </f7-col>
  </f7-block>
</template>

<style lang="stylus">
.energy-setup-step
  .energy-setup-more
    margin-top 8px
</style>

<script>
import EnergyItemSelect from './energy-item-select.vue'
import EnergyMeterSelect from './energy-meter-select.vue'
import EnergySetupPrices from './energy-setup-prices.vue'
import EnergySignCheck from './energy-sign-check.vue'

import { isInverted, setInvert, setSlotKey, slotFor, usedItems } from '@/js/energy/energy-setup'

export default {
  name: 'EnergySetupGrid',
  components: { EnergyItemSelect, EnergyMeterSelect, EnergySetupPrices, EnergySignCheck },
  props: {
    draft: { type: Object, required: true },
    items: { type: Array, required: true },
    originals: { type: Object, required: true },
    services: { type: Object, required: true },
    states: { type: Object, required: true },
    /** Whether the prices are asked here; the wizard asks them in a step of their own when the goal is to save. */
    showPrices: { type: Boolean, default: true },
    f7router: Object
  },
  computed: {
    exclude() {
      return [...usedItems(this.draft)]
    }
  },
  methods: {
    isInverted,
    setInvert,
    setSlotKey,
    watts(name) {
      return this.states[name] ?? null
    },
    selectGrid(name) {
      this.draft.grid = name ? slotFor(name, this.originals, 'provider', 'grid') : null
    }
  }
}
</script>
