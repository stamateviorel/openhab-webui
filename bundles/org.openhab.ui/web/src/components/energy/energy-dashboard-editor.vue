<template>
  <f7-popup :opened="opened" class="energy-dashboard-editor" @popup:closed="$emit('close')">
    <f7-page>
      <f7-navbar :title="$t('energy.dashboard.edit.title')">
        <f7-nav-right>
          <f7-link popup-close>{{ $t('dialogs.cancel') }}</f7-link>
        </f7-nav-right>
      </f7-navbar>
      <f7-block-title>{{ $t('energy.dashboard.edit.cards') }}</f7-block-title>
      <f7-block-footer class="padding-horizontal">{{ $t('energy.dashboard.edit.hint') }}</f7-block-footer>
      <f7-list strong inset-md dividers-ios class="energy-editor-list">
        <f7-list-item
          v-for="(card, index) in draft"
          :key="card.id"
          :title="$t('energy.card.' + card.id)"
          :footer="$t('energy.dashboard.live.' + isLive(card.id))">
          <template #media>
            <f7-toggle :checked="card.visible" :aria-label="$t('energy.card.' + card.id)" @toggle:change="card.visible = $event" />
          </template>
          <template #after>
            <f7-button
              small
              round
              icon-f7="arrow_up"
              :disabled="index === 0"
              :aria-label="$t('energy.dashboard.edit.up')"
              @click="move(index, -1)" />
            <f7-button
              small
              round
              icon-f7="arrow_down"
              :disabled="index === draft.length - 1"
              :aria-label="$t('energy.dashboard.edit.down')"
              @click="move(index, 1)" />
          </template>
        </f7-list-item>
      </f7-list>
      <f7-block class="energy-editor-actions">
        <f7-button fill large :disabled="saving" @click="$emit('save', draft)">{{ $t('dialogs.save') }}</f7-button>
        <f7-button large outline color="red" :disabled="saving" @click="reset">{{ $t('energy.dashboard.edit.reset') }}</f7-button>
      </f7-block>
    </f7-page>
  </f7-popup>
</template>

<style lang="stylus">
.energy-dashboard-editor
  .energy-editor-list
    .item-after
      gap 4px
    .item-media
      align-self center
  .energy-editor-actions
    display grid
    gap 8px
</style>

<script>
import { DASHBOARD_CARDS, cardSettings, moveCard } from '@/js/energy/dashboard-cards'

/** Lets an administrator hide, show and reorder the cards of the Energy tab. */
export default {
  props: {
    opened: Boolean,
    saving: Boolean,
    /** The current settings, the list of `{ id, visible }` in order. */
    settings: { type: Array, required: true }
  },
  emits: ['close', 'save'],
  data() {
    return { draft: this.settings.map((s) => ({ ...s })) }
  },
  watch: {
    opened(value) {
      if (value) this.draft = this.settings.map((s) => ({ ...s }))
    }
  },
  methods: {
    isLive(id) {
      return DASHBOARD_CARDS.find((card) => card.id === id)?.todayOnly ? 'today' : 'always'
    },
    move(index, delta) {
      this.draft = moveCard(this.draft, index, delta)
    },
    reset() {
      this.draft = cardSettings(undefined)
      this.$emit('save', this.draft, true)
    }
  }
}
</script>
