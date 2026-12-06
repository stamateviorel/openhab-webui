<template>
  <div v-if="lines.length" class="energy-stale">
    <ul>
      <li v-for="line in lines" :key="line.item">
        <a :href="link(line)" class="energy-stale-link" @click.prevent="open(line)">{{ title(line) }}</a>
        <span v-if="line.name !== line.item"> ({{ line.item }})</span>
        {{ text(line) }}
      </li>
    </ul>
    <p>{{ $t(lines.length === 1 ? 'energy.stale.consequence.one' : 'energy.stale.consequence.many') }}</p>
    <p class="energy-stale-hint">{{ $t('energy.stale.hint') }}</p>
  </div>
</template>

<style lang="stylus">
.energy-stale
  font-size 14px
  overflow-wrap anywhere
  ul
    margin 0
    padding-left 18px
  li
    margin-bottom 4px
  p
    margin 6px 0 0
  .energy-stale-hint
    color var(--f7-list-item-footer-text-color)
  .energy-stale-link
    font-weight 600
</style>

<script>
import { metadataLink } from '@/js/energy/energy-format'
import { staleLines } from '@/js/energy/energy-stale'

export default {
  props: {
    readings: Array,
    /** The participants of the site, for the name and the settings of a reading that came without a label. */
    participants: { type: Array, default: () => [] }
  },
  data() {
    return { now: Date.now(), timer: null }
  },
  computed: {
    names() {
      const names = {}
      for (const p of this.participants) names[p.id] = p.label || p.id
      return names
    },
    lines() {
      return staleLines(this.readings, this.now, this.names)
    }
  },
  watch: {
    readings() {
      this.now = Date.now()
    }
  },
  mounted() {
    this.timer = setInterval(() => (this.now = Date.now()), 15000)
  },
  beforeUnmount() {
    clearInterval(this.timer)
  },
  methods: {
    title(line) {
      return line.phase ? this.$t('energy.stale.phase', { name: line.name, phase: line.phase }) : line.name
    },
    text(line) {
      if (line.kind === 'never') return this.$t('energy.stale.never')
      const key = line.kind === 'noValue' ? 'energy.stale.noValue' : 'energy.stale.old'
      return this.$t(key + (line.allowed ? '' : '.open'), { age: line.age, allowed: line.allowed })
    },
    // the maximum age is declared on the participant's own Item, which is not always the one that went stale
    link(line) {
      const reading = this.readings.find((r) => r.item === line.item)
      const owner = this.participants.find((p) => p.id === reading?.participantId)
      return metadataLink(owner?.itemName || line.item)
    },
    open(line) {
      this.$f7router.navigate(this.link(line))
    }
  }
}
</script>
