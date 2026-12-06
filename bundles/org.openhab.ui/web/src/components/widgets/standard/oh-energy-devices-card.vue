<template>
  <energy-card-shell :context="context" :title="config.title || $t('energy.card.devices')" :note="label">
    <energy-history-state :loading="loading" :problem="problem" :warnings="history?.warnings">
      <template v-if="rows.length">
        <energy-devices-chart :history="history" :kind="range.kind" :rows="rows" :colors="colors" :locale="locale" />
        <energy-device-ranking :rows="rows" :colors="colors" :currency="history.totals.currency" :locale="locale" />
      </template>
      <div v-else class="energy-devices-none">{{ $t('energy.devices.none') }}</div>
    </energy-history-state>
  </energy-card-shell>
</template>

<style lang="stylus">
.energy-devices-none
  padding 16px 8px
  text-align center
  font-size 14px
  color var(--f7-list-item-footer-text-color)
</style>

<script>
import { computed } from 'vue'

import EnergyCardShell from '@/components/energy/energy-card-shell.vue'
import EnergyDeviceRanking from '@/components/energy/energy-device-ranking.vue'
import EnergyDevicesChart from '@/components/energy/energy-devices-chart.vue'
import EnergyHistoryState from '@/components/energy/energy-history-state.vue'
import { OhEnergyDevicesCardDefinition } from '@/assets/definitions/widgets/standard/cards'
import { ENERGY_COLORS } from '@/js/energy/dashboard-chart'
import { count, flag, useEnergyCard } from '@/js/energy/dashboard-card'
import { rankDevices } from '@/js/energy/history-insight'

const DEVICE_COLORS = ['#3f6fd8', '#d9628f', '#8a5cc2', '#2fa8b8', '#d98a2b', '#6aa84f', '#a0522d', '#5f7d8c', '#c2a100']

export default {
  components: { EnergyCardShell, EnergyDeviceRanking, EnergyDevicesChart, EnergyHistoryState },
  props: {
    context: Object
  },
  widget: OhEnergyDevicesCardDefinition,
  setup(props) {
    const context = computed(() => props.context)
    return { ...useEnergyCard(context), count, flag }
  },
  computed: {
    rows() {
      if (!this.history) return []
      const labels = { untracked: this.$t('energy.devices.untracked'), others: this.$t('energy.devices.others') }
      const rows = rankDevices(this.history, labels, count(this.config.topDevices, 8, 1))
      return flag(this.config.showUntracked, true) ? rows : rows.filter((row) => !row.untracked)
    },
    colors() {
      return this.rows.map((row, i) => (row.untracked ? ENERGY_COLORS.untracked : DEVICE_COLORS[i % DEVICE_COLORS.length]))
    }
  }
}
</script>
