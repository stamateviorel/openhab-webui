<template>
  <div class="energy-decisions">
    <f7-list v-if="decisions.length" media-list class="no-margin">
      <f7-list-item v-for="d in decisions" :key="d.key" media-item class="energy-decision">
        <template #media>
          <f7-icon :f7="statusIcon(d.status)" :color="statusColor(d.status)" />
        </template>
        <template #title>
          <span class="energy-decision-name">{{ nameOf(d) }}</span>
        </template>
        <template #after>
          <f7-chip class="energy-decision-status" outline :color="statusColor(d.status)" :text="statusLabel($t, d.status)" />
        </template>
        <template #subtitle>
          <span class="energy-decision-action">{{ verbOf(d) }}</span>
          <span v-if="d.trimmedFrom" class="energy-decision-trim">{{ $t('energy.decisions.trimmed', { from: d.trimmedFrom }) }}</span>
        </template>
        <template #text>
          {{ reasonOf(d) }}
        </template>
        <template #footer>
          <span :title="d.cycle">{{ ago(d) }}</span>
          · {{ humanize(d.algorithmId) }}
          <span v-if="d.shadow"> · {{ $t('energy.decisions.shadow') }}</span>
        </template>
      </f7-list-item>
    </f7-list>
    <div v-else class="energy-empty">
      <f7-icon f7="moon_zzz" />
      <div>{{ $t('energy.decisions.none') }}</div>
    </div>
  </div>
</template>

<style lang="stylus">
.energy-decisions
  .energy-decision-name
    font-weight 600
  .energy-decision-action
    display block
    color var(--f7-text-color)
  .energy-decision-trim
    display block
    font-size 12px
    color var(--f7-list-item-footer-text-color)
  .item-text
    -webkit-line-clamp 3
  .energy-decision-status
    height 20px
    font-size 11px
    --f7-chip-height 20px
  .energy-empty
    display flex
    flex-direction column
    align-items center
    gap 6px
    padding 24px 16px
    text-align center
    color var(--f7-list-item-footer-text-color)
    .icon
      font-size 28px
</style>

<script>
import { actionVerb, stopVerb, humanize, humanizeDurations, relativeTime, statusColor, statusLabel } from '@/js/energy/energy-format'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'

const STATUS_ICONS = {
  APPLIED: 'checkmark_circle_fill',
  SHADOWED: 'eye_fill',
  SUPERSEDED: 'arrow_up_arrow_down_circle',
  DEFERRED: 'clock_fill',
  SUPPRESSED: 'minus_circle_fill',
  WITHHELD: 'pause_circle_fill',
  STOPPED: 'stop_circle_fill',
  REJECTED: 'xmark_circle_fill'
}

export default {
  props: {
    /** Decisions as sent by the engine, newest first. Each carries a unique `key`. */
    decisions: { type: Array, default: () => [] },
    /** Participant label by participant id, for decisions that carry none. */
    names: { type: Object, default: () => ({}) },
    /** The current time in ms, so relative times move on. */
    now: { type: Number, default: () => Date.now() },
    /** The unit symbol of the controlled Item by participant id, so that a stop reads "Pause (0 A)". */
    units: { type: Object, default: () => ({}) }
  },
  methods: {
    humanize,
    statusLabel,
    statusColor,
    nameOf(decision) {
      return decision.participantLabel || this.names[decision.participantId] || decision.participantId
    },
    verbOf(decision) {
      const { id, value } = actionVerb(decision.action)
      if (id === 'stop') {
        const stop = stopVerb(this.units[decision.participantId])
        return this.$t(`energy.decisions.verb.${stop.key}`, { value: stop.value })
      }
      return this.$t(`energy.decisions.verb.${id}`, { value })
    },
    reasonOf(decision) {
      return humanizeDurations(decision.reason)
    },
    ago(decision) {
      return relativeTime(decision.cycle, this.now, useRuntimeStore().locale)
    },
    statusIcon(status) {
      return STATUS_ICONS[String(status).toUpperCase()] || 'circle_fill'
    }
  }
}
</script>
