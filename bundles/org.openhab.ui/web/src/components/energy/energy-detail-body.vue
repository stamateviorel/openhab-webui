<template>
  <div class="energy-detail">
    <header class="energy-detail-head" :class="'detail-' + target.kind">
      <div class="energy-detail-icon"><f7-icon :f7="icon" size="26" /></div>
      <div class="energy-detail-headtext">
        <h2 class="energy-detail-name">{{ name }}</h2>
        <div class="energy-detail-now">
          <span class="energy-detail-power">{{ nowText }}</span>
          <f7-chip v-if="chip" outline :text="chip" />
        </div>
      </div>
    </header>
    <p class="energy-detail-manager">
      <f7-icon :f7="managerIcon" size="16" />
      <span>{{ managerText }}</span>
    </p>
    <ul v-if="decisionLines.length" class="energy-detail-decisions">
      <li v-for="line in decisionLines" :key="line.key">
        <f7-icon :f7="line.icon" size="16" />
        <span class="energy-detail-decision-text">{{ line.text }}</span>
        <span class="energy-detail-decision-ago">{{ line.ago }}</span>
      </li>
    </ul>
    <p v-else-if="target.kind === 'device'" class="energy-detail-quiet">{{ $t('energy.detail.decisions.none') }}</p>

    <div class="energy-detail-period">
      <f7-segmented strong tag="div" class="energy-detail-kinds" role="tablist">
        <f7-button
          v-for="option in kinds"
          :key="option"
          role="tab"
          :active="kind === option"
          :aria-selected="kind === option"
          @click="setKind(option)">
          {{ $t('energy.period.' + option) }}
        </f7-button>
      </f7-segmented>
      <div class="energy-detail-nav">
        <f7-button small round icon-f7="chevron_left" :aria-label="$t('energy.period.previous')" @click="shift(-1)" />
        <div class="energy-detail-label" aria-live="polite">{{ label }}</div>
        <f7-button
          small
          round
          icon-f7="chevron_right"
          :aria-label="$t('energy.period.next')"
          :disabled="current || future"
          @click="shift(1)" />
        <f7-button small round outline class="energy-detail-today" :disabled="current" @click="today">
          {{ $t('energy.period.today') }}
        </f7-button>
      </div>
    </div>

    <energy-history-state :loading="loading" :problem="problem" :warnings="history?.warnings">
      <template v-if="history">
        <energy-participant-chart v-if="chart.any" :chart="chart" :kind="kind" :locale="locale" />
        <div v-else class="energy-detail-none">{{ $t('energy.detail.none') }}</div>
        <div v-if="summary.any" class="energy-detail-stats">
          <div v-for="stat in stats" :key="stat.id" class="energy-detail-stat" :class="'stat-' + stat.id">
            <div class="energy-detail-stat-caption">{{ $t('energy.detail.stat.' + stat.id) }}</div>
            <div class="energy-detail-stat-value">{{ stat.value }}</div>
            <div class="energy-detail-stat-sub">{{ stat.sub }}</div>
          </div>
        </div>
      </template>
    </energy-history-state>

    <div v-if="itemName" class="energy-detail-open">
      <f7-link :href="'/settings/items/' + encodeURIComponent(itemName)" popup-close>
        <f7-icon f7="arrow_up_right_square" size="16" />
        {{ $t('energy.detail.openItem') }}
      </f7-link>
    </div>
  </div>
</template>

