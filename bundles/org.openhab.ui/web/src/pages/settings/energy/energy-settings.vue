<template>
  <f7-page @page:init="onPageInit" @page:afterin="onPageAfterIn" @page:beforeout="onPageBeforeOut" class="energy-settings-page">
    <f7-navbar>
      <oh-nav-content
        :title="$t('settings.energy.title')"
        :back-link="$t('sidebar.settings')"
        back-link-url="/settings/"
        :f7router
        :actions="
          hasParticipants
            ? [
                {
                  id: 'energy',
                  label: $t('energy.settings.open'),
                  icon: { name: 'f7:bolt_fill', md: 'material:bolt' },
                  run: () => f7router.navigate('/energy/')
                }
              ]
            : []
        " />
    </f7-navbar>

    <f7-block v-if="!loaded" class="text-align-center">
      <f7-preloader />
    </f7-block>

    <f7-block v-else-if="!available" class="block-narrow">
      <f7-card class="no-margin-horizontal">
        <f7-card-content>{{ $t('energy.setup.unavailable') }}</f7-card-content>
      </f7-card>
    </f7-block>

    <template v-else>
      <f7-block class="block-narrow no-margin-bottom">
        <f7-col>
          <f7-card class="energy-setup-card no-margin-horizontal" :class="{ 'is-stopped': state === 'stopped' }">
            <f7-card-content>
              <div class="energy-setup-card-body">
                <f7-icon :f7="setUp ? 'bolt_fill' : 'wand_stars'" class="energy-setup-card-icon" />
                <div class="energy-setup-card-main">
                  <div class="energy-setup-card-title">{{ $t(setUp ? 'energy.setup.card.title' : 'energy.setup.card.title.new') }}</div>
                  <ul v-if="setUp" class="energy-summary-parts">
                    <li v-for="part in summary" :key="part.key">{{ $t('energy.setup.summary.' + part.key, part.params) }}</li>
                  </ul>
                  <div v-else class="energy-setup-card-text">{{ $t('energy.setup.card.text.new') }}</div>
                  <div v-if="setUp && status" class="energy-manager-line" :class="'is-' + manager.key.split('.')[1]">
                    <f7-icon :f7="managerIcon" size="18" />
                    <span>{{ $t('energy.setup.' + manager.key, manager.params) }}</span>
                  </div>
                  <div v-if="setUp && status && state === 'shadow' && engineConfig && !fileManaged && total" class="energy-manager-action">
                    <f7-button small fill @click="openWizard('switch')">{{ $t('energy.setup.card.letSwitch') }}</f7-button>
                  </div>
                </div>
              </div>
              <div v-if="state === 'idle'" class="energy-banner energy-banner-idle">
                <f7-icon f7="exclamationmark_triangle_fill" />
                <div>
                  <strong>{{ $t('energy.settings.idle.title') }}</strong>
                  {{ status.actuationNote }}
                  <div v-if="fixable">
                    <f7-button small fill class="energy-banner-button" @click="fixSink">{{ $t('energy.settings.idle.fix') }}</f7-button>
                  </div>
                </div>
              </div>
              <div v-if="status.stopped" class="energy-banner energy-banner-stopped">
                <f7-icon f7="exclamationmark_octagon_fill" />
                <div>
                  <strong>{{ $t('energy.settings.stopped.title') }}</strong>
                  {{ $t('energy.settings.stopped.text') }}
                  <div v-if="engineService">
                    <f7-button small outline class="energy-banner-button" :href="'/settings/services/' + engineService.id">{{
                      $t('energy.settings.stopped.release', { service: engineService.label })
                    }}</f7-button>
                  </div>
                </div>
              </div>
              <div v-if="cycle && cycle.measurementsStale && !status.stopped" class="energy-banner energy-banner-stale">
                <f7-icon f7="wifi_exclamationmark" />
                <div>
                  <strong>{{ $t('energy.settings.stale.title') }}</strong>
                  <template v-if="staleReadings.length">
                    <energy-stale-readings :readings="staleReadings" :participants="participants" />
                  </template>
                  <template v-else>{{ $t('energy.level.stale') }}</template>
                </div>
              </div>
            </f7-card-content>
            <f7-card-footer>
              <f7-link v-if="hasParticipants" href="/energy/">{{ $t('energy.settings.open') }}</f7-link>
              <span v-else />
              <f7-button fill small href="/settings/energy/setup">
                {{ setUp ? $t('energy.setup.card.button.edit') : $t('energy.setup.card.button.new') }}
              </f7-button>
            </f7-card-footer>
          </f7-card>
        </f7-col>
      </f7-block>

      <f7-block v-if="!status" class="block-narrow">
        <f7-col>
          <f7-card class="no-margin-horizontal">
            <f7-card-content>{{ $t('energy.settings.noengine') }}</f7-card-content>
          </f7-card>
        </f7-col>
      </f7-block>

      <f7-block v-if="consumers.length || blocked.length" class="block-narrow">
        <f7-col>
          <f7-block-title>{{ $t('energy.settings.devices.title') }}</f7-block-title>
          <f7-block-footer class="padding-horizontal margin-bottom">
            {{ fileManaged ? $t('energy.setup.devices.managed') : $t('energy.setup.devices.hint') }}
          </f7-block-footer>
          <f7-card v-for="(p, index) in consumers" :key="p.id" class="no-margin-horizontal energy-device-card">
            <f7-card-content>
              <div class="energy-device-head">
                <f7-icon :f7="roleIcon(p)" class="energy-device-icon" />
                <div class="energy-device-name">
                  <a :href="metadataLink(p.itemName)" class="energy-device-title">{{ p.label || p.itemName }}</a>
                  <div class="energy-device-says">{{ deviceText(p) }}</div>
                </div>
                <div v-if="canOrder" class="energy-device-order">
                  <f7-button
                    small
                    round
                    icon-f7="arrow_up"
                    :disabled="index === 0 || ordering"
                    :aria-label="$t('energy.setup.devices.up', { device: p.label || p.itemName })"
                    @click="moveDevice(index, -1)" />
                  <f7-button
                    small
                    round
                    icon-f7="arrow_down"
                    :disabled="index === consumers.length - 1 || ordering"
                    :aria-label="$t('energy.setup.devices.down', { device: p.label || p.itemName })"
                    @click="moveDevice(index, 1)" />
                </div>
              </div>
              <f7-segmented strong tag="div" class="energy-device-mode" role="radiogroup">
                <f7-button
                  role="radio"
                  :aria-checked="!isLive(p)"
                  :active="!isLive(p)"
                  :disabled="!canHandOver(p)"
                  @click="setLive(p, false)">
                  {{ $t('energy.setup.devices.watch') }}
                </f7-button>
                <f7-button role="radio" :aria-checked="isLive(p)" :active="isLive(p)" :disabled="!canHandOver(p)" @click="setLive(p, true)">
                  {{ $t('energy.setup.devices.auto') }}
                </f7-button>
              </f7-segmented>
            </f7-card-content>
          </f7-card>
          <f7-block-footer v-if="consumers.length > 1" class="padding-horizontal energy-order-hint">
            <f7-icon f7="arrow_up_arrow_down" size="14" />
            {{ canOrder ? $t('energy.settings.devices.order') : $t('energy.settings.devices.order.fixed') }}
          </f7-block-footer>
          <f7-card v-for="b in blocked" :key="b.id" class="no-margin-horizontal energy-device-card is-problem">
            <f7-card-content>
              <div class="energy-device-head">
                <f7-icon f7="exclamationmark_triangle_fill" color="orange" class="energy-device-icon" />
                <div class="energy-device-name">
                  <span class="energy-device-title">{{ b.itemName || b.id }}</span>
                  <div class="energy-device-says">{{ $t('energy.setup.devices.attention', { reason: attention(b) }) }}</div>
                </div>
                <f7-button v-if="b.itemName" small outline :href="metadataLink(b.itemName)">{{ $t('energy.setup.devices.fix') }}</f7-button>
              </div>
            </f7-card-content>
          </f7-card>
        </f7-col>
      </f7-block>

      <f7-block v-if="suggestions.length" class="block-narrow">
        <f7-col>
          <f7-list media-list class="energy-suggestions">
            <f7-list-item
              :title="$t('energy.setup.suggest.title' + (suggestions.length === 1 ? '.one' : ''), { count: suggestions.length })"
              :footer="$t('energy.setup.suggest.text')">
              <template #media><f7-icon f7="lightbulb_fill" color="orange" /></template>
            </f7-list-item>
            <f7-list-item
              v-for="c in suggestions.slice(0, 3)"
              :key="c.item.name"
              link="#"
              :title="c.item.label || c.item.name"
              :after="$t('energy.setup.suggest.add', { device: '' }).trim()"
              @click="openWizard('device', { item: c.item.name, kind: guessKind(c.item, items) })" />
          </f7-list>
        </f7-col>
      </f7-block>

      <f7-block class="block-narrow">
        <f7-col>
          <f7-block-title>{{ $t('energy.setup.quick.title') }}</f7-block-title>
          <f7-list media-list class="no-margin-top energy-quick">
            <f7-list-item
              v-for="q in quick"
              :key="q.name"
              link="#"
              :title="$t('energy.setup.quick.' + q.name)"
              :footer="$t('energy.setup.quick.' + q.name + '.text')"
              @click="openWizard(q.name)">
              <template #media><f7-icon :f7="q.icon" class="energy-device-icon" /></template>
            </f7-list-item>
          </f7-list>
        </f7-col>
      </f7-block>

      <f7-block class="block-narrow">
        <f7-col>
          <f7-list accordion-list class="energy-advanced">
            <f7-list-item accordion-item :title="$t('energy.setup.advanced')" :footer="$t('energy.setup.advanced.text')">
              <f7-accordion-content>
                <energy-settings-advanced
                  :status="status"
                  :participants="participants"
                  :providers="providers"
                  :consumers="consumers"
                  :blocked="blocked"
                  :services="services"
                  :candidates="candidates"
                  :candidates-loading="candidatesLoading"
                  :evaluating="evaluating"
                  :show-origin="showOrigin"
                  @evaluate="evaluate" />
              </f7-accordion-content>
            </f7-list-item>
          </f7-list>
        </f7-col>
      </f7-block>
    </template>
    <energy-wizard-device
      v-if="wizard?.name === 'device'"
      :preset="wizard.preset"
      :consumers="consumers"
      @close="wizard = null"
      @saved="reload" />
    <energy-wizard-fuse v-else-if="wizard?.name === 'fuse'" :f7router @close="wizard = null" @saved="reload" />
    <energy-wizard-prices v-else-if="wizard?.name === 'prices'" :f7router @close="wizard = null" @saved="reload" />
    <energy-wizard-switch v-else-if="wizard?.name === 'switch'" :consumers="consumers" @close="wizard = null" @saved="reload" />
  </f7-page>
