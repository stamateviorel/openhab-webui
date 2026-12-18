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
      <f7-block-footer class="padding-horizontal">{{ $t('energy.setup.price.import.' + importChoice + '.hint') }}</f7-block-footer>
      <f7-list v-if="importChoice === 'fixed'" strong-ios dividers-ios class="no-margin-top">
        <f7-list-input
          type="number"
          min="0"
          step="any"
          inputmode="decimal"
          :label="$t('energy.setup.price.perkwh', { unit })"
          :value="source.fixedPrice ?? ''"
          :error-message="priceError(source.fixedPrice)"
          :error-message-force="!!priceError(source.fixedPrice)"
          clear-button
          @input="setNumber('fixedPrice', $event.target.value)" />
      </f7-list>
      <template v-else-if="importChoice === 'daynight'">
        <f7-list strong-ios dividers-ios class="no-margin-top">
          <f7-list-input
            type="number"
            min="0"
            step="any"
            inputmode="decimal"
            :label="$t('energy.setup.price.day', { unit })"
            :value="dayNight.day ?? ''"
            :error-message="dayNightErrors.day"
            :error-message-force="!!dayNightErrors.day"
            clear-button
            @input="setDayNightPrice('day', $event.target.value)" />
          <f7-list-input
            type="number"
            min="0"
            step="any"
            inputmode="decimal"
            :label="$t('energy.setup.price.night', { unit })"
            :value="dayNight.night ?? ''"
            :error-message="dayNightErrors.night"
            :error-message-force="!!dayNightErrors.night"
            clear-button
            @input="setDayNightPrice('night', $event.target.value)" />
          <f7-list-input
            type="text"
            inputmode="numeric"
            placeholder="07:00"
            :label="$t('energy.setup.price.day.from')"
            :value="dayNight.from"
            :error-message="dayNightErrors.from"
            :error-message-force="!!dayNightErrors.from"
            @input="setDayNightTime('from', $event.target.value)" />
          <f7-list-input
            type="text"
            inputmode="numeric"
            placeholder="22:00"
            :label="$t('energy.setup.price.day.to')"
            :value="dayNight.to"
            :info="$t('energy.setup.price.day.hint')"
            :error-message="dayNightErrors.to"
            :error-message-force="!!dayNightErrors.to"
            @input="setDayNightTime('to', $event.target.value)" />
        </f7-list>
      </template>
      <template v-else>
        <energy-item-select
          :model-value="source.item"
          :items="items"
          role="price"
          :label="$t('energy.setup.price.import.itemlabel')"
          @update:model-value="selectPriceItem" />
        <f7-block-title class="energy-price-question">{{ $t('energy.setup.price.what.question') }}</f7-block-title>
        <f7-list strong-ios dividers-ios class="no-margin-top energy-price-choice">
          <f7-list-item
            v-for="what in ['consumption', 'spot']"
            :key="what"
            radio
            radio-icon="start"
            name="energy-price-what"
            :title="$t('energy.setup.price.what.' + what)"
            :footer="$t('energy.setup.price.what.' + what + '.hint')"
            :checked="role === what ? true : null"
            @change="setRole(what)" />
        </f7-list>
        <f7-list strong-ios dividers-ios>
          <f7-list-input
            type="text"
            :label="$t('energy.setup.price.zone')"
            placeholder="Europe/Brussels"
            :value="source.marketZone ?? ''"
            :info="$t('energy.setup.price.zone.hint')"
            :error-message="$t('energy.setup.price.zone.missing')"
            :error-message-force="!!source.item && !source.marketZone"
            clear-button
            @input="setText('marketZone', $event.target.value)" />
        </f7-list>
        <f7-list accordion-list class="energy-setup-more">
          <f7-list-item accordion-item :title="$t('energy.setup.price.adjust')" :opened="role === 'spot'">
            <f7-accordion-content>
              <f7-block-footer class="padding-horizontal margin-top">{{ $t('energy.setup.price.adjust.hint') }}</f7-block-footer>
              <f7-list strong-ios dividers-ios class="no-margin-top">
                <f7-list-input
                  type="number"
                  step="any"
                  :label="$t('energy.setup.price.vat')"
                  :value="source.vatPercent ?? ''"
                  :error-message="numberError(source.vatPercent)"
                  :error-message-force="!!numberError(source.vatPercent)"
                  clear-button
                  @input="setNumber('vatPercent', $event.target.value)" />
                <f7-list-input
                  type="number"
                  step="any"
                  :label="$t('energy.setup.price.fee', { unit })"
                  :value="source.fixedFee ?? ''"
                  :error-message="numberError(source.fixedFee)"
                  :error-message-force="!!numberError(source.fixedFee)"
                  clear-button
                  @input="setNumber('fixedFee', $event.target.value)" />
                <f7-list-input
                  type="number"
                  step="any"
                  :label="$t('energy.setup.price.scale')"
                  :info="$t('energy.setup.price.scale.hint')"
                  :value="source.scale ?? ''"
                  clear-button
                  @input="setNumber('scale', $event.target.value)" />
                <f7-list-input
                  type="select"
                  :label="$t('energy.setup.price.role')"
                  :info="$t('energy.setup.price.role.hint')"
                  :value="role"
                  @change="setRole($event.target.value)">
                  <option v-for="r in IMPORT_ROLES" :key="r" :value="r">{{ $t('energy.setup.price.role.' + r) }}</option>
                </f7-list-input>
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
          :label="$t('energy.setup.price.perkwh', { unit })"
          :value="source.feedInFixedPrice ?? ''"
          :error-message="priceError(source.feedInFixedPrice)"
          :error-message-force="!!priceError(source.feedInFixedPrice)"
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
                  :label="$t('energy.setup.price.fee', { unit })"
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
          :placeholder="$t('energy.setup.price.currency.placeholder')"
          :value="source.currency ?? ''"
          :info="$t('energy.setup.price.currency.hint')"
          :error-message="$t('energy.setup.price.currency.invalid')"
          :error-message-force="!!source.currency && !/^[A-Za-z]{3}$/.test(String(source.currency))"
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
  dayNightOf,
  DEFAULT_DAY_FROM,
  DEFAULT_DAY_TO,
  feedInMode,
  importMode,
  IMPORT_ROLES,
  isTimeOfDay,
  numberOrUndefined,
  setDayNight,
  setFeedInMode,
  setImportMode,
  syncComponents
} from '@/js/energy/energy-prices'
import { SERVICE_PRICE } from '@/js/energy/energy-setup'

