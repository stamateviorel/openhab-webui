<template>
  <div ref="root" class="energy-flow" :class="{ 'unit-energy': unit === 'energy' }">
    <svg
      :viewBox="`0 0 ${layout.width} ${layout.height}`"
      :role="selectable ? 'group' : 'img'"
      :aria-label="$t('energy.flow.title')"
      preserveAspectRatio="xMidYMid meet">
      <g class="energy-links">
        <g v-for="link in layout.links" :key="link.id" :class="['energy-link', linkClass(link)]">
          <path :d="link.path" class="energy-link-base" :stroke-width="link.width" />
          <path :d="link.path" class="energy-link-flow" :stroke-width="link.width" :style="{ animationDuration: link.duration + 's' }" />
        </g>
      </g>
      <g
        v-for="node in layout.nodes"
        :key="node.id"
        :class="['energy-node', nodeClass(node), { clickable: isClickable(node) }]"
        :transform="`translate(${node.x} ${node.y})`"
        :role="isClickable(node) ? 'button' : undefined"
        :aria-label="isClickable(node) ? titleOf(node) : undefined"
        :tabindex="isClickable(node) ? 0 : undefined"
        @click="select(node)"
        @keydown.enter.prevent="select(node)"
        @keydown.space.prevent="select(node)">
        <title>{{ titleOf(node) }}</title>
        <circle class="energy-node-disc" :r="radius" />
        <g class="energy-node-icon" transform="translate(-10 -30) scale(0.83)">
          <template v-if="node.kind === 'pv'">
            <circle cx="12" cy="12" r="4.5" />
            <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1" />
          </template>
          <template v-else-if="node.kind === 'house'">
            <path d="M3 11.5 12 3.5l9 8M5.5 10v10.5h13V10M10 20.5v-6h4v6" />
          </template>
          <template v-else-if="node.kind === 'grid'">
            <path d="M13.5 2.5 5 13.5h6.5l-1 8 8.5-11h-6.5z" />
          </template>
          <template v-else-if="node.kind === 'battery'">
            <rect x="3" y="7" width="16" height="10" rx="2" />
            <path d="M21.5 10.5v3" />
            <rect class="energy-battery-fill" x="5" y="9" :width="batteryFill(node)" height="6" rx="0.8" />
          </template>
          <template v-else>
            <path d="M12 3v8M6.7 6.6a8 8 0 1 0 10.6 0" />
          </template>
        </g>
        <text class="energy-node-watts" :y="unit === 'energy' ? 13 : 15" text-anchor="middle">{{ wattsText(node) }}</text>
        <text v-if="unit === 'energy' && !(node.stale && node.watts === null)" class="energy-node-unit" y="26" text-anchor="middle">
          kWh
        </text>
        <text class="energy-node-label" :y="node.kind === 'pv' ? -(radius + 10) : radius + 16" text-anchor="middle">
          {{ labelOf(node) }}
        </text>
        <text v-if="subText(node)" class="energy-node-sub" :y="radius + 32" text-anchor="middle">{{ subText(node) }}</text>
        <g v-if="chipOf(node)" class="energy-node-chip" :transform="`translate(0 ${radius + 24})`">
          <rect :x="-chipWidth(node) / 2" y="0" :width="chipWidth(node)" height="18" rx="9" />
          <text y="15" text-anchor="middle">{{ chipOf(node) }}</text>
        </g>
      </g>
    </svg>
  </div>
</template>

<style lang="stylus">
.energy-flow
  --energy-pv var(--f7-color-yellow)
  --energy-battery var(--f7-color-teal)
  --energy-import var(--f7-color-red)
  --energy-export var(--f7-color-green)
  --energy-house var(--f7-color-blue)
  --energy-consumer var(--f7-color-purple)
  --energy-idle var(--f7-list-item-footer-text-color)
  width 100%
  margin 0 auto
  svg
    display block
    width 100%
    height auto
    overflow visible
  .energy-node
    --node-color var(--energy-idle)
    &.node-pv
      --node-color var(--energy-pv)
    &.node-battery
      --node-color var(--energy-battery)
    &.node-house
      --node-color var(--energy-house)
    &.node-consumer
      --node-color var(--energy-consumer)
    &.node-grid-import
      --node-color var(--energy-import)
    &.node-grid-export
      --node-color var(--energy-export)
    &.node-idle
      --node-color var(--energy-idle)
  .energy-node-disc
    fill var(--f7-card-bg-color, var(--f7-page-bg-color))
    stroke var(--node-color)
    stroke-width 2.5
    transition stroke 0.4s
  .energy-node-icon
    fill none
    stroke var(--node-color)
    stroke-width 1.8
    stroke-linecap round
    stroke-linejoin round
    transition stroke 0.4s
  .energy-battery-fill
    fill var(--node-color)
    stroke none
  .energy-node
    outline none
    &.clickable
      cursor pointer
      &:hover .energy-node-disc, &:focus-visible .energy-node-disc
        stroke-width 4
  .energy-node-unit
    font-size 10px
    fill var(--f7-list-item-footer-text-color)
  .energy-node-watts
    font-size 14px
    font-weight 600
    fill var(--f7-text-color)
  .energy-node-sub, .energy-node-label
    font-size 12px
    fill var(--f7-list-item-footer-text-color)
    // keeps a passing flow line from running through the caption
    paint-order stroke
    stroke var(--f7-card-bg-color, var(--f7-page-bg-color))
    stroke-width 4px
    stroke-linejoin round
  .energy-node-label
    fill var(--f7-text-color)
  .energy-node-chip
    rect
      fill none
      stroke var(--node-color)
      stroke-width 1
    text
      font-size 11px
      font-weight 600
      fill var(--node-color)
  .energy-link
    --link-color var(--energy-idle)
    &.link-pv
      --link-color var(--energy-pv)
    &.link-import
      --link-color var(--energy-import)
    &.link-export
      --link-color var(--energy-export)
    &.link-battery
      --link-color var(--energy-battery)
    &.link-consumer
      --link-color var(--energy-consumer)
    path
      fill none
      stroke var(--link-color)
      stroke-linecap round
  .energy-link-base
    opacity 0.18
  .energy-link-flow
    stroke-dasharray 0.1 14
    animation energy-flow-dash linear infinite
  @media (prefers-reduced-motion reduce)
    .energy-link-flow
      animation none
      stroke-dasharray none
      opacity 0.7

