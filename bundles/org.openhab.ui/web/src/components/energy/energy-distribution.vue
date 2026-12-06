<template>
  <div class="energy-distribution">
    <energy-flow-diagram :flows="flows" :participants="participants" :splits="splits" unit="energy" />
    <ul v-if="details.length" class="energy-distribution-details">
      <li v-for="detail in details" :key="detail.id">
        <span class="energy-detail-dot" :style="{ background: detail.color }" />
        <span class="energy-detail-label">{{ detail.label }}</span>
        <span class="energy-detail-value">{{ detail.value }}</span>
      </li>
    </ul>
    <div v-if="live && liveItems.length" class="energy-distribution-live">
      <span class="energy-live-badge"><span class="energy-live-pulse" />{{ $t('energy.distribution.now') }}</span>
      <span v-for="item in liveItems" :key="item.id" class="energy-live-item"
        >{{ item.label }} <strong>{{ item.value }}</strong></span
      >
    </div>
  </div>
</template>

<style lang="stylus">
.energy-distribution
  .energy-distribution-details
    display grid
    grid-template-columns repeat(auto-fit, minmax(150px, 1fr))
    gap 4px 16px
    margin 8px 0 0
    padding 0
    list-style none
    font-size 13px
    li
      display flex
      align-items center
      gap 6px
      min-width 0
  .energy-detail-dot
    flex none
    width 8px
    height 8px
    border-radius 50%
  .energy-detail-label
    flex 1
    min-width 0
    overflow hidden
    text-overflow ellipsis
    white-space nowrap
    color var(--f7-list-item-footer-text-color)
  .energy-detail-value
    font-variant-numeric tabular-nums
    font-weight 500
  .energy-distribution-live
    display flex
    flex-wrap wrap
    align-items center
    gap 4px 14px
    margin-top 12px
    padding-top 10px
    border-top 1px solid var(--f7-list-item-border-color, var(--f7-list-border-color))
    font-size 13px
    strong
      font-variant-numeric tabular-nums
  .energy-live-badge
    display inline-flex
    align-items center
    gap 6px
    font-size 11px
    font-weight 600
    text-transform uppercase
    letter-spacing 0.05em
    color var(--f7-color-green)
  .energy-live-pulse
    width 8px
    height 8px
    border-radius 50%
    background var(--f7-color-green)
    animation energy-pulse 2s ease-in-out infinite
@keyframes energy-pulse
  50%
    opacity 0.3
@media (prefers-reduced-motion reduce)
  .energy-distribution .energy-live-pulse
    animation none
</style>

<script>
import EnergyFlowDiagram from '@/components/energy/energy-flow-diagram.vue'
import { ENERGY_COLORS } from '@/js/energy/dashboard-chart'
import { acquireLive, live, releaseLive } from '@/js/energy/dashboard-live'
import { formatPower, isNumber } from '@/js/energy/energy-format'
import { distributionFigures, formatKwh } from '@/js/energy/history-transform'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'

const WH = 1000
// the diagram folds what does not fit into its own bubble, so it gets every device
const ALL_DEVICES = 999

/** The energy of a period drawn with the flow diagram of the live view: kWh instead of watts. */
export default {
  components: { EnergyFlowDiagram },
  props: {
    history: { type: Object, required: true },
    locale: String,
    topDevices: { type: Number, default: 4 },
    /** Shows the live power under the diagram: the period is today. */
    live: { type: Boolean, default: false }
  },
  computed: {
    figures() {
      return distributionFigures(this.history, ALL_DEVICES)
    },
    participants() {
      const f = this.figures
      const list = []
      if (f.hasSolar)
        list.push({ id: 'pv', type: 'provider', role: 'pv', itemName: '', label: this.$t('energy.distribution.node.pv'), priority: 0 })
      if (f.hasGrid)
        list.push({
          id: 'grid',
          type: 'provider',
          role: 'grid',
          itemName: '',
          label: this.$t('energy.distribution.node.grid'),
          priority: 0
        })
      if (f.hasBattery)
        list.push({
          id: 'battery',
          type: 'provider',
          role: 'battery',
          itemName: '',
          label: this.$t('energy.distribution.node.battery'),
          priority: 0
        })
      for (const c of f.consumers) list.push({ id: c.id, type: 'consumer', itemName: '', label: c.label, priority: 0 })
      return list
    },
    flows() {
      const f = this.figures
      const wh = (kWh) => (isNumber(kWh) ? kWh * WH : null)
      const home = f.home ?? (f.hasGrid || f.hasSolar ? (f.solar ?? 0) - (f.grid ?? 0) - (f.battery ?? 0) : null)
      return {
        timestamp: '',
        pv: wh(f.solar),
        grid: wh(f.grid),
        battery: wh(f.battery),
        house: wh(home),
        participants: f.consumers.map((c) => ({ id: c.id, type: 'consumer', label: c.label, watts: c.kWh * WH, stale: false }))
      }
    },
    splits() {
      const t = this.history.totals
      const wh = (kWh) => (isNumber(kWh) ? kWh * WH : 0)
      return {
        grid: { in: wh(t.gridImport), out: wh(t.gridExport) },
        battery: { in: wh(t.batteryCharge), out: wh(t.batteryDischarge) }
      }
    },
    details() {
      const t = this.history.totals
      const kwh = (v) => formatKwh(v, this.locale)
      const rows = [
        ['gridImport', t.gridImport, ENERGY_COLORS.gridImport],
        ['gridExport', t.gridExport, ENERGY_COLORS.gridExport],
        ['batteryCharge', t.batteryCharge, ENERGY_COLORS.batteryCharge],
        ['batteryDischarge', t.batteryDischarge, ENERGY_COLORS.battery]
      ]
      return rows
        .filter(([, v]) => isNumber(v))
        .map(([id, v, color]) => ({ id, color, label: this.$t('energy.distribution.' + id), value: kwh(v) }))
    },
    liveItems() {
      const flows = live.flows
      if (!flows) return []
      const power = (w) => formatPower(w, useRuntimeStore().locale)
      const items = []
      if (isNumber(flows.pv)) items.push({ id: 'pv', label: this.$t('energy.flow.pv'), value: power(flows.pv) })
      if (isNumber(flows.house)) items.push({ id: 'house', label: this.$t('energy.flow.house'), value: power(flows.house) })
      if (isNumber(flows.grid)) {
        items.push({
          id: 'grid',
          label: this.$t(flows.grid < 0 ? 'energy.flow.import' : 'energy.flow.export'),
          value: power(Math.abs(flows.grid))
        })
      }
      if (isNumber(flows.battery))
        items.push({ id: 'battery', label: this.$t('energy.flow.battery'), value: power(Math.abs(flows.battery)) })
      return items
    }
  },
  watch: {
    live: {
      immediate: true,
      handler(value) {
        if (value && !this.acquired) {
          acquireLive()
          this.acquired = true
        } else if (!value && this.acquired) {
          releaseLive()
          this.acquired = false
        }
      }
    }
  },
  beforeUnmount() {
    if (this.acquired) releaseLive()
  }
}
</script>