</template>

<style lang="stylus">
.energy-settings-page
  .energy-setup-card
    border-left 4px solid var(--f7-theme-color)
    &.is-stopped
      border-left-color var(--f7-color-red)
    .energy-setup-card-body
      display flex
      gap 14px
      align-items flex-start
    .energy-setup-card-main
      min-width 0
      flex 1
    .energy-setup-card-icon
      flex none
      font-size 32px
      color var(--f7-theme-color)
    .energy-setup-card-title
      font-size 20px
      font-weight 600
    .energy-setup-card-text
      margin-top 4px
      font-size 15px
      color var(--f7-list-item-footer-text-color)
    .card-footer
      justify-content space-between
    .energy-banner
      margin-top 12px
      margin-bottom 0
  .energy-summary-parts
    display flex
    flex-wrap wrap
    gap 2px 0
    margin 6px 0 0
    padding 0
    list-style none
    font-size 16px
    li
      white-space nowrap
      &:not(:last-child)::after
        content '·'
        margin 0 8px
        color var(--f7-list-item-footer-text-color)
  .energy-manager-line
    display flex
    align-items center
    gap 8px
    margin-top 10px
    font-size 15px
    .icon
      flex none
    &.is-watching .icon
      color var(--f7-color-blue)
    &.is-automatic .icon, &.is-partly .icon
      color var(--f7-color-green)
    &.is-idle .icon
      color var(--f7-color-orange)
    &.is-stopped .icon
      color var(--f7-color-red)
  .energy-manager-action
    margin-top 8px
    .button
      width fit-content
  .energy-device-card
    &.is-problem
      border-left 4px solid var(--f7-color-orange)
    .energy-device-head
      display flex
      align-items flex-start
      gap 12px
    .energy-device-icon
      flex none
      font-size 28px
      color var(--f7-theme-color)
    .energy-device-name
      min-width 0
      flex 1
    .energy-device-title
      font-size 17px
      font-weight 600
      color var(--f7-text-color)
    .energy-device-says
      margin-top 2px
      font-size 14px
      color var(--f7-list-item-footer-text-color)
    .energy-device-order
      display flex
      flex none
      gap 4px
    .energy-device-mode
      margin-top 12px
  .energy-quick .energy-device-icon
    font-size 28px
    color var(--f7-theme-color)
  .energy-order-hint
    display flex
    align-items center
    gap 6px
  .energy-advanced
    margin-top 8px
  .energy-banner
    display flex
    gap 10px
    padding 10px 12px
    margin-bottom 12px
    border-radius 8px
    font-size 14px
    background unquote('rgba(var(--f7-color-blue-rgb), 0.12)')
    > div
      min-width 0
    > .icon
      flex none
      color var(--f7-color-blue)
    &.energy-banner-stopped
      background unquote('rgba(var(--f7-color-red-rgb), 0.12)')
      > .icon
        color var(--f7-color-red)
    &.energy-banner-stale, &.energy-banner-idle
      background unquote('rgba(var(--f7-color-orange-rgb), 0.14)')
      > .icon
        color var(--f7-color-orange)
  .energy-banner-button
    margin-top 8px
    width fit-content
    max-width 100%
    height auto
    padding 4px 10px
    line-height 1.3
    white-space normal
    text-align left
  .energy-handover-state
    margin-right 12px
    font-size 14px
    color var(--f7-list-item-footer-text-color)
