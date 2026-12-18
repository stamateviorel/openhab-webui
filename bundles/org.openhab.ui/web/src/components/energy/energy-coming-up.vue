<template>
  <div class="energy-coming-up">
    <ul class="energy-coming-up-list">
      <li v-for="line in shown" :key="line.id" :class="'plan-' + line.kind">
        <f7-icon :f7="line.icon" size="20" />
        <div class="energy-coming-up-text">
          <div>{{ $t('energy.plan.' + line.key, line.params) }}</div>
          <div v-if="line.facts.length" class="energy-coming-up-facts">
            {{ line.facts.map((fact) => $t('energy.plan.' + fact.key, fact.params)).join(' · ') }}
          </div>
        </div>
      </li>
    </ul>
    <a v-if="lines.length > limit" href="#" class="energy-coming-up-more" :aria-expanded="all" @click.prevent="all = !all">
      <span>{{ all ? $t('energy.plan.showLess') : $t('energy.plan.showAll', { count: lines.length }) }}</span>
      <f7-icon :f7="all ? 'chevron_up' : 'chevron_down'" size="10" />
    </a>
  </div>
</template>

<style lang="stylus">
.energy-coming-up
  .energy-coming-up-list
    list-style none
    margin 0
    padding 0
    li
      display flex
      align-items flex-start
      gap 8px
      padding 6px 0
      font-size 14px
      & + li
        border-top 1px solid var(--f7-list-item-border-color, var(--f7-list-border-color))
      .icon
        flex none
        color var(--f7-color-blue)
      &.plan-battery .icon
        color var(--f7-color-green)
      &.plan-solar .icon
        color var(--f7-color-yellow)
      &.plan-price .icon
        color var(--f7-color-orange)
  .energy-coming-up-text
    min-width 0
  .energy-coming-up-facts
    font-size 12px
    color var(--f7-list-item-footer-text-color)
  .energy-coming-up-more
    display inline-flex
    align-items center
    gap 4px
    margin-top 6px
    font-size 13px
</style>

<script>
/** The lines of the energy plan for the next hours, the first few open and the rest behind "Show all". */
export default {
  props: {
    /** The lines, as `planLines` builds them, in time order. */
    lines: { type: Array, default: () => [] },
    /** How many lines show before "Show all". */
    limit: { type: Number, default: 4 }
  },
  data() {
    return { all: false }
  },
  computed: {
    shown() {
      return this.all ? this.lines : this.lines.slice(0, this.limit)
    }
  }
}
</script>
