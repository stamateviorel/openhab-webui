<template>
  <a
    v-if="shown.chips.length"
    ref="root"
    class="energy-strip"
    :class="{ 'energy-strip-inline': inline }"
    data-top-bar-strip
    href="#"
    role="link"
    :aria-label="$t('energy.strip.open')"
    :title="$t('energy.strip.open')"
    :style="boxStyle"
    @click.prevent="open">
    <span v-for="chip in shown.chips" :key="chip.id" class="energy-strip-chip" :class="'tone-' + chip.tone">
      <f7-icon :f7="chip.icon" size="14" />
      <span v-if="shown.words && chip.label" class="energy-strip-word">{{ chip.label }}</span>
      <span class="energy-strip-value">{{ chip.value }}</span>
      <f7-icon v-if="chip.arrow" :f7="chip.arrow === 'up' ? 'arrow_up' : 'arrow_down'" size="12" class="energy-strip-arrow" />
    </span>
  </a>
  <span v-else ref="root" class="energy-strip-probe" data-top-bar-strip />
</template>

<style lang="stylus">
.energy-strip-probe
  display none
.energy-strip
  --strip-pv var(--f7-color-yellow)
  --strip-battery var(--f7-color-teal)
  --strip-import var(--f7-color-red)
  --strip-export var(--f7-color-green)
  --strip-home var(--f7-color-blue)
  --strip-idle var(--f7-list-item-footer-text-color)
  position absolute
  top 50%
  transform translateY(-50%)
  display flex
  align-items center
  gap 6px
  overflow hidden
  white-space nowrap
  font-size 12px
  line-height 1
  color var(--f7-text-color)
  text-decoration none
  font-variant-numeric tabular-nums
  z-index 1
  .energy-strip-chip
    display inline-flex
    align-items center
    gap 3px
    padding 4px 8px 4px 6px
    border-radius 999px
    background unquote('color-mix(in srgb, var(--chip-color) 14%, transparent)')
    color var(--chip-color)
    --chip-color var(--strip-idle)
    &.tone-pv
      --chip-color var(--strip-pv)
    &.tone-battery
      --chip-color var(--strip-battery)
    &.tone-import
      --chip-color var(--strip-import)
    &.tone-export
      --chip-color var(--strip-export)
    &.tone-home
      --chip-color var(--strip-home)
  .energy-strip-value
    font-weight 600
    color var(--f7-text-color)
  .energy-strip-word
    font-weight 500
.energy-strip.energy-strip-inline
  position static
  transform none
// the title takes this row once the navbar is not large or has collapsed
.navbar:not(.navbar-large) .energy-strip, .navbar-large-collapsed .energy-strip
  display none
</style>

<script lang="ts">
import { acquireLive, live, releaseLive } from '@/js/energy/dashboard-live'
import { hasEnergyParticipants } from '@/js/energy/energy-api'
import { fitChips, isFresh, stripChips } from '@/js/energy/energy-strip'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'
import { useUIOptionsStore } from '@/js/stores/useUIOptionsStore'
import { f7 } from 'framework7-vue'

// asked once per page load, so a site without the energy framework costs one request
let present: Promise<boolean> | null = null

export default {
  props: {
    /** Fills its parent instead of the free room in the top bar. */
    inline: { type: Boolean, default: false }
  },
  setup() {
    return { live }
  },
  data() {
    return { acquired: false, left: 0, width: 0, observer: null as ResizeObserver | null }
  },
  computed: {
    chips() {
      if (!live.loaded || !live.available || !isFresh(live.flows)) return []
      const t = (key: string) => this.$t(key)
      return stripChips(
        live.flows,
        live.participants,
        { import: t('energy.flow.import'), export: t('energy.flow.export') },
        useRuntimeStore().locale
      )
    },
    shown() {
      if (useUIOptionsStore().hideEnergyStrip || this.width <= 0) return { chips: [], words: false }
      return fitChips(this.chips, this.width)
    },
    boxStyle() {
      if (this.inline) return undefined
      return { left: this.left + 'px', width: 'auto', maxWidth: this.width + 'px' }
    },
    enabled() {
      return !useUIOptionsStore().hideEnergyStrip
    }
  },
  watch: {
    enabled: {
      immediate: true,
      handler(on: boolean) {
        if (on) void this.start()
        else this.stop()
      }
    }
  },
  mounted() {
    this.observe()
  },
  beforeUnmount() {
    this.stop()
    this.observer?.disconnect()
  },
  methods: {
    async start() {
      if (this.acquired) return
      present ??= hasEnergyParticipants().catch(() => false)
      const ok = await present
      if (!ok || !this.enabled || this.acquired) return
      this.acquired = true
      acquireLive()
    },
    stop() {
      if (!this.acquired) return
      this.acquired = false
      releaseLive()
    },
    observe() {
      const root = this.$refs.root as HTMLElement | undefined
      if (this.inline) {
        const slot = root?.parentElement
        if (!slot || typeof ResizeObserver === 'undefined') return
        const fill = () => (this.width = Math.floor(slot.clientWidth))
        this.observer = new ResizeObserver(fill)
        this.observer.observe(slot)
        fill()
        return
      }
      const inner = root?.closest('.navbar-inner') as HTMLElement | null
      const right = root?.parentElement
      if (!inner || !right || typeof ResizeObserver === 'undefined') return
      const measure = () => {
        const box = right.getBoundingClientRect()
        const leftEdge =
          (inner.querySelector('.left') as HTMLElement | null)?.getBoundingClientRect().right ?? inner.getBoundingClientRect().left
        const rightEdge = right.getBoundingClientRect().left
        this.left = Math.round(leftEdge - box.left + 8)
        const free = Math.max(0, Math.floor(rightEdge - leftEdge - 16))
        // another strip in the top bar gets the other half
        const shared = Array.from(right.querySelectorAll('[data-top-bar-strip]')).some(
          (other) => other !== root && getComputedStyle(other).display !== 'none'
        )
        this.width = shared ? Math.floor(free / 2) : free
      }
      this.observer = new ResizeObserver(measure)
      this.observer.observe(inner)
      this.observer.observe(right)
      const left = inner.querySelector('.left')
      if (left) this.observer.observe(left)
      measure()
    },
    open() {
      f7.views.main.router.navigate('/energy/')
    }
  }
}
</script>
