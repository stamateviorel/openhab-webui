<template>
  <div class="energy-sources">
    <table class="energy-sources-table">
      <thead>
        <tr>
          <th scope="col">{{ $t('energy.sources.source') }}</th>
          <th scope="col" class="numeric">{{ $t('energy.sources.energy') }}</th>
          <th v-if="withMoney" scope="col" class="numeric">{{ $t('energy.sources.money') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in rows"
          :key="row.id"
          :class="{ clickable: target(row.id) }"
          :tabindex="target(row.id) ? 0 : undefined"
          :role="target(row.id) ? 'button' : undefined"
          @click="open(row.id)"
          @keydown.enter.prevent="open(row.id)"
          @keydown.space.prevent="open(row.id)">
          <th scope="row">
            <span class="energy-source-dot" :style="{ background: colors[row.id] }" />
            {{ $t('energy.sources.' + row.id) }}
          </th>
          <td class="numeric">{{ kwh(row.kWh) }}</td>
          <td v-if="withMoney" class="numeric" :class="row.id === 'gridExport' ? 'money-in' : 'money-out'">
            {{ row.money === null ? '' : (row.id === 'gridExport' ? '+' : '') + money(row.money) }}
          </td>
        </tr>
      </tbody>
      <tfoot v-if="withMoney">
        <tr>
          <th scope="row">{{ $t('energy.sources.net') }}</th>
          <td />
          <td class="numeric">{{ money(net) }}</td>
        </tr>
      </tfoot>
    </table>
  </div>
</template>

<style lang="stylus">
.energy-sources-table
  width 100%
  border-collapse collapse
  font-variant-numeric tabular-nums
  th, td
    padding 8px 4px
    border-bottom 1px solid var(--f7-list-item-border-color, var(--f7-list-border-color))
    text-align left
    font-weight normal
  thead th
    font-size 12px
    text-transform uppercase
    letter-spacing 0.04em
    color var(--f7-list-item-footer-text-color)
  tbody th
    display flex
    align-items center
    gap 8px
  .numeric
    text-align right
    white-space nowrap
  tfoot th, tfoot td
    font-weight 600
    border-bottom none
  .energy-source-dot
    flex none
    width 10px
    height 10px
    border-radius 50%
  tr.clickable
    cursor pointer
    &:hover th, &:focus-visible th
      text-decoration underline
  .money-in
    color var(--f7-color-green)
</style>

<script>
import { INSPECT, targetOfSource } from '@/js/energy/dashboard-detail'
import { ENERGY_COLORS } from '@/js/energy/dashboard-chart'
import { formatKwh, formatMoney, netCost, sourceRows } from '@/js/energy/history-transform'

/** The energy of each source over the period, with what the grid cost and paid when prices are known. */
export default {
  props: {
    history: { type: Object, required: true },
    locale: String,
    showCost: { type: Boolean, default: true }
  },
  inject: { inspect: { from: INSPECT, default: null } },
  data() {
    return {
      colors: {
        solar: ENERGY_COLORS.solar,
        gridImport: ENERGY_COLORS.gridImport,
        gridExport: ENERGY_COLORS.gridExport,
        batteryDischarge: ENERGY_COLORS.battery,
        batteryCharge: ENERGY_COLORS.batteryCharge
      }
    }
  },
  computed: {
    rows() {
      return sourceRows(this.history.totals)
    },
    net() {
      return netCost(this.history.totals)
    },
    withMoney() {
      return this.showCost && this.net !== null
    }
  },
  methods: {
    target(id) {
      return this.inspect ? targetOfSource(id) : null
    },
    open(id) {
      const target = this.target(id)
      if (target) this.inspect(target)
    },
    kwh(value) {
      return formatKwh(value, this.locale)
    },
    money(value) {
      return formatMoney(value, this.history.totals.currency, this.locale)
    }
  }
}
</script>
