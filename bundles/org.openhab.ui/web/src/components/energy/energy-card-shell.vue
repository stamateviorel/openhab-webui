<template>
  <oh-card :context="context" :content-class="['energy-card-content', 'padding']">
    <template #header>
      <f7-card-header v-if="heading" class="energy-card-header">
        <span class="energy-card-title">{{ heading }}</span>
        <span v-if="note" class="energy-card-note">{{ note }}</span>
      </f7-card-header>
    </template>
    <template #content>
      <slot />
    </template>
  </oh-card>
</template>

<style lang="stylus">
.oh-card
  .energy-card-header
    display flex
    justify-content space-between
    align-items center
    gap 8px
    font-weight 600
    font-size 15px
    min-height 0
  .energy-card-title
    min-width 0
  .energy-card-note
    flex none
    font-size 12px
    font-weight normal
    color var(--f7-list-item-footer-text-color)
</style>

<script>
import OhCard from '@/components/widgets/standard/oh-card.vue'

/** The frame of every energy card: the card of the standard library with a default title and a note on the right. */
export default {
  components: { OhCard },
  props: {
    context: Object,
    /** The heading used when the card is not given a title of its own. */
    title: String,
    note: String
  },
  computed: {
    heading() {
      return this.title
    }
  }
}
</script>
