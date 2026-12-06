<template>
  <div class="energy-advanced-body">
    <f7-block-footer class="padding-horizontal margin-top">{{ $t('energy.settings.intro') }}</f7-block-footer>
    <!-- engine status -->
    <f7-block v-if="status" class="block-narrow">
      <f7-col>
        <f7-card
          class="energy-status-card no-margin-horizontal"
          :class="{ 'is-shadow': state === 'shadow', 'is-stopped': state === 'stopped', 'is-idle': state === 'idle' }">
          <f7-card-header>
            <div class="energy-status-title">
              <f7-icon :f7="statusIcon" />
              <span>{{ statusTitle }}</span>
            </div>
            <f7-chip v-if="cycle" :text="levelText" :color="levelColor" outline />
          </f7-card-header>
          <f7-card-content>
            <dl class="energy-facts">
              <div>
                <dt>{{ $t('energy.settings.lastcycle') }}</dt>
                <dd>{{ lastCycleText }}</dd>
              </div>
              <div>
                <dt>{{ $t('energy.settings.participants') }}</dt>
                <dd>{{ cycle ? cycle.participants : participants.length }}</dd>
              </div>
              <div v-if="algorithmCount">
                <dt>{{ $t('energy.settings.algorithms') }}</dt>
                <dd>{{ algorithmCount }}</dd>
              </div>
            </dl>
            <div v-if="outcomeEntries.length" class="energy-outcomes">
              <f7-chip
                v-for="[name, count] in outcomeEntries"
                :key="name"
                :text="`${count} ${statusLabel(name).toLowerCase()}`"
                :color="statusColor(name)"
                outline />
            </div>
          </f7-card-content>
          <f7-card-footer>
            <f7-link v-if="hasParticipants" href="/energy/">{{ $t('energy.settings.open') }}</f7-link>
            <f7-button small fill :disabled="evaluating || status.stopped" @click="evaluate">
              <f7-preloader v-if="evaluating" size="14" />
              <span v-else>{{ $t('energy.settings.evaluate') }}</span>
            </f7-button>
          </f7-card-footer>
        </f7-card>
      </f7-col>
    </f7-block>
    <f7-block v-else class="block-narrow">
      <f7-col>
        <f7-card class="no-margin-horizontal">
          <f7-card-content>{{ $t('energy.settings.noengine') }}</f7-card-content>
        </f7-card>
      </f7-col>
    </f7-block>

    <!-- site setup -->
    <f7-block v-if="services.length" class="block-narrow">
      <f7-col>
        <f7-block-title>{{ $t('energy.settings.site') }}</f7-block-title>
        <f7-list media-list class="no-margin-top">
          <f7-list-item
            v-for="service in essentialServices"
            :key="service.id"
            media-item
            :link="'/settings/services/' + service.id"
            :title="serviceTitle(service)"
            :footer="serviceFooter(service)">
            <template #media>
              <f7-icon :f7="serviceIcon(service)" color="gray" />
            </template>
          </f7-list-item>
        </f7-list>
        <f7-list v-if="moreServices.length" accordion-list class="energy-more-settings">
          <f7-list-item accordion-item :title="$t('energy.settings.more')">
            <f7-accordion-content>
              <f7-list media-list>
                <f7-list-item
                  v-for="service in moreServices"
                  :key="service.id"
                  media-item
                  :link="'/settings/services/' + service.id"
                  :title="serviceTitle(service)"
                  :footer="serviceFooter(service)">
                  <template #media>
                    <f7-icon :f7="serviceIcon(service)" color="gray" />
                  </template>
                </f7-list-item>
              </f7-list>
            </f7-accordion-content>
          </f7-list-item>
        </f7-list>
      </f7-col>
    </f7-block>

    <!-- participants -->
    <f7-block class="block-narrow">
      <f7-col>
        <f7-block-title>{{ $t('energy.settings.providers') }}</f7-block-title>
        <f7-list v-if="providers.length" media-list class="no-margin-top">
          <f7-list-item
            v-for="p in providers"
            :key="p.id"
            media-item
            :link="metadataLink(p.itemName)"
            :title="p.label || p.itemName"
            :footer="participantFooter(p)">
            <template #media>
              <f7-icon :f7="roleIcon(p)" color="gray" />
            </template>
            <template #after>
              <f7-chip
                v-if="showOrigin && p.origin"
                class="energy-origin-chip"
                outline
                :color="originColor(p.origin)"
                :text="originText(p.origin)"
                :title="originHint(p)" />
            </template>
          </f7-list-item>
        </f7-list>
        <f7-block-footer v-else class="padding-horizontal">{{ $t('energy.settings.providers.none') }}</f7-block-footer>

        <f7-block-title>{{ $t('energy.settings.consumers') }}</f7-block-title>
        <f7-list v-if="consumers.length" media-list class="no-margin-top">
          <f7-list-item
            v-for="p in consumers"
            :key="p.id"
            media-item
            :link="metadataLink(p.itemName)"
            :title="p.label || p.itemName"
            :footer="participantFooter(p)">
            <template #media>
              <f7-icon :f7="roleIcon(p)" color="gray" />
            </template>
            <template #after>
              <f7-chip
                v-if="showOrigin && p.origin"
                class="energy-origin-chip"
                outline
                :color="originColor(p.origin)"
                :text="originText(p.origin)"
                :title="originHint(p)" />
            </template>
          </f7-list-item>
        </f7-list>
        <f7-block-footer v-else class="padding-horizontal">{{ $t('energy.settings.consumers.none') }}</f7-block-footer>
      </f7-col>
    </f7-block>

    <!-- blocked -->
    <f7-block v-if="blocked.length" class="block-narrow">
      <f7-col>
        <f7-block-title>{{ $t('energy.level.blocked') }}</f7-block-title>
        <f7-block-footer class="padding-horizontal margin-bottom">{{ $t('energy.settings.blocked.text') }}</f7-block-footer>
        <f7-list media-list class="no-margin-top">
          <f7-list-item
            v-for="b in blocked"
            :key="b.id"
            media-item
            :title="blockedTitle(b)"
            :footer="blockedParts(b).message"
            :link="b.itemName ? metadataLink(b.itemName) : undefined">
            <template #media>
              <f7-icon f7="exclamationmark_triangle_fill" color="orange" />
            </template>
            <template v-if="b.sourceIds && b.sourceIds.length" #after>
              <span class="item-after-sources">{{ $t('energy.settings.from', { sources: b.sourceIds.join(', ') }) }}</span>
            </template>
          </f7-list-item>
        </f7-list>
      </f7-col>
    </f7-block>

    <!-- add a device -->
    <f7-block class="block-narrow">
      <f7-col>
        <f7-block-title>{{ $t('energy.settings.add') }}</f7-block-title>
        <f7-block-footer class="padding-horizontal margin-bottom">
          {{ $t('energy.settings.add.text') }}
        </f7-block-footer>
        <f7-list v-if="candidatesLoading" class="no-margin-top">
          <f7-list-item v-for="n in 3" :key="n" class="skeleton-text skeleton-effect-blink" :title="$t('energy.settings.skeleton')" />
        </f7-list>
        <f7-list v-else-if="candidates.length" media-list class="no-margin-top">
          <f7-list-item
            v-for="c in candidates"
            :key="c.item.name"
            media-item
            :link="metadataLink(c.item.name)"
            :title="c.item.label || c.item.name"
            :subtitle="c.item.name"
            :footer="reasonsText(c.reasons)">
            <template #media>
              <f7-icon :f7="c.suggestedKind === 'provider' ? 'bolt_horizontal_fill' : 'power'" color="gray" />
            </template>
            <template #after>
              <f7-badge color="gray">{{ $t('energy.settings.kind.' + c.suggestedKind) }}</f7-badge>
            </template>
          </f7-list-item>
        </f7-list>
        <f7-block-footer v-else class="padding-horizontal">{{ $t('energy.settings.add.none') }}</f7-block-footer>
      </f7-col>
    </f7-block>
  </div>