<style lang="stylus">
.energy-detail
  padding 8px 16px calc(16px + var(--f7-safe-area-bottom, 0px))
  max-width 720px
  margin 0 auto
  .energy-detail-head
    --detail-color var(--f7-color-gray)
    display flex
    align-items center
    gap 12px
    &.detail-solar
      --detail-color var(--f7-color-yellow)
    &.detail-grid
      --detail-color var(--f7-color-red)
    &.detail-battery
      --detail-color var(--f7-color-teal)
    &.detail-home
      --detail-color var(--f7-color-blue)
    &.detail-device
      --detail-color var(--f7-color-purple)
  .energy-detail-icon
    flex none
    display flex
    align-items center
    justify-content center
    width 48px
    height 48px
    border-radius 50%
    border 2.5px solid var(--detail-color)
    color var(--detail-color)
  .energy-detail-headtext
    min-width 0
    flex 1
  .energy-detail-name
    margin 0
    font-size 20px
    line-height 1.2
    font-weight 600
    overflow-wrap anywhere
  .energy-detail-now
    display flex
    flex-wrap wrap
    align-items center
    gap 4px 8px
    min-height 24px
  .energy-detail-power
    font-size 18px
    font-weight 600
    font-variant-numeric tabular-nums
  .energy-detail-now .chip
    --f7-chip-height 22px
    font-size 12px
  .energy-detail-manager
    display flex
    align-items flex-start
    gap 8px
    margin 12px 0 4px
    font-size 14px
    color var(--f7-list-item-footer-text-color)
    .icon
      flex none
      margin-top 2px
  .energy-detail-decisions
    list-style none
    margin 4px 0 0
    padding 0
    font-size 14px
    li
      display flex
      align-items flex-start
      gap 8px
      padding 5px 0
      & + li
        border-top 1px solid var(--f7-list-item-border-color, var(--f7-list-border-color))
      .icon
        flex none
        margin-top 2px
        color var(--f7-color-blue)
    .energy-detail-decision-text
      flex 1
      min-width 0
    .energy-detail-decision-ago
      flex none
      font-size 12px
      color var(--f7-list-item-footer-text-color)
      white-space nowrap
  .energy-detail-quiet, .energy-detail-none
    margin 4px 0 0
    font-size 14px
    color var(--f7-list-item-footer-text-color)
  .energy-detail-none
    padding 28px 8px
    text-align center
  .energy-detail-period
    display grid
    gap 8px
    margin 16px 0 8px
    .energy-detail-kinds .button
      font-size 13px
  .energy-detail-nav
    display flex
    align-items center
    gap 4px
  .energy-detail-label
    flex 1
    min-width 0
    text-align center
    font-size 14px
    line-height 1.25
    font-weight 600
  .energy-detail-today
    margin-left 4px
    min-width 4.5em
  .energy-detail-stats
    display grid
    grid-template-columns repeat(2, minmax(0, 1fr))
    gap 8px
    margin-top 12px
  .energy-detail-stat
    --stat-color var(--f7-color-gray)
    padding 8px 10px
    border-radius var(--f7-card-border-radius)
    background var(--f7-page-bg-color)
    border-left 4px solid var(--stat-color)
    min-width 0
    &.stat-produced, &.stat-fromSolar
      --stat-color var(--f7-color-yellow)
    &.stat-bought, &.stat-fromGrid, &.stat-cost
      --stat-color var(--f7-color-red)
    &.stat-sold, &.stat-earned
      --stat-color var(--f7-color-green)
    &.stat-charged, &.stat-discharged, &.stat-fromBattery
      --stat-color var(--f7-color-teal)
    &.stat-used, &.stat-share
      --stat-color var(--f7-color-blue)
  .energy-detail-stat-caption
    font-size 13px
    color var(--f7-list-item-footer-text-color)
  .energy-detail-stat-value
    font-size 20px
    line-height 1.2
    font-weight 600
    white-space nowrap
    font-variant-numeric tabular-nums
  .energy-detail-stat-sub
    min-height 1.3em
    font-size 12px
    color var(--f7-list-item-footer-text-color)
  .energy-detail-open
    margin-top 16px
    text-align center
    font-size 14px
    .link
      gap 6px
@media (min-width 520px)
  .energy-detail .energy-detail-stats
    grid-template-columns repeat(auto-fit, minmax(150px, 1fr))
</style>

<script>
import { computed, ref } from 'vue'

