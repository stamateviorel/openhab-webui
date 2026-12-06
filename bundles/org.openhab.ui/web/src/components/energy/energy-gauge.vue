<template>
  <div class="energy-gauge" role="img" :aria-label="`${label} ${text}`">
    <svg viewBox="0 0 120 76" preserveAspectRatio="xMidYMid meet">
      <path class="energy-gauge-track" :d="arc(1)" />
      <path v-if="shown > 0" class="energy-gauge-value" :d="arc(shown)" :style="{ stroke: color }" />
      <text class="energy-gauge-text" x="60" y="60" text-anchor="middle">{{ text }}</text>
    </svg>
    <div class="energy-gauge-label">{{ label }}</div>
  </div>
</template>

<style lang="stylus">
.energy-gauge
  min-width 0
  text-align center
  svg
    display block
    width 100%
    max-width 200px
    margin 0 auto
  .energy-gauge-track, .energy-gauge-value
    fill none
    stroke-width 10
    stroke-linecap round
  .energy-gauge-track
    stroke var(--f7-list-item-border-color, var(--f7-list-border-color))
  .energy-gauge-value
    transition stroke-dasharray 0.4s
  .energy-gauge-text
    font-size 22px
    font-weight 600
    fill var(--f7-text-color)
    font-variant-numeric tabular-nums
  .energy-gauge-label
    margin-top 2px
    font-size 13px
    color var(--f7-list-item-footer-text-color)
</style>

<script>
const CX = 60
const CY = 62
const R = 50

/** A half-circle gauge for a share between 0 and 1; an unknown share is an empty track with a dash. */
export default {
  props: {
    value: { type: Number, default: null },
    label: { type: String, required: true },
    color: { type: String, default: 'var(--f7-color-green)' },
    locale: String
  },
  computed: {
    shown() {
      return typeof this.value === 'number' ? Math.max(0, Math.min(1, this.value)) : 0
    },
    text() {
      return typeof this.value === 'number'
        ? `${new Intl.NumberFormat(this.locale, { maximumFractionDigits: 0 }).format(this.shown * 100)} %`
        : '–'
    }
  },
  methods: {
    // the arc starts on the left and sweeps clockwise over the top by `share` of a half circle
    arc(share) {
      const angle = Math.PI * (1 - Math.max(share, 0.0001))
      const x = CX + R * Math.cos(angle)
      const y = CY - R * Math.sin(angle)
      return `M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}`
    }
  }
}
</script>