</template>

<style lang="stylus">
.energy-advanced-body
  .energy-status-card
    --energy-accent var(--f7-color-green)
    border-left 4px solid var(--energy-accent)
    &.is-shadow
      --energy-accent var(--f7-color-blue)
    &.is-stopped
      --energy-accent var(--f7-color-red)
    &.is-idle
      --energy-accent var(--f7-color-orange)
    .card-header
      justify-content space-between
      align-items center
    .card-footer
      justify-content space-between
      align-items center
  .energy-status-title
    display flex
    align-items center
    gap 8px
    font-weight 600
    font-size 17px
    .icon
      color var(--energy-accent)
  .energy-facts
    display flex
    flex-wrap wrap
    gap 8px 28px
    margin 0
    > div
      min-width 80px
    dt
      font-size 12px
      color var(--f7-list-item-footer-text-color)
    dd
      margin 0
      font-size 16px
      font-weight 500
  .energy-outcomes
    margin-top 10px
    .chip
      margin-right 6px
      margin-bottom 4px
  .energy-origin-chip
    height 20px
    font-size 11px
  .energy-more-settings
    margin-top 8px
  .item-after-sources
    font-size 12px
    color var(--f7-list-item-footer-text-color)
</style>

<script>
import { PROFILE_CARDS, ROLE_CARDS } from '@/assets/definitions/metadata/energy.js'
import { engineState } from '@/js/energy/energy-live'
import {
  humanize,
  levelIndex,
  levelLabel,
  metadataLink,
  originColor,
  originLabel,
  roleIcon,
  splitReason,
  statusColor,
  statusLabel
} from '@/js/energy/energy-format'