import EnergyHistoryState from '@/components/energy/energy-history-state.vue'
import EnergyParticipantChart from '@/components/energy/energy-participant-chart.vue'
import { participantOf } from '@/js/energy/dashboard-detail'
import { sharedAnchor, sharedPeriod } from '@/js/energy/dashboard-period'
import { live, sortedDecisions } from '@/js/energy/dashboard-live'
import { getItemUnits } from '@/js/energy/energy-api'
import { batteryDirection, formatPower, gridDirection, isNumber, relativeTime, roleIcon } from '@/js/energy/energy-format'
import { consumerChip } from '@/js/energy/energy-flow'
import { engineState } from '@/js/energy/energy-live'
import { timelineEntries, timelineSentence } from '@/js/energy/energy-plain'
import { reasonFormat } from '@/js/energy/dashboard-format'
import { useHistoryData } from '@/js/energy/history-data'
import { participantChart, participantSummary } from '@/js/energy/history-participant'
import { PERIOD_KINDS, containsNow, firstDayOfWeek, isFuture, periodLabel, periodRange, shiftAnchor } from '@/js/energy/history-period'
import { formatKwh, formatMoney, formatPercent } from '@/js/energy/history-transform'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'
import { useUserStore } from '@/js/stores/useUserStore'

const SOURCE_ICONS = { solar: 'sun_max_fill', grid: 'bolt_fill', battery: 'battery_100', home: 'house_fill' }
const SOURCE_NAMES = { solar: 'energy.flow.pv', grid: 'energy.flow.grid', battery: 'energy.flow.battery', home: 'energy.flow.house' }

/**
 * What one source, the home or one device did over a period, with its live state and what the energy manager does with it.
 * The period starts as the one the page shows; the sheet moves it on its own.
 */
