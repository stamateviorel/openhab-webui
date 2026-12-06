<template>
  <div class="energy-setup-prices">
    <template v-if="prices">
      <f7-block-title>{{ $t('energy.setup.price.title') }}</f7-block-title>
      <f7-block-footer class="padding-horizontal">{{ $t('energy.setup.price.intro') }}</f7-block-footer>

      <f7-block-title class="energy-price-question">{{ $t('energy.setup.price.import.question') }}</f7-block-title>
      <f7-list strong-ios dividers-ios class="no-margin-top energy-price-choice">
        <f7-list-item
          v-for="mode in IMPORT_MODES"
          :key="mode"
          radio
          name="energy-price-import"
          :title="$t('energy.setup.price.import.' + mode)"
          :checked="importChoice === mode ? true : null"
          @change="chooseImport(mode)" />
      </f7-list>
      <f7-list v-if="importChoice === 'fixed'" strong-ios dividers-ios class="no-margin-top">
        <f7-list-input
          type="number"
          min="0"
          step="any"
          inputmode="decimal"
          :label="$t('energy.setup.price.perkwh')"
          :value="source.fixedPrice ?? ''"
          clear-button
          @input="setNumber('fixedPrice', $event.target.value)" />
      </f7-list>
      <template v-else>
        <energy-item-select
          :model-value="source.item"
          :items="items"
          role="price"
          :label="$t('energy.setup.price.import.itemlabel')"
          @update:model-value="selectPriceItem" />
        <f7-list strong-ios dividers-ios class="no-margin-top">
          <f7-list-input
            type="select"
            :label="$t('energy.setup.price.role')"
            :value="source.role ?? 'consumption'"
            @change="setRole($event.target.value)">
            <option v-for="role in IMPORT_ROLES" :key="role" :value="role">{{ $t('energy.setup.price.role.' + role) }}</option>
          </f7-list-input>
          <f7-list-input
            type="text"
            :label="$t('energy.setup.price.zone')"
            placeholder="Europe/Brussels"
            :value="source.marketZone ?? ''"
            :info="$t('energy.setup.price.zone.hint')"
            clear-button
            @input="setText('marketZone', $event.target.value)" />
        </f7-list>
        <f7-list accordion-list class="energy-setup-more">
          <f7-list-item accordion-item :title="$t('energy.setup.price.adjust')">
            <f7-accordion-content>
              <f7-list strong-ios dividers-ios class="no-margin-top">
                <f7-list-input
                  type="number"
                  step="any"
                  :label="$t('energy.setup.price.vat')"
                  :value="source.vatPercent ?? ''"
                  clear-button
                  @input="setNumber('vatPercent', $event.target.value)" />
                <f7-list-input
                  type="number"
                  step="any"
                  :label="$t('energy.setup.price.fee')"
                  :value="source.fixedFee ?? ''"
                  clear-button
                  @input="setNumber('fixedFee', $event.target.value)" />
                <f7-list-input
                  type="number"
                  step="any"
                  :label="$t('energy.setup.price.scale')"
                  :value="source.scale ?? ''"
                  clear-button
                  @input="setNumber('scale', $event.target.value)" />
              </f7-list>
            </f7-accordion-content>
          </f7-list-item>
        </f7-list>
      </template>

      <f7-block-title class="energy-price-question">{{ $t('energy.setup.price.feedin.question') }}</f7-block-title>
      <f7-list strong-ios dividers-ios class="no-margin-top energy-price-choice">
        <f7-list-item
          v-for="mode in FEED_IN_MODES"
          :key="mode"
          radio
          name="energy-price-feedin"
          :title="$t('energy.setup.price.feedin.' + mode)"
          :checked="feedInChoice === mode ? true : null"
          @change="chooseFeedIn(mode)" />
      </f7-list>
      <f7-list v-if="feedInChoice === 'fixed'" strong-ios dividers-ios class="no-margin-top">
        <f7-list-input
          type="number"
          min="0"
          step="any"
          inputmode="decimal"
          :label="$t('energy.setup.price.perkwh')"
          :value="source.feedInFixedPrice ?? ''"
          clear-button
          @input="setNumber('feedInFixedPrice', $event.target.value)" />
      </f7-list>
      <template v-else-if="feedInChoice === 'item'">
        <energy-item-select
          :model-value="source.feedInItem"
          :items="items"
          role="price"
          :label="$t('energy.setup.price.feedin.itemlabel')"
          @update:model-value="(name) => setText('feedInItem', name)" />
        <f7-list accordion-list class="energy-setup-more">
          <f7-list-item accordion-item :title="$t('energy.setup.price.adjust')">
            <f7-accordion-content>
              <f7-list strong-ios dividers-ios class="no-margin-top">
                <f7-list-input
                  type="number"
                  step="any"
                  :label="$t('energy.setup.price.vat')"
                  :value="source.feedInVatPercent ?? ''"
                  clear-button
                  @input="setNumber('feedInVatPercent', $event.target.value)" />
                <f7-list-input
                  type="number"
                  step="any"
                  :label="$t('energy.setup.price.fee')"
                  :value="source.feedInFixedFee ?? ''"
                  clear-button
                  @input="setNumber('feedInFixedFee', $event.target.value)" />
                <f7-list-input
                  type="number"
                  step="any"
                  :label="$t('energy.setup.price.scale')"
                  :value="source.feedInScale ?? ''"
                  clear-button
                  @input="setNumber('feedInScale', $event.target.value)" />
              </f7-list>
            </f7-accordion-content>
          </f7-list-item>
        </f7-list>
      </template>

      <f7-list strong-ios dividers-ios class="energy-price-currency">
        <f7-list-input
          type="text"
          maxlength="3"
          :label="$t('energy.setup.price.currency')"
          placeholder="EUR"
          :value="source.currency ?? ''"
          :info="$t('energy.setup.price.currency.hint')"
          @input="setText('currency', $event.target.value.toUpperCase())" />
      </f7-list>
    </template>
  </div>
