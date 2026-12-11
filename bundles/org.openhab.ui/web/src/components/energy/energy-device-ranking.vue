<template>
  <ul class="energy-ranking">
    <li
      v-for="(row, index) in rows"
      :key="row.id"
      :class="{ clickable: target(row) }"
      :role="target(row) ? 'button' : undefined"
      :tabindex="target(row) ? 0 : undefined"
      @click="open(row)"
      @keydown.enter.prevent="open(row)"
      @keydown.space.prevent="open(row)">
      <span class="energy-ranking-dot" :style="{ background: colors[index] }" />
      <span class="energy-ranking-name">{{ row.label }}</span>
      <span class="energy-ranking-share">{{ row.share === null ? '' : percent(row.share) }}</span>
      <span class="energy-ranking-kwh">{{ kwh(row.kWh) }}</span>
      <span v-if="priced" class="energy-ranking-cost">{{ row.cost === null ? '' : money(row.cost) }}</span>
    </li>
  </ul>
</template>

<style lang="stylus">
.energy-ranking
  list-style none
  margin 0
  padding 0
  li
    display flex
    align-items baseline
    gap 8px
    padding 7px 0
    font-size 15px
    &.clickable
      cursor pointer
      &:hover .energy-ranking-name, &:focus-visible .energy-ranking-name
        text-decoration underline
    & + li
      border-top 1px solid var(--f7-list-item-border-color, var(--f7-list-border-color))
  .energy-ranking-dot
    flex none
    width 10px
    height 10px
    border-radius 50%
    align-self center
  .energy-ranking-name
    flex 1
    min-width 0
    overflow hidden
    text-overflow ellipsis
    white-space nowrap
  .energy-ranking-share, .energy-ranking-kwh, .energy-ranking-cost
    flex none
    text-align right
    font-variant-numeric tabular-nums
  .energy-ranking-share
    min-width 3em
    font-weight 600
  .energy-ranking-kwh
    min-width 4.5em
    color var(--f7-list-item-footer-text-color)
  .energy-ranking-cost
    min-width 3.5em
    color var(--f7-list-item-footer-text-color)
@media (max-width 420px)
  .energy-ranking
    li
      gap 6px
      font-size 14px
    .energy-ranking-share
      min-width 2.6em
    .energy-ranking-kwh
      min-width 4.2em
    .energy-ranking-cost
      min-width 3.2em
</style>

<script>
import { INSPECT, targetOfDevice } from '@/js/energy/dashboard-detail'
import { formatKwh, formatMoney, formatPercent } from '@/js/energy/history-transform'

/** The devices of a period, biggest first: "Heat pump 38 % · 120 kWh · €36". */
export default {
  props: {
    rows: { type: Array, required: true },
    colors: { type: Array, required: true },
    currency: String,
    locale: String
  },
  inject: { inspect: { from: INSPECT, default: null } },
  computed: {
    priced() {
      return this.rows.some((row) => row.cost !== null)
    }
  },
  methods: {
    // the rows that fold or stand for what no device accounts for have no history of their own
    target(row) {
      return this.inspect && !row.untracked && !row.id.startsWith('__') ? targetOfDevice({ id: row.id, label: row.label }) : null
    },
    open(row) {
      const target = this.target(row)
      if (target) this.inspect(target)
    },
    percent(share) {
      return formatPercent(share, this.locale)
    },
    kwh(value) {
      return formatKwh(value, this.locale)
    },
    money(value) {
      return formatMoney(value, this.currency, this.locale)
    }
  }
}
</script>