export default {
  components: { EnergyHistoryState, EnergyParticipantChart },
  props: {
    /** What to show, see `DetailTarget`. */
    target: { type: Object, required: true },
    /** The tracked Item states, for the state of a device. */
    store: Object
  },
  setup() {
    const locale = computed(() => useRuntimeStore().locale)
    const kind = ref(sharedPeriod.kind)
    const anchor = ref(sharedAnchor())
    const range = computed(() => periodRange(kind.value, new Date(anchor.value), firstDayOfWeek(locale.value)))
    const { history, loading, problem } = useHistoryData(range, () => undefined)
    return { live, locale, kind, anchor, range, history, loading, problem, kinds: PERIOD_KINDS }
  },
  data() {
    return { now: Date.now(), timer: null, units: {} }
  },
  computed: {
    participant() {
      return participantOf(this.target, live.participants)
    },
    name() {
      if (this.target.kind === 'device') return this.participant?.label || this.target.label || this.target.id
      return this.$t(SOURCE_NAMES[this.target.kind])
    },
    icon() {
      if (this.target.kind === 'device') return roleIcon(this.participant ?? { type: 'consumer' })
      return SOURCE_ICONS[this.target.kind]
    },
    itemName() {
      if (this.target.kind !== 'device' || !useUserStore().isAdmin()) return ''
      const p = this.participant
      return p?.controlItemName || p?.itemName || this.target.controlItemName || this.target.itemName || ''
    },
    watts() {
      const flows = live.flows
      if (!flows) return null
      const pick = (v) => (isNumber(v) ? v : null)
      switch (this.target.kind) {
        case 'solar':
          return pick(flows.pv) === null ? null : Math.max(0, flows.pv)
        case 'grid':
          return pick(flows.grid) === null ? null : Math.abs(flows.grid)
        case 'battery':
          return pick(flows.battery) === null ? null : Math.abs(flows.battery)
        case 'home':
          return pick(flows.house)
        default: {
          const flow = flows.participants?.find((p) => p.id === this.target.id)
          return flow && !(flow.stale && flow.watts == null) ? pick(flow.watts) : null
        }
      }
    },
    nowText() {
      return this.watts === null ? '–' : formatPower(this.watts, this.locale)
    },
    chip() {
      const flows = live.flows
      switch (this.target.kind) {
        case 'solar':
          return isNumber(this.watts) && this.watts >= 10 ? this.$t('energy.kpi.producing') : this.$t('energy.kpi.idle')
        case 'grid': {
          const direction = gridDirection(flows?.grid)
          return direction === 'idle' ? this.$t('energy.kpi.idle') : this.$t(`energy.flow.${direction}`)
        }
        case 'battery': {
          const parts = []
          const soc = flows?.participants?.find((p) => p.role && String(p.role).toLowerCase() === 'battery')?.soc
          if (isNumber(soc)) parts.push(Math.round(soc) + ' %')
          const direction = batteryDirection(flows?.battery)
          parts.push(direction === 'idle' ? this.$t('energy.kpi.idle') : this.$t(`energy.flow.${direction}`))
          return parts.join(' · ')
        }
        case 'device': {
          const p = this.participant
          const item = p?.controlItemName || p?.itemName
          const state = item ? this.store?.[item]?.state : null
          return consumerChip(state, p?.profileType)
        }
        default:
          return ''
      }
    },
    // what the energy manager does with it, in a sentence
    managerKey() {
      if (this.target.kind !== 'device') return this.target.kind === 'home' ? 'home' : 'reads'
      const p = this.participant
      if (!p) return 'reads'
      if (p.handsOff) return 'handsOff'
      const state = live.status ? engineState(live.status) : 'live'
      if (state === 'stopped') return 'stopped'
      if (state === 'shadow') return 'watching'
      if (state === 'idle') return 'notConnected'
      const profile = ['controllable', 'mode'].includes(p.profileType) ? p.profileType : 'simple'
      return 'automatic.' + profile
    },
    managerText() {
      return this.$t('energy.detail.manager.' + this.managerKey)
    },
    managerIcon() {
      const key = this.managerKey
      if (key === 'watching' || key === 'reads' || key === 'home') return 'eye_fill'
      if (key === 'handsOff' || key === 'stopped') return 'hand_raised_fill'
      if (key === 'notConnected') return 'exclamationmark_triangle_fill'
      return 'checkmark_seal_fill'
    },
    decisionLines() {
      if (this.target.kind !== 'device') return []
      const mine = sortedDecisions().filter((d) => d.participantId === this.target.id)
      const names = { [this.target.id]: this.name }
      const t = (key, params) => this.$t(key, params)
      const format = reasonFormat(this.locale, this.history?.totals?.currency, t, this.now)
      return timelineEntries(mine, names, this.units, this.now, true)
        .slice(0, 3)
        .map((entry) => ({
          key: entry.key,
          icon: entry.icon,
          text: timelineSentence(entry, t, format),
          ago: relativeTime(entry.time, this.now, this.locale)
        }))
    },
    current() {
      return containsNow(this.range, new Date(this.now))
    },
    future() {
      return isFuture(this.range, new Date(this.now))
    },
    label() {
      return periodLabel(this.range, this.locale)
    },
    chart() {
      return participantChart(this.history, this.target, this.kind, this.locale)
    },
    summary() {
      return participantSummary(this.history, this.target)
    },
    stats() {
      const s = this.summary
      const kwh = (v) => formatKwh(v, this.locale)
      const money = (v) => formatMoney(v, s.currency, this.locale)
      const list = s.stats
        .filter((stat) => stat.kWh !== null)
        .map((stat) => ({
          id: stat.id,
          value: kwh(stat.kWh),
          sub:
            stat.money === null
              ? ''
              : stat.id === 'sold'
                ? this.$t('energy.detail.earned', { money: money(stat.money) })
                : this.$t(s.estimated ? 'energy.detail.estimate' : 'energy.detail.paid', { money: money(stat.money) })
        }))
      if (s.share !== null) {
        list.push({
          id: 'share',
          value: formatPercent(s.share, this.locale),
          sub: this.$t('energy.detail.share.' + this.target.kind)
        })
      }
      if (s.cost !== null && !s.estimated && this.target.kind === 'home') {
        list.push({ id: s.cost < 0 ? 'earned' : 'cost', value: money(Math.abs(s.cost)), sub: this.$t('energy.detail.net') })
      }
      return list
    }
  },
  watch: {
    // another device: its Item may have a unit that tells a stop from a pause
    'target.id': {
      immediate: true,
      async handler() {
        const item = this.participant?.controlItemName
        this.units = item && this.target.id ? await this.unitsOf(item) : {}
      }
    }
  },
  mounted() {
    this.timer = setInterval(() => (this.now = Date.now()), 15000)
  },
  beforeUnmount() {
    clearInterval(this.timer)
  },
  methods: {
    async unitsOf(item) {
      const units = await getItemUnits([item])
      return units[item] ? { [this.target.id]: units[item] } : {}
    },
    setKind(kind) {
      this.kind = kind
    },
    shift(steps) {
      this.anchor = shiftAnchor(this.kind, new Date(this.anchor), steps).getTime()
    },
    today() {
      this.anchor = Date.now()
    }
  }
}
</script>