// The three settings pages; any other energy service sits behind "More settings"
const ESSENTIAL_SERVICES = ['org.openhab.core.energy', 'org.openhab.core.energy.price', 'org.openhab.core.energy.forecast']
const SERVICE_INFO = {
  'org.openhab.core.energy': { icon: 'bolt_fill', text: 'energy.settings.service.engine' },
  'org.openhab.core.energy.price': { icon: 'money_euro_circle', text: 'energy.settings.service.price' },
  'org.openhab.core.energy.forecast': { icon: 'cloud_sun', text: 'energy.settings.service.forecast' }
}

/** The technical part of the energy settings: engine status, the settings services, every declaration and the blocked ones. */
export default {
  props: {
    status: Object,
    participants: { type: Array, default: () => [] },
    providers: { type: Array, default: () => [] },
    consumers: { type: Array, default: () => [] },
    blocked: { type: Array, default: () => [] },
    services: { type: Array, default: () => [] },
    candidates: { type: Array, default: () => [] },
    candidatesLoading: Boolean,
    evaluating: Boolean,
    showOrigin: Boolean
  },
  emits: ['evaluate'],
  data() {
    return { groupLabels: {} }
  },
  watch: {
    services: {
      immediate: true,
      handler(services) {
        for (const service of services) this.loadGroups(service)
      }
    }
  },
  computed: {
    hasParticipants() {
      return this.participants.length > 0
    },
    cycle() {
      return this.status?.lastCycle || null
    },
    state() {
      return engineState(this.status)
    },
    essentialServices() {
      return ESSENTIAL_SERVICES.map((id) => this.services.find((s) => s.id === id)).filter(Boolean)
    },
    moreServices() {
      return this.services.filter((s) => !ESSENTIAL_SERVICES.includes(s.id))
    },
    statusTitle() {
      if (this.status.stopped) return this.$t('energy.settings.status.stopped')
      return this.$t('energy.settings.status.' + this.state)
    },
    statusIcon() {
      return { stopped: 'stop_circle_fill', shadow: 'eye_fill', idle: 'exclamationmark_triangle_fill' }[this.state] || 'bolt_fill'
    },
    levelText() {
      return this.$t('energy.settings.level', { level: this.levelLabel(this.cycle.level) })
    },
    levelColor() {
      return ['gray', 'blue', 'green', 'orange'][Math.max(0, levelIndex(this.cycle.level))] || 'gray'
    },
    lastCycleText() {
      if (!this.cycle?.timestamp) return this.$t('energy.settings.nocycle')
      return new Date(this.cycle.timestamp).toLocaleTimeString()
    },
    algorithmCount() {
      return this.status?.algorithms?.length || 0
    },
    outcomeEntries() {
      return Object.entries(this.cycle?.outcomes || {})
    }
  },
  methods: {
    statusColor,
    originColor,
    metadataLink,
    roleIcon,
    statusLabel(name) {
      return statusLabel(this.$t, name)
    },
    levelLabel(level) {
      return levelLabel(this.$t, level)
    },
    originText(origin) {
      return originLabel(this.$t, origin)
    },
    serviceIcon(service) {
      return SERVICE_INFO[service.id]?.icon || 'slider_horizontal_3'
    },
    serviceTitle(service) {
      return service.label.replace(/^Energy /, '')
    },
    serviceFooter(service) {
      const info = SERVICE_INFO[service.id]?.text
      const text = service.description || (info ? this.$t(info) : undefined)
      const groups = this.groupLabels[service.id]
      return [text, groups?.length ? groups.join(' · ') : undefined].filter(Boolean).join(' — ')
    },
    async loadGroups(service) {
      if (!service.configDescriptionURI || this.groupLabels[service.id]) return
      try {
        const description = await this.$oh.api.get('/rest/config-descriptions/' + service.configDescriptionURI)
        this.groupLabels = {
          ...this.groupLabels,
          [service.id]: (description?.parameterGroups ?? []).map((group) => group.label).filter(Boolean)
        }
      } catch (e) {
        console.error('Failed to load the settings groups of ' + service.id, e)
      }
    },
    originHint(p) {
      return p.origin
        ? this.$t('energy.settings.declaredby', { origin: this.originText(p.origin), source: p.sourceId ? ' (' + p.sourceId + ')' : '' })
        : undefined
    },
    blockedParts(b) {
      return splitReason(b.reason || this.$t('energy.settings.blocked.default'))
    },
    blockedTitle(b) {
      return b.itemName || b.id
    },
    participantFooter(p) {
      const parts = []
      const cards = p.type === 'provider' ? ROLE_CARDS : PROFILE_CARDS
      const key = String(p.type === 'provider' ? p.role : p.profileType).toLowerCase()
      parts.push(cards.find((c) => c.value === key)?.label || humanize(key))
      parts.push(this.$t('energy.settings.priority', { priority: p.priority }))
      if (p.label && p.label !== p.itemName) parts.push(p.itemName)
      return parts.filter(Boolean).join(' · ')
    },
    reasonsText(reasons) {
      return reasons.map((reason) => this.$t('energy.reason.' + reason)).join(', ')
    }
  }
}
</script>