</template>

<style lang="stylus">
.energy-setup-prices
  .energy-price-question
    margin-top 24px
    white-space normal
    line-height 1.3
  .energy-setup-more
    margin-top 8px
</style>

<script>
import EnergyItemSelect from './energy-item-select.vue'

import {
  feedInMode,
  importMode,
  IMPORT_ROLES,
  numberOrUndefined,
  setFeedInMode,
  setImportMode,
  syncComponents
} from '@/js/energy/energy-prices'
import { SERVICE_PRICE } from '@/js/energy/energy-setup'

const IMPORT_MODES = ['fixed', 'item']
const FEED_IN_MODES = ['none', 'fixed', 'item']

export default {
  name: 'EnergySetupPrices',
  components: { EnergyItemSelect },
  props: {
    items: { type: Array, required: true },
    services: { type: Object, required: true }
  },
  data() {
    const prices = this.services[SERVICE_PRICE]?.desired ?? {}
    return { IMPORT_MODES, FEED_IN_MODES, IMPORT_ROLES, importChoice: importMode(prices), feedInChoice: feedInMode(prices) }
  },
  computed: {
    prices() {
      return this.services[SERVICE_PRICE] || null
    },
    source() {
      return this.prices?.desired ?? {}
    }
  },
  methods: {
    chooseImport(mode) {
      this.importChoice = mode
      setImportMode(this.source, this.services[SERVICE_PRICE]?.desired, mode)
    },
    chooseFeedIn(mode) {
      this.feedInChoice = mode
      setFeedInMode(this.source, mode)
    },
    setText(key, value) {
      if (value === undefined || value === null || String(value).trim() === '') delete this.source[key]
      else this.source[key] = String(value).trim()
    },
    setNumber(key, text) {
      const value = numberOrUndefined(text)
      if (value === undefined) delete this.source[key]
      else this.source[key] = value
    },
    selectPriceItem(name) {
      this.setText('item', name)
      syncComponents(this.source, this.services[SERVICE_PRICE]?.desired)
    },
    setRole(role) {
      this.source.role = role
      syncComponents(this.source, this.services[SERVICE_PRICE]?.desired)
    }
  }
}
</script>
