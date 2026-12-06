<template>
  <f7-card class="energy-overview">
    <f7-card-content>
      <energy-history-state :loading="loading" :problem="problem" :warnings="history?.warnings">
        <template v-if="history">
          <p v-if="sentence" class="energy-overview-sentence">{{ sentence }}</p>
          <p v-if="changeText" class="energy-overview-change" :class="'change-' + changeDirection">
            <f7-icon :f7="changeIcon" size="16" />
            <span>{{ changeText }}</span>
          </p>
          <div class="energy-overview-controls">
            <f7-segmented v-if="hasCost" strong tag="div" class="energy-overview-mode">
              <f7-button :active="mode === 'energy'" @click="setMode('energy')">{{ $t('energy.insight.mode.energy') }}</f7-button>
              <f7-button :active="mode === 'cost'" @click="setMode('cost')">{{ $t('energy.insight.mode.cost') }}</f7-button>
            </f7-segmented>
            <label class="energy-overview-compare">
              <f7-toggle :checked="compare" @toggle:change="setCompare" />
              <span>{{ $t('energy.insight.compare.' + range.kind) }}</span>
            </label>
          </div>
          <energy-usage-chart
            :history="history"
            :kind="range.kind"
            :locale="locale"
            :mode="mode"
            :previous="compare && previousUsable ? previousHistory : null"
            :previous-label="previousName"
            :height="height"
            drill />
          <div v-if="compare && !previousUsable && !previousLoading" class="energy-card-empty">
            {{ $t('energy.insight.noPrevious.' + range.kind) }}
          </div>
        </template>
      </energy-history-state>
    </f7-card-content>
  </f7-card>
</template>

<style lang="stylus">
.energy-overview
  .energy-overview-sentence
    margin 0 0 4px
    font-size 20px
    line-height 1.3
    font-weight 600
  .energy-overview-change
    display flex
    align-items center
    gap 6px
    margin 0 0 8px
    font-size 15px
    color var(--f7-list-item-footer-text-color)
    &.change-less .icon
      color var(--f7-color-green)
    &.change-more .icon
      color var(--f7-color-orange)
  .energy-overview-controls
    display flex
    flex-wrap wrap
    align-items center
    justify-content space-between
    gap 8px 16px
    margin 8px 0 4px
  .energy-overview-mode
    width 180px
    margin 0
  .energy-overview-compare
    display inline-flex
    align-items center
    gap 8px
    font-size 14px
    cursor pointer
@media (min-width 768px)
  .energy-overview .energy-overview-sentence
    font-size 24px
</style>

<script>
import { computed, ref, watch } from 'vue'

import EnergyHistoryState from '@/components/energy/energy-history-state.vue'
import EnergyUsageChart from '@/components/energy/energy-usage-chart.vue'
import { usePeriod } from '@/js/energy/dashboard-period'
import { useHistoryData } from '@/js/energy/history-data'
import { changeSentence, previousRange, summarize, summarySentence, thanLabel } from '@/js/energy/history-insight'
import { containsNow, firstDayOfWeek, periodLabel } from '@/js/energy/history-period'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'

const STORE_KEY = 'energy-compare'

function readCompare() {
  try {
    return localStorage.getItem(STORE_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * The main picture of a week, month or year: one plain sentence, what changed against the period before, and the usage
 * chart by bar, with a switch to lay the period before over it. The money view shows when prices are set up.
 */
export default {
  components: { EnergyHistoryState, EnergyUsageChart },
  props: {
    height: { type: Number, default: 300 }
  },
  setup() {
    const locale = computed(() => useRuntimeStore().locale)
    const view = usePeriod(
      () => undefined,
      () => locale.value
    )
    const { history, loading, problem } = useHistoryData(view.range, () => undefined)
    // when off, the same range is asked again: the request is shared, and the answer is not used
    const compare = ref(readCompare())
    const previous = computed(() => (compare.value ? previousRange(view.range.value, firstDayOfWeek(locale.value)) : view.range.value))
    const { history: previousHistory, loading: previousLoading } = useHistoryData(previous, () => undefined)
    const mode = ref('energy')
    watch(
      () => view.range.value.kind,
      () => (mode.value = 'energy')
    )
    return { locale, range: view.range, history, loading, problem, compare, previousHistory, previousLoading, mode }
  },
  computed: {
    previousUsable() {
      return this.compare && !!this.previousHistory && this.previousHistory.buckets.some((b) => typeof b.home === 'number')
    },
    hasCost() {
      return typeof this.history?.totals?.cost === 'number'
    },
    summary() {
      return this.history ? summarize(this.history, this.previousUsable ? this.previousHistory : null) : null
    },
    sentence() {
      if (!this.summary) return ''
      return summarySentence(this.summary, {
        t: (key, params) => this.$t(key, params),
        locale: this.locale,
        periodLabel: periodLabel(this.range, this.locale),
        current: containsNow(this.range),
        kind: this.range.kind
      })
    },
    than() {
      return thanLabel(this.range, this.locale, (key) => this.$t(key))
    },
    previousName() {
      return this.$t('energy.insight.last.' + this.range.kind)
    },
    changeText() {
      if (!this.compare || this.summary?.change == null) return ''
      return changeSentence(this.summary.change, this.than, (key, params) => this.$t(key, params))
    },
    changeDirection() {
      const change = this.summary?.change ?? 0
      return change < 0 ? 'less' : change > 0 ? 'more' : 'same'
    },
    changeIcon() {
      return { less: 'arrow_down_right', more: 'arrow_up_right', same: 'equal' }[this.changeDirection]
    }
  },
  methods: {
    setMode(value) {
      this.mode = value
    },
    setCompare(value) {
      this.compare = value
      try {
        localStorage.setItem(STORE_KEY, value ? '1' : '0')
      } catch {
        // a private window keeps the choice for this visit only
      }
    }
  }
}
</script>
