<template>
  <div class="energy-period-bar">
    <f7-segmented strong tag="div" class="energy-period-kinds" role="tablist">
      <f7-button
        v-for="kind in kinds"
        :key="kind"
        role="tab"
        :active="view.range.value.kind === kind"
        :aria-selected="view.range.value.kind === kind"
        @click="select(kind)">
        {{ $t('energy.period.' + kind) }}
      </f7-button>
    </f7-segmented>
    <div class="energy-period-nav">
      <f7-button small round icon-f7="chevron_left" :aria-label="$t('energy.period.previous')" @click="shift(-1)" />
      <div class="energy-period-label" aria-live="polite">{{ label }}</div>
      <f7-button
        small
        round
        icon-f7="chevron_right"
        :aria-label="$t('energy.period.next')"
        :disabled="view.isCurrent.value || view.isFuture.value"
        @click="shift(1)" />
      <f7-button small round outline class="energy-period-today" :disabled="view.isCurrent.value" @click="today">
        {{ $t('energy.period.today') }}
      </f7-button>
    </div>
    <div v-if="$slots.actions" class="energy-period-actions"><slot name="actions" /></div>
    <div v-if="$slots.footer" class="energy-period-footer"><slot name="footer" /></div>
  </div>
</template>

<style lang="stylus">
.energy-period-bar
  display grid
  grid-template-columns minmax(0, 1fr) auto
  grid-template-areas "kinds actions" "nav nav" "footer footer"
  align-items center
  gap 12px
  .energy-period-kinds
    grid-area kinds
    width 100%
    .button
      font-size 14px
  .energy-period-actions
    grid-area actions
    display flex
    justify-content flex-end
  .energy-period-footer
    grid-area footer
    margin-top -4px
  .energy-period-nav
    grid-area nav
    display flex
    align-items center
    gap 4px
  .energy-period-label
    flex 1
    min-width 0
    text-align center
    font-size 15px
    line-height 1.25
    font-weight 600
  .energy-period-today
    margin-left 4px
    min-width 4.5em
@media (min-width 768px)
  .energy-period-bar
    grid-template-columns auto minmax(0, 1fr) auto
    grid-template-areas "kinds nav actions" "footer footer footer"
    column-gap 24px
    .energy-period-kinds
      width auto
      min-width 320px
    .energy-period-nav
      justify-self center
      width 100%
      max-width 520px
</style>

<script>
import { computed } from 'vue'

import { sharedPeriod, resetShared, setSharedKind, shiftShared, usePeriod } from '@/js/energy/dashboard-period'
import { PERIOD_KINDS, firstDayOfWeek, periodLabel } from '@/js/energy/history-period'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'

/** The period picker: the kind of period, the previous and next one and a way back to the current one. */
export default {
  props: {
    /** The kinds of period offered. */
    periods: { type: Array, default: () => PERIOD_KINDS }
  },
  setup(props) {
    const locale = computed(() => useRuntimeStore().locale)
    const view = usePeriod(
      () => undefined,
      () => locale.value
    )
    const kinds = computed(() => PERIOD_KINDS.filter((kind) => props.periods.includes(kind)))
    const label = computed(() => periodLabel(view.range.value, locale.value))
    return { view, kinds, label, sharedPeriod }
  },
  methods: {
    select(kind) {
      setSharedKind(kind)
    },
    shift(steps) {
      shiftShared(steps, firstDayOfWeek(useRuntimeStore().locale))
    },
    today() {
      resetShared()
    }
  }
}
</script>
