<template>
  <div class="energy-live">
    <f7-block v-if="!live.loaded" class="text-align-center">
      <f7-preloader />
    </f7-block>
    <div v-else-if="!live.available" class="energy-live-none">{{ $t('energy.live.unavailable') }}</div>
    <template v-else>
      <div v-if="showKpis" class="energy-kpis">
        <div v-for="kpi in kpis" :key="kpi.id" class="energy-kpi" :class="'kpi-' + kpi.tone">
          <div class="energy-kpi-caption">{{ kpi.caption }}</div>
          <div class="energy-kpi-value">{{ kpi.value }}</div>
          <div class="energy-kpi-sub">{{ kpi.sub }}</div>
        </div>
      </div>
      <energy-flow-diagram
        v-if="showFlow"
        :flows="live.flows"
        :participants="live.participants"
        :states="consumerStates"
        :selectable="selectable"
        @select="openConsumer" />
    </template>
  </div>
</template>

<style lang="stylus">
.energy-live
  .energy-live-none
    padding 16px 8px
    text-align center
    color var(--f7-list-item-footer-text-color)
  .energy-flow
    max-width 520px
  .energy-kpis
    display grid
    grid-template-columns repeat(2, minmax(0, 1fr))
    gap 8px
    margin 0 0 16px
    .energy-kpi:last-child:nth-child(odd)
      grid-column 1 / -1
  .energy-kpi
    --kpi-color var(--f7-color-gray)
    padding 10px 12px
    border-radius var(--f7-card-border-radius)
    background var(--f7-page-bg-color)
    min-width 0
    border-left 3px solid var(--kpi-color)
    &.kpi-pv
      --kpi-color var(--f7-color-yellow)
    &.kpi-import
      --kpi-color var(--f7-color-red)
    &.kpi-export
      --kpi-color var(--f7-color-green)
    &.kpi-battery
      --kpi-color var(--f7-color-teal)
    &.kpi-house
      --kpi-color var(--f7-color-blue)
    &.kpi-self
      --kpi-color var(--f7-color-green)
  .energy-kpi-caption
    font-size 12px
    text-transform uppercase
    letter-spacing 0.04em
    color var(--f7-list-item-footer-text-color)
  .energy-kpi-value
    font-size 20px
    line-height 1.2
    font-weight 600
    font-variant-numeric tabular-nums
    white-space nowrap
    overflow hidden
    text-overflow ellipsis
  .energy-kpi-sub
    min-height 1.3em
    font-size 13px
    font-weight 500
    color var(--f7-list-item-footer-text-color)
    &:empty:before
      content '\00a0'
@media (min-width 768px)
  .energy-live .energy-kpis
    grid-template-columns repeat(auto-fit, minmax(130px, 1fr))
    .energy-kpi:last-child:nth-child(odd)
      grid-column auto
</style>

<script>
import EnergyFlowDiagram from '@/components/energy/energy-flow-diagram.vue'
import { acquireLive, live, refreshFlows, releaseLive } from '@/js/energy/dashboard-live'
import { batterySoc, involvedItems } from '@/js/energy/energy-flow'
import { batteryDirection, formatPower, gridDirection, isNumber, selfSufficiency } from '@/js/energy/energy-format'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'
import { useUserStore } from '@/js/stores/useUserStore'

/** The live figures and the animated flow diagram of the site. */
export default {
  components: { EnergyFlowDiagram },
  props: {
    /** The tracked Item states, whose changes refresh the flows. */
    store: Object,
    showKpis: { type: Boolean, default: true },
    showFlow: { type: Boolean, default: true }
  },
  setup() {
    return { live }
  },
  computed: {
    selectable() {
      return useUserStore().isAdmin()
    },
    watchedItems() {
      return involvedItems(live.participants)
    },
    // changes whenever the state of an involved Item does
    stateSignature() {
      if (!this.store) return ''
      return this.watchedItems.map((name) => this.store[name]?.state).join('|')
    },
    // the raw state of each consumer's control Item, which the diagram turns into a chip
    consumerStates() {
      const states = {}
      if (!this.store) return states
      for (const p of live.participants) {
        if (p.type === 'consumer') states[p.id] = this.store[p.controlItemName || p.itemName]?.state
      }
      return states
    },
    kpis() {
      const flows = live.flows
      if (!flows) return []
      const power = (watts) => formatPower(watts, useRuntimeStore().locale)
      const has = (role) => live.participants.some((p) => p.type === 'provider' && String(p.role).toLowerCase() === role)
      const list = []
      if (has('pv')) {
        list.push({
          id: 'pv',
          tone: 'pv',
          caption: this.$t('energy.kpi.solar'),
          value: power(Math.max(0, flows.pv)),
          sub: isNumber(flows.pv) && flows.pv >= 10 ? this.$t('energy.kpi.producing') : this.$t('energy.kpi.idle')
        })
      }
      list.push({
        id: 'house',
        tone: 'house',
        caption: this.$t('energy.kpi.home'),
        value: power(flows.house),
        sub: this.$t('energy.kpi.consuming')
      })
      if (has('grid')) {
        const direction = gridDirection(flows.grid)
        list.push({
          id: 'grid',
          tone: direction === 'idle' ? 'idle' : direction,
          caption: this.$t('energy.kpi.grid'),
          value: power(isNumber(flows.grid) ? Math.abs(flows.grid) : null),
          sub: direction === 'idle' ? this.$t('energy.kpi.idle') : this.$t(`energy.flow.${direction}`)
        })
      }
      if (has('battery')) {
        const soc = batterySoc(flows, live.participants)
        const direction = batteryDirection(flows.battery)
        list.push({
          id: 'battery',
          tone: 'battery',
          caption: this.$t('energy.kpi.battery'),
          value: soc === null ? power(flows.battery === null ? null : Math.abs(flows.battery)) : Math.round(soc) + ' %',
          sub: direction === 'idle' ? this.$t('energy.kpi.idle') : this.$t(`energy.flow.${direction}`)
        })
      }
      const self = selfSufficiency(flows.house, flows.grid)
      list.push({
        id: 'self',
        tone: 'self',
        caption: this.$t('energy.kpi.selfsufficiency'),
        value: self === null ? '–' : self + ' %',
        sub: this.$t('energy.kpi.selfsufficiencyNote')
      })
      return list
    }
  },
  watch: {
    stateSignature() {
      refreshFlows()
    }
  },
  mounted() {
    acquireLive()
  },
  beforeUnmount() {
    releaseLive()
  },
  methods: {
    openConsumer(node) {
      const name = node.controlItemName || node.itemName
      if (name) this.$f7router.navigate('/settings/items/' + encodeURIComponent(name))
    }
  }
}
</script>