const IMPORT_MODES = ['fixed', 'daynight', 'item']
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
    const saved = dayNightOf(prices)
    return {
      IMPORT_MODES,
      FEED_IN_MODES,
      IMPORT_ROLES,
      importChoice: importMode(prices),
      feedInChoice: feedInMode(prices),
      // what the person typed, also while it is not complete enough to be written
      dayNight: {
        day: saved?.day !== undefined ? String(saved.day) : '',
        night: saved?.night !== undefined ? String(saved.night) : '',
        from: saved?.from ?? DEFAULT_DAY_FROM,
        to: saved?.to ?? DEFAULT_DAY_TO
      }
    }
  },
  computed: {
    prices() {
      return this.services[SERVICE_PRICE] || null
    },
    source() {
      return this.prices?.desired ?? {}
    },
    role() {
      return String(this.source.role ?? 'consumption')
    },
    unit() {
      const currency = String(this.source.currency ?? '').trim()
      return (currency || this.$t('energy.setup.price.currency.system')) + '/kWh'
    },
    dayNightErrors() {
      const d = this.dayNight
      return {
        day: d.day === '' ? this.$t('energy.setup.price.day.missing') : this.priceError(d.day),
        night: d.night === '' ? this.$t('energy.setup.price.night.missing') : this.priceError(d.night),
        from: isTimeOfDay(d.from) ? '' : this.$t('energy.setup.price.time.invalid'),
        to: isTimeOfDay(d.to) ? '' : this.$t('energy.setup.price.time.invalid')
      }
    }
  },
  methods: {
    chooseImport(mode) {
      this.importChoice = mode
      setImportMode(this.source, this.services[SERVICE_PRICE]?.desired, mode)
      if (mode === 'daynight') {
        if (this.dayNight.night === '' && this.source.fixedPrice !== undefined) this.dayNight.night = String(this.source.fixedPrice)
        this.writeDayNight()
      }
    },
    numberError(value) {
      if (value === undefined || value === null || String(value).trim() === '') return ''
      return numberOrUndefined(value) === undefined ? this.$t('energy.setup.price.number.invalid') : ''
    },
    priceError(value) {
      const invalid = this.numberError(value)
      if (invalid) return invalid
      const n = numberOrUndefined(value)
      if (n !== undefined && n < 0) return this.$t('energy.setup.price.negative')
      // a price typed in cents is a hundred times too high; only the currencies whose kWh price stays below one unit are checked
      const currency = String(this.source.currency ?? '').toUpperCase()
      if (n !== undefined && n > 5 && ['', 'EUR', 'USD', 'GBP', 'CHF'].includes(currency)) return this.$t('energy.setup.price.cents')
      return ''
    },
    setDayNightPrice(which, text) {
      this.dayNight[which] = String(text ?? '').trim()
      this.writeDayNight()
    },
    setDayNightTime(which, text) {
      this.dayNight[which] = String(text ?? '').trim()
      if (isTimeOfDay(this.dayNight[which])) this.writeDayNight()
    },
    writeDayNight() {
      const d = this.dayNight
      if (!isTimeOfDay(d.from) || !isTimeOfDay(d.to)) return
      setDayNight(this.source, { day: numberOrUndefined(d.day), night: numberOrUndefined(d.night), from: d.from, to: d.to })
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