</style>

<script>
import { mapStores } from 'pinia'

import EnergyStaleReadings from '@/components/energy/energy-stale-readings.vue'
import EnergySettingsAdvanced from '@/components/energy/energy-settings-advanced.vue'
import EnergyWizardDevice from '@/components/energy/setup/energy-wizard-device.vue'
import EnergyWizardFuse from '@/components/energy/setup/energy-wizard-fuse.vue'
import EnergyWizardPrices from '@/components/energy/setup/energy-wizard-prices.vue'
import EnergyWizardSwitch from '@/components/energy/setup/energy-wizard-switch.vue'

import * as api from '@/api'
import { useUserStore } from '@/js/stores/useUserStore'
import { showConfirmDialog, showToast } from '@/js/dialog-promises'
import { evaluateEnergy, getEnergyParticipants, getEnergyStatus, updateServiceSettings } from '@/js/energy/energy-api'
import { canFixSink, deviceLive, engineState, ITEM_SINK, shadowOn, withDeviceLive, withShadow } from '@/js/energy/energy-live'
import { metadataLink, roleIcon, splitReason } from '@/js/energy/energy-format'
import { suggestCandidates } from '@/js/energy/energy-candidates'
import {
  attentionText,
  deviceSentence,
  fuseFromConfig,
  guessKind,
  managerLine,
  priorityChanges,
  settingsSummary
} from '@/js/energy/energy-setup-plain'