@keyframes energy-flow-dash
  from
    stroke-dashoffset 0
  to
    stroke-dashoffset -14.1
</style>

<script>
import { NODE_RADIUS, consumerChip, layoutFlows, truncate } from '@/js/energy/energy-flow'
import { batteryDirection, formatPower, gridDirection } from '@/js/energy/energy-format'
import { formatKwh } from '@/js/energy/history-transform'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'

const MIN_WIDTH = 280
const MAX_WIDTH = 640

export default {
  props: {
    flows: { type: Object, default: null },
    participants: { type: Array, default: () => [] },
    /** Raw Item state of each consumer's control Item, by participant id. */
    states: { type: Object, default: () => ({}) },
    /** Whether a click on a consumer is handled. */
    selectable: { type: Boolean, default: false },
    /** `power` reads the values as watts; `energy` reads them as watt-hours of a period and shows kWh. */
    unit: { type: String, default: 'power' },
    /** Energy only: the two directions of grid and battery as `{ in, out }` in Wh, shown instead of their net. */
    splits: { type: Object, default: null }
  },
  emits: ['select'],
  data() {
    return { radius: NODE_RADIUS, width: 360, observer: null }
  },
  computed: {
    layout() {
      return layoutFlows({ flows: this.flows, participants: this.participants, width: this.width })
    }
  },
  mounted() {
    this.measure()
    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver(() => this.measure())
      this.observer.observe(this.$refs.root)
    }
  },
  beforeUnmount() {
    this.observer?.disconnect()
  },
  methods: {
    measure() {
      const px = this.$refs.root?.clientWidth || 0
      if (px) this.width = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, Math.round(px)))
    },
    wattsText(node) {
      if (node.stale && node.watts === null) return '–'
      const split = this.splitOf(node)
      if (split) return this.power(Math.max(split.in, split.out))
      // the caption under grid and battery says the direction
      return this.power(node.kind === 'grid' || node.kind === 'battery' ? Math.abs(node.watts) : node.watts)
    },
    power(watts) {
      const locale = useRuntimeStore().locale
      return this.unit === 'energy' ? formatKwh(typeof watts === 'number' ? watts / 1000 : null, locale, false) : formatPower(watts, locale)
    },
    nodeClass(node) {
      if (node.kind === 'grid') {
        const direction = gridDirection(node.watts)
        return direction === 'idle' ? 'node-idle' : `node-grid-${direction}`
      }
      if (node.stale && node.watts === null) return 'node-idle'
      return `node-${node.kind}`
    },
    linkClass(link) {
      if (link.id === 'grid') return link.to === 'house' ? 'link-import' : 'link-export'
      if (link.id === 'pv') return 'link-pv'
      if (link.id === 'battery') return 'link-battery'
      return 'link-consumer'
    },
    batteryFill(node) {
      const soc = typeof node.soc === 'number' ? Math.max(0, Math.min(100, node.soc)) : 0
      return Math.round((12 * soc) / 100)
    },
    // a period has both directions: the node shows the larger one, never the net that no tile or list repeats
    splitOf(node) {
      const split = this.splits?.[node.kind]
      return split && this.unit === 'energy' ? split : null
    },
    subText(node) {
      const split = this.splitOf(node)
      if (split) {
        if (split.in <= 0 && split.out <= 0) return ''
        const names = node.kind === 'grid' ? ['bought', 'sold'] : ['charged', 'discharged']
        return this.$t('energy.flow.' + names[split.out > split.in ? 1 : 0])
      }
      if (node.kind === 'grid') {
        const direction = gridDirection(node.watts)
        return direction === 'idle' ? '' : this.$t(`energy.flow.${direction}`)
      }
      if (node.kind === 'battery') {
        const parts = []
        if (typeof node.soc === 'number') parts.push(Math.round(node.soc) + ' %')
        const direction = batteryDirection(node.watts)
        if (direction !== 'idle') parts.push(this.$t(`energy.flow.${direction}`))
        return parts.join(' · ')
      }
      return ''
    },
    fullLabel(node) {
      return node.kind === 'consumer' ? node.label : this.$t(`energy.flow.${node.kind}`)
    },
    labelOf(node) {
      return truncate(this.fullLabel(node), node.maxChars)
    },
    titleOf(node) {
      return [this.fullLabel(node), node.kind === 'consumer' ? this.chipOf(node) : this.subText(node)].filter(Boolean).join(' · ')
    },
    chipOf(node) {
      if (node.kind !== 'consumer') return ''
      return truncate(consumerChip(this.states[node.participantId], node.profileType), 14)
    },
    chipWidth(node) {
      return this.chipOf(node).length * 6.8 + 16
    },
    isClickable(node) {
      return this.selectable && node.kind === 'consumer'
    },
    select(node) {
      if (this.isClickable(node)) this.$emit('select', node)
    }
  }
}
</script>
