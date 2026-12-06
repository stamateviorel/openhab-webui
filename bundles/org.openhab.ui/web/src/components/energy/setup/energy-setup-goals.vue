<template>
  <f7-block class="block-narrow energy-setup-step">
    <f7-col>
      <f7-block-title>{{ $t('energy.setup.goals.title') }}</f7-block-title>
      <f7-block-footer class="padding-horizontal">{{ $t('energy.setup.goals.intro') }}</f7-block-footer>
      <div class="energy-big-cards">
        <button
          v-for="goal in cards"
          :key="goal.key"
          type="button"
          role="checkbox"
          class="energy-big-card"
          :class="{ selected: goals[goal.key] }"
          :aria-checked="goals[goal.key] ? 'true' : 'false'"
          @click="goals[goal.key] = !goals[goal.key]">
          <f7-icon :f7="goal.icon" class="energy-big-card-icon" />
          <span class="energy-big-card-title">{{ $t('energy.setup.goals.' + goal.key) }}</span>
          <span class="energy-big-card-text">{{ $t('energy.setup.goals.' + goal.key + '.text') }}</span>
          <f7-icon :f7="goals[goal.key] ? 'checkmark_circle_fill' : 'circle'" class="energy-big-card-check" />
        </button>
      </div>
    </f7-col>
  </f7-block>
</template>

<style lang="stylus">
.energy-setup-step
  .energy-big-cards
    display grid
    grid-template-columns repeat(auto-fit, minmax(240px, 1fr))
    gap 12px
    padding 8px var(--f7-block-padding-horizontal)
  .energy-big-card
    position relative
    display flex
    flex-direction column
    align-items flex-start
    gap 4px
    padding 16px 44px 16px 16px
    text-align left
    font inherit
    color var(--f7-text-color)
    cursor pointer
    background var(--f7-list-item-bg-color, var(--f7-page-bg-color))
    border 2px solid var(--f7-list-item-border-color, var(--f7-list-border-color))
    border-radius var(--f7-card-border-radius, 10px)
    &.selected
      border-color var(--f7-theme-color)
      background unquote('rgba(var(--f7-theme-color-rgb), 0.1)')
      .energy-big-card-icon, .energy-big-card-check
        color var(--f7-theme-color)
  .energy-big-card-icon
    font-size 32px
    margin-bottom 4px
    color var(--f7-list-item-footer-text-color)
  .energy-big-card-check
    position absolute
    top 14px
    right 14px
    font-size 24px
    color var(--f7-list-item-footer-text-color)
  .energy-big-card-title
    font-size 18px
    font-weight 600
  .energy-big-card-text
    font-size 14px
    color var(--f7-list-item-footer-text-color)
</style>

<script>
export default {
  name: 'EnergySetupGoals',
  props: { goals: { type: Object, required: true } },
  data() {
    return {
      cards: [
        { key: 'save', icon: 'sun_max_fill' },
        { key: 'protect', icon: 'shield_lefthalf_fill' }
      ]
    }
  }
}
</script>
