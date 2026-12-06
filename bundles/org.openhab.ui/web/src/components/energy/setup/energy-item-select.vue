<template>
  <div class="energy-item-select">
    <f7-list strong-ios dividers-ios class="no-margin-vertical">
      <f7-list-item
        link
        :title="label"
        :after="display"
        :footer="live"
        :disabled="disabled ? true : null"
        :class="{ 'energy-item-select-empty': !modelValue }"
        @click="open" />
    </f7-list>

    <f7-popup v-model:opened="opened" class="energy-item-select-popup">
      <f7-page>
        <f7-navbar :title="label">
          <f7-nav-right>
            <f7-link @click="opened = false">{{ $t('dialogs.close') }}</f7-link>
          </f7-nav-right>
        </f7-navbar>
        <f7-searchbar custom-search :placeholder="$t('dialogs.search.items')" @searchbar:search="onSearch" @searchbar:clear="query = ''" />
        <f7-block class="no-margin-bottom">
          <f7-chip
            :text="$t('energy.setup.pick.all')"
            :color="showAll ? 'theme-alt' : ''"
            class="not-selectable"
            @click="showAll = !showAll" />
        </f7-block>
        <f7-list media-list class="no-margin-top">
          <f7-list-item v-if="modelValue && nullable" :title="$t('energy.setup.pick.clear')" @click="select(null)">
            <template #media><f7-icon f7="xmark_circle" color="gray" /></template>
          </f7-list-item>
          <f7-list-item
            v-for="entry in shown"
            :key="entry.item.name"
            radio
            :checked="entry.item.name === modelValue ? true : null"
            :title="entry.item.label || entry.item.name"
            :subtitle="entry.item.name"
            :after="stateOf(entry.item.name) === '–' ? '–' : $t('energy.setup.now', { value: stateOf(entry.item.name) })"
            :footer="entry.reasons.length ? reasonsText(entry.reasons) : undefined"
            @click="select(entry.item.name)" />
          <f7-list-item v-if="!shown.length" :title="$t('energy.setup.pick.none')" class="text-color-gray" />
        </f7-list>
      </f7-page>
    </f7-popup>
  </div>
</template>

<style lang="stylus">
.energy-item-select + .energy-item-select
  margin-top 8px
</style>

<script>
import { rankItemsForRole } from '@/js/energy/energy-candidates'
import { formatPower, parsePower } from '@/js/energy/energy-format'

const MAX_ROWS = 80
// the states are read for the rows in view, not for every Item of the site
const MAX_STATES = 30
const UNKNOWN = new Set(['NULL', 'UNDEF', ''])

export default {
  name: 'EnergyItemSelect',
  props: {
    modelValue: String,
    /** Every Item the setup can use. */
    items: { type: Array, default: () => [] },
    /** What the Item is for: grid, pv, battery, soc, setpoint, measure, price or any. */
    role: { type: String, default: 'any' },
    exclude: { type: Array, default: () => [] },
    label: String,
    nullable: { type: Boolean, default: true },
    disabled: Boolean
  },
  emits: ['update:modelValue'],
  data() {
    return { opened: false, query: '', showAll: false, states: {} }
  },
  computed: {
    display() {
      if (!this.modelValue) return this.$t('energy.setup.pick.choose')
      const item = this.items.find((i) => i.name === this.modelValue)
      return item?.label || this.modelValue
    },
    // what the chosen Item reads right now, so a person sees that the right one was picked
    live() {
      if (!this.modelValue) return undefined
      const text = this.stateOf(this.modelValue)
      return text === '–' ? undefined : this.$t('energy.setup.now', { value: text })
    },
    ranked() {
      return rankItemsForRole(this.items, this.showAll ? 'any' : this.role, this.exclude)
    },
    shown() {
      const query = this.query.trim().toLowerCase()
      const rows = query ? this.ranked.filter((r) => `${r.item.label ?? ''} ${r.item.name}`.toLowerCase().includes(query)) : this.ranked
      return rows.slice(0, MAX_ROWS)
    }
  },
  watch: {
    modelValue: {
      immediate: true,
      handler(name) {
        if (name && !(name in this.states)) this.loadStates([name])
      }
    },
    opened(value) {
      if (value) this.loadStates()
    },
    shown() {
      if (this.opened) this.loadStates()
    }
  },
  methods: {
    open() {
      if (this.disabled) return
      this.query = ''
      this.opened = true
    },
    stateOf(name) {
      const state = this.states[name]
      if (state === undefined || UNKNOWN.has(state)) return '–'
      const watts = parsePower(state)
      return watts === null || !/^\s*[-+]?[\d.]+\s*(k|M|G)?W\s*$/.test(state) ? state : formatPower(watts)
    },
    async loadStates(only) {
      const names = (only ?? this.shown.slice(0, MAX_STATES).map((r) => r.item.name)).filter((name) => !(name in this.states))
      // claim the names first, so a quick change of the list does not ask twice
      names.forEach((name) => (this.states[name] = ''))
      await Promise.all(
        names.map(async (name) => {
          try {
            this.states[name] = String(await this.$oh.api.getPlain(`/rest/items/${encodeURIComponent(name)}/state`)).trim()
          } catch {
            this.states[name] = ''
          }
        })
      )
    },
    onSearch(searchbar, query) {
      this.query = query || ''
    },
    reasonsText(reasons) {
      return reasons.map((reason) => this.$t('energy.reason.' + reason)).join(', ')
    },
    select(name) {
      this.opened = false
      this.$emit('update:modelValue', name)
    }
  }
}
</script>
