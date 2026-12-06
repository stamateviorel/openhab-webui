<template>
  <div class="energy-cards" role="radiogroup">
    <button
      v-for="card in cards"
      :key="card.value"
      type="button"
      role="radio"
      class="energy-card"
      :class="{ selected: card.value === modelValue }"
      :aria-checked="card.value === modelValue ? 'true' : 'false'"
      :disabled="disabled"
      @click="$emit('update:modelValue', card.value)">
      <f7-icon :f7="card.icon" />
      <span class="energy-card-title">{{ card.label }}</span>
      <span class="energy-card-example">{{ card.example }}</span>
    </button>
  </div>
</template>

<style lang="stylus">
.energy-cards
  display grid
  grid-template-columns repeat(auto-fit, minmax(150px, 1fr))
  gap 8px
  padding 8px 16px 16px
.energy-card
  display flex
  flex-direction column
  align-items flex-start
  gap 2px
  padding 12px
  text-align left
  font inherit
  color var(--f7-text-color)
  cursor pointer
  background var(--f7-list-item-bg-color, var(--f7-page-bg-color))
  border 2px solid var(--f7-list-item-border-color, var(--f7-list-border-color))
  border-radius var(--f7-card-border-radius, 10px)
  .icon
    font-size 24px
    margin-bottom 4px
    color var(--f7-list-item-footer-text-color)
  &.selected
    border-color var(--f7-theme-color)
    background unquote('rgba(var(--f7-theme-color-rgb), 0.1)')
    .icon
      color var(--f7-theme-color)
  &:disabled
    cursor default
    opacity 0.7
.energy-card-title
  font-weight 600
.energy-card-example
  font-size 12px
  color var(--f7-list-item-footer-text-color)
</style>

<script>
export default {
  name: 'EnergyCardSelect',
  props: {
    /** The cards to choose from: `{ value, label, icon, example }`. */
    cards: { type: Array, required: true },
    modelValue: String,
    disabled: Boolean
  },
  emits: ['update:modelValue']
}
</script>
