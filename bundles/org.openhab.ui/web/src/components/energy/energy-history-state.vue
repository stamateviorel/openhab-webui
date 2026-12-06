<template>
  <div class="energy-history-state">
    <div v-if="loading" class="energy-state-box"><f7-preloader /></div>
    <div v-else-if="problem" class="energy-state-box" :class="'state-' + problem">
      <f7-icon :f7="icon" size="28" />
      <div class="energy-state-title">{{ $t('energy.history.problem.' + problem) }}</div>
      <div class="energy-state-hint">{{ $t('energy.history.problem.' + problem + '.hint') }}</div>
    </div>
    <template v-else>
      <slot />
      <div v-if="warnings && warnings.length && !warningsShared" class="energy-history-warning">
        <f7-icon f7="info_circle" size="14" />
        <span :title="warnings.join('\n')">{{ $t('energy.history.partial') }}</span>
      </div>
    </template>
  </div>
</template>

<style lang="stylus">
.energy-history-state
  .energy-state-box
    display flex
    flex-direction column
    align-items center
    justify-content center
    gap 4px
    min-height var(--energy-state-height, 120px)
    padding 16px 8px
    text-align center
    color var(--f7-list-item-footer-text-color)
  .energy-state-title
    font-weight 600
    color var(--f7-text-color)
  .energy-state-hint
    font-size 13px
    max-width 32em
  .energy-history-warning
    display flex
    align-items center
    gap 4px
    margin-top 8px
    font-size 12px
    color var(--f7-list-item-footer-text-color)
</style>

<script>
import { inject } from 'vue'

const ICONS = {
  empty: 'chart_bar',
  future: 'calendar',
  'no-persistence': 'archivebox',
  unavailable: 'bolt_slash',
  'bad-range': 'exclamationmark_triangle',
  failed: 'exclamationmark_triangle'
}

/** Shows the progress or the reason there is nothing to draw instead of a card with a blank chart. */
export default {
  props: {
    loading: Boolean,
    problem: String,
    warnings: Array
  },
  setup() {
    // a page that shows the warnings of the period once (the Energy tab) turns the per-card line off
    return { warningsShared: inject('energyWarningsShared', false) }
  },
  computed: {
    icon() {
      return ICONS[this.problem] || 'chart_bar'
    }
  }
}
</script>