const ENGINE_SERVICE_ID = 'org.openhab.core.energy'
const isFrameworkKey = (key) => key.startsWith('felix.') || key.startsWith('service.') || key.startsWith('component.')

export default {
  components: { EnergySettingsAdvanced, EnergyStaleReadings, EnergyWizardDevice, EnergyWizardFuse, EnergyWizardPrices, EnergyWizardSwitch },
  props: {
    f7router: Object
  },
  data() {
    return {
      loaded: false,
      available: false,
      status: null,
      participants: [],
      blocked: [],
      services: [],
      candidates: [],
      // the Items with their energy metadata, to write the order of the devices
      items: [],
      ordering: false,
      wizard: null,
      quick: [
        { name: 'device', icon: 'plus_circle_fill' },
        { name: 'fuse', icon: 'shield_lefthalf_fill' },
        { name: 'prices', icon: 'money_euro_circle' }
      ],
      candidatesLoading: true,
      evaluating: false,
      eventSource: null,
      // the settings of the engine, to hand devices over; null when they cannot be read
      engineConfig: null,
      // changes when the toggles have to be drawn again, after a hand-over that did not happen
      handOverKey: 0,
      fileManaged: false
    }
  },
  computed: {
    ...mapStores(useUserStore),
    cycle() {
      return this.status?.lastCycle || null
    },
    staleReadings() {
      return this.cycle?.staleReadings ?? []
    },
    hasParticipants() {
      return this.participants.length > 0
    },
    providers() {
      return this.participants.filter((p) => p.type === 'provider').sort((a, b) => a.priority - b.priority)
    },
    consumers() {
      return this.participants.filter((p) => p.type === 'consumer').sort((a, b) => a.priority - b.priority)
    },
    // the origin only tells something when the rows differ
    showOrigin() {
      return new Set(this.participants.map((p) => p.origin).filter(Boolean)).size > 1
    },
    engineService() {
      return this.services.find((s) => s.id === ENGINE_SERVICE_ID) || this.services.find((s) => s.label === 'Energy Management') || null
    },
    state() {
      return engineState(this.status)
    },
    // the fix is offered where the note names the one missing setting, and the settings can be written
    fixable() {
      return !!this.engineConfig && !this.fileManaged && canFixSink(this.status)
    },
    setUp() {
      return this.hasParticipants
    },
    summary() {
      const roles = this.providers.map((p) => String(p.role).toLowerCase())
      return settingsSummary({ roles, fuse: fuseFromConfig(this.engineConfig ?? {}), devices: this.consumers.length })
    },
    // how many devices the energy manager really switches
    managed() {
      return this.consumers.filter((p) => !p.handsOff && this.isLive(p)).length
    },
    total() {
      return this.consumers.filter((p) => !p.handsOff).length
    },
    manager() {
      return managerLine(this.state, this.managed, this.total)
    },
    managerIcon() {
      return { stopped: 'stop_circle_fill', idle: 'exclamationmark_triangle_fill' }[this.state] ?? (this.managed ? 'bolt_fill' : 'eye_fill')
    },
    fuseLimited() {
      return fuseFromConfig(this.engineConfig ?? {}).kind !== 'none'
    },
    suggestions() {
      return this.candidates.filter((c) => c.suggestedKind === 'consumer')
    },
    // the order is the priority of each declaration; one that no metadata or a file defines cannot be moved from here
    canOrder() {
      return (
        this.consumers.length > 1 &&
        this.consumers.every((p) => {
          const meta = this.energyMeta(p.itemName)
          return meta && meta.editable !== false
        })
      )
    },
    // the devices the energy manager may switch; a hands-off device is never commanded
    handOver() {
      return this.consumers.filter((p) => !p.handsOff)
    },
    engineIds() {
      return this.handOver.map((p) => p.id)
    }
  },
  methods: {
    roleIcon,
    metadataLink,
    onPageInit() {
      this.load()
    },
    onPageAfterIn() {
      if (this.loaded) this.loadStatus()
      this.startEvents()
    },
    onPageBeforeOut() {
      this.stopEvents()
    },
    async load() {
      const [data, services] = await Promise.all([getEnergyParticipants(), api.getServices().catch(() => [])])
      this.services = this.sortServices(services.filter((s) => s.category === 'energy'))
      this.available = !!data || this.services.length > 0
      if (data) {
        this.participants = data.participants
        this.blocked = data.blocked
      }
      await Promise.all([this.loadStatus(), this.loadEngineConfig()])
      this.loaded = true
      this.loadItems()
    },
    async loadStatus() {
      this.status = await getEnergyStatus()
    },
    async loadEngineConfig() {
      try {
        const config = await this.$oh.api.get('/rest/services/' + ENGINE_SERVICE_ID + '/config')
        this.fileManaged = Object.keys(config).some((key) => key.startsWith('felix.fileinstall'))
        this.engineConfig = Object.fromEntries(Object.entries(config).filter(([key]) => !isFrameworkKey(key)))
      } catch {
        this.engineConfig = null
      }
    },
    // writes the new engine settings and reads back what the engine reports; `change` gets the settings as they are now
    async saveEngineConfig(change) {
      try {
        this.engineConfig = await updateServiceSettings('/rest/services/' + ENGINE_SERVICE_ID + '/config', change)
        await this.loadStatus()
        return true
      } catch (e) {
        showToast(this.$t('energy.settings.live.failed', { error: String(e) }))
        return false
      }
    },
    async goLive() {
      const confirmed = await showConfirmDialog(this.$t('energy.settings.shadow.live.text'), this.$t('energy.settings.shadow.live.title'))
      if (confirmed) await this.saveEngineConfig((current) => withShadow(current, false))
    },
    async fixSink() {
      if (await this.saveEngineConfig((current) => ({ ...current, actuationSink: ITEM_SINK })))
        showToast(this.$t('energy.settings.idle.fixed'))
    },
    guessKind,
    openWizard(name, preset = null) {
      this.wizard = { name, preset }
    },
    async reload() {
      const data = await getEnergyParticipants()
      if (data) {
        this.participants = data.participants
        this.blocked = data.blocked
      }
      await Promise.all([this.loadStatus(), this.loadEngineConfig()])
      await this.loadItems()
    },
    energyMeta(itemName) {
      return this.items.find((i) => i.name === itemName)?.metadata?.energy
    },
    deviceText(p) {
      const meta = this.energyMeta(p.itemName)
      const config = { ...(meta?.config ?? {}), profile: meta?.config?.profile ?? p.profileType, handsOff: p.handsOff }
      const { key, params } = deviceSentence(config, this.fuseLimited)
      return this.$t('energy.setup.device.' + key, params)
    },
    attention(b) {
      return (
        attentionText(splitReason(b.reason || this.$t('energy.settings.blocked.default')).message) ||
        this.$t('energy.settings.blocked.default')
      )
    },
    canHandOver(p) {
      return !!this.engineConfig && !this.fileManaged && !p.handsOff
    },
    setLive(p, live) {
      if (live !== this.isLive(p)) this.toggleDevice(p)
    },
    async moveDevice(index, delta) {
      this.ordering = true
      try {
        const changes = priorityChanges(
          this.consumers.map((p) => ({ id: p.itemName, priority: p.priority })),
          index,
          delta
        )
        await Promise.all(
          Object.entries(changes).map(([itemName, priority]) => {
            const meta = this.energyMeta(itemName)
            return this.$oh.api.put(`/rest/items/${encodeURIComponent(itemName)}/metadata/energy`, {
              value: meta.value,
              config: { ...meta.config, priority }
            })
          })
        )
        const data = await getEnergyParticipants()
        if (data) this.participants = data.participants
        await this.loadItems()
      } catch (e) {
        showToast(this.$t('energy.settings.devices.order.failed', { error: String(e) }))
      } finally {
        this.ordering = false
      }
    },
    isLive(p) {
      return !!this.engineConfig && deviceLive(this.engineConfig, p.id)
    },
    async toggleDevice(p, checked) {
      const live = !this.isLive(p)
      // a toggle also reports a change it did itself when the settings redraw it; only a person's touch differs from the settings
      if (typeof checked === 'boolean' && checked !== live) return
      if (live && shadowOn(this.engineConfig)) {
        const confirmed = await showConfirmDialog(
          this.$t('energy.settings.device.live.text', { device: p.label || p.itemName }),
          this.$t('energy.settings.device.live.title', { device: p.label || p.itemName })
        )
        if (!confirmed) {
          this.handOverKey++
          return
        }
      }
      if (await this.saveEngineConfig((current) => withDeviceLive(current, this.engineIds, p.id, live))) {
        showToast(this.$t('energy.settings.device.changed.' + (live ? 'live' : 'dry'), { device: p.label || p.itemName }))
      } else {
        this.handOverKey++
      }
    },
    sortServices(services) {
      // the main service first, the rest by label
      return services.sort((a, b) => {
        if (a.id === ENGINE_SERVICE_ID || a.label === 'Energy Management') return -1
        if (b.id === ENGINE_SERVICE_ID || b.label === 'Energy Management') return 1
        return a.label.localeCompare(b.label)
      })
    },
    async loadItems() {
      this.candidatesLoading = true
      try {
        const items = await this.$oh.api.get(
          '/rest/items?staticDataOnly=true&metadata=semantics,energy&fields=name,label,type,tags,groupNames,metadata,editable'
        )
        this.items = items
        this.candidates = suggestCandidates(items, this.participants)
      } catch (e) {
        console.error('Failed to load items for energy candidates', e)
        this.candidates = []
      }
      this.candidatesLoading = false
    },
    startEvents() {
      if (this.eventSource || !this.available) return
      this.eventSource = this.$oh.sse.connect(
        '/rest/events?topics=openhab/energy/engine/cycle',
        null,
        () => this.loadStatus(),
        () => {}
      )
    },
    stopEvents() {
      if (!this.eventSource) return
      this.$oh.sse.close(this.eventSource)
      this.eventSource = null
    },
    async evaluate() {
      this.evaluating = true
      try {
        await evaluateEnergy()
        showToast(this.$t('energy.settings.evaluate.started'))
        setTimeout(() => this.loadStatus(), 1500)
      } catch (e) {
        showToast(this.$t('energy.settings.evaluate.failed', { error: String(e) }))
      } finally {
        this.evaluating = false
      }
    }
  }
}
</script>
