<template>
  <f7-popup
    class="energy-detail-popup"
    :opened="opened"
    close-on-escape
    :swipe-to-close="true"
    swipe-handler=".energy-detail-handle"
    @popup:closed="$emit('close')">
    <f7-page>
      <div class="energy-detail-handle">
        <span class="energy-detail-grip" aria-hidden="true" />
        <f7-link class="energy-detail-close" popup-close icon-f7="xmark" :aria-label="$t('dialogs.close')" />
      </div>
      <energy-detail-body v-if="target" :key="targetKey" :target="target" :store="store" />
    </f7-page>
  </f7-popup>
</template>

<style lang="stylus">
.energy-detail-popup
  // a window on a tablet and a desktop, the whole screen on a phone
  --f7-popup-tablet-width 720px
  --f7-popup-tablet-height min(780px, 92vh)
  .page
    background var(--f7-page-bg-color)
  .energy-detail-handle
    position sticky
    top 0
    z-index 2
    display flex
    justify-content center
    align-items center
    min-height 44px
    padding-top var(--f7-safe-area-top, 0px)
    background var(--f7-page-bg-color)
    touch-action none
  .energy-detail-grip
    width 40px
    height 5px
    border-radius 3px
    background var(--f7-list-item-footer-text-color)
    opacity 0.4
  .energy-detail-close
    position absolute
    top calc(6px + var(--f7-safe-area-top, 0px))
    right 12px
    width 32px
    height 32px
    justify-content center
    border-radius 50%
    background var(--f7-card-bg-color, var(--f7-page-bg-color))
@media (min-width 630px) and (min-height 630px)
  .energy-detail-popup
    .energy-detail-handle
      padding-top 0
    .energy-detail-close
      top 6px
</style>

<script>
import EnergyDetailBody from '@/components/energy/energy-detail-body.vue'

/** The sheet of one source, the home or one device: a full-height sheet on a phone, a window on a larger screen. */
export default {
  components: { EnergyDetailBody },
  props: {
    opened: Boolean,
    /** What to show, see `DetailTarget`; kept while the sheet closes. */
    target: Object,
    store: Object
  },
  emits: ['close'],
  computed: {
    // another participant starts again from the period the page shows
    targetKey() {
      return `${this.target.kind}:${this.target.id ?? ''}`
    }
  }
}
</script>
