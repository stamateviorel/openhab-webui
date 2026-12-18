<template>
  <f7-page
    ref="energy-setup-page"
    class="energy-setup-page"
    @page:init="onPageInit"
    @page:afterin="startPolling"
    @page:beforeout="stopPolling">
    <f7-navbar>
      <oh-nav-content :title="$t('energy.setup.title') + dirtyIndicator" :back-link="$t('settings.energy.title')" :f7router />
    </f7-navbar>
    <div v-if="loaded && available" class="energy-setup-progress">
      <span class="energy-setup-progress-text">{{ $t('energy.setup.step', { n: step + 1, total: steps.length }) }}</span>
      <span class="energy-setup-progress-title">{{ $t('energy.setup.step.' + stepName) }}</span>
      <f7-progressbar :progress="((step + 1) / steps.length) * 100" />
      <div class="energy-setup-why">
        <f7-icon f7="info_circle" size="14" />
        <span>{{ $t('energy.setup.why.' + stepName) }}</span>
      </div>
    </div>

    <f7-block v-if="!loaded" class="text-align-center">
      <f7-preloader />
    </f7-block>

    <f7-block v-else-if="!available" class="block-narrow">
      <f7-card class="no-margin-horizontal">
        <f7-card-content>{{ $t('energy.setup.unavailable') }}</f7-card-content>
      </f7-card>
    </f7-block>

    <template v-else>
      <energy-setup-goals v-if="stepName === 'goals'" :goals="goals" />
      <energy-setup-grid v-else-if="stepName === 'grid'" v-bind="shared" :show-prices="!steps.includes('prices')" :f7router />
      <f7-block v-else-if="stepName === 'prices'" class="block-narrow energy-setup-step">
        <f7-col>
          <energy-setup-prices :items="labelledItems" :services="services" />
        </f7-col>
      </f7-block>
      <energy-setup-solar v-else-if="stepName === 'solar'" v-bind="shared" :f7router />
      <energy-setup-battery v-else-if="stepName === 'battery'" v-bind="shared" />
      <energy-setup-fuse v-else-if="stepName === 'fuse'" :services="services" :f7router />
      <energy-setup-devices
        v-else-if="stepName === 'devices'"
        v-bind="shared"
        :participants="participants"
        :fuse-limited="goals.protect"
        :f7router />
      <energy-setup-objective v-else-if="stepName === 'objective'" :services="services" />
      <energy-setup-review
        v-else
        v-bind="shared"
        :goals="goals"
        :changes="changes"
        :service-changes="serviceChanges"
        :blockers="blockers"
        :results="results"
        :saving="saving"
        :saved="saved"
        @save="save" />

      <f7-toolbar position="bottom" class="energy-setup-nav">
        <f7-button :disabled="step === 0" :text="$t('energy.setup.back')" @click="goto(step - 1)" />
        <span class="energy-setup-count">{{ step + 1 }} / {{ steps.length }}</span>
        <f7-button v-if="step < steps.length - 1" fill :text="$t('energy.setup.next')" @click="goto(step + 1)" />
        <f7-button v-else fill :text="$t('energy.setup.finish')" @click="f7router.back()" />
      </f7-toolbar>
    </template>
  </f7-page>
</template>

<style lang="stylus">
.energy-setup-page
  .energy-setup-progress
    padding 12px var(--f7-block-padding-horizontal) 4px
    background var(--f7-page-bg-color)
    .energy-setup-progress-text
      margin-right 8px
      font-size 13px
      color var(--f7-list-item-footer-text-color)
    .energy-setup-progress-title
      font-size 17px
      font-weight 600
    .progressbar
      margin-top 8px
    .energy-setup-why
      display flex
      align-items flex-start
      gap 6px
      margin-top 8px
      font-size 13px
      line-height 1.4
      color var(--f7-list-item-footer-text-color)
      .icon
        flex none
        margin-top 2px
  .energy-setup-nav
    .toolbar-inner
      justify-content space-between
      gap 12px
      padding 0 var(--f7-block-padding-horizontal)
    .button
      min-width 96px
  .energy-setup-count
    font-size 13px
    color var(--f7-list-item-footer-text-color)
  .page-content
    padding-bottom calc(var(--f7-toolbar-height) + var(--f7-safe-area-bottom) + 24px)
</style>

<script>
import { mapStores } from 'pinia'

import EnergySetupBattery from '@/components/energy/setup/energy-setup-battery.vue'
import EnergySetupDevices from '@/components/energy/setup/energy-setup-devices.vue'
import EnergySetupFuse from '@/components/energy/setup/energy-setup-fuse.vue'
import EnergySetupGoals from '@/components/energy/setup/energy-setup-goals.vue'
import EnergySetupGrid from '@/components/energy/setup/energy-setup-grid.vue'
import EnergySetupObjective from '@/components/energy/setup/energy-setup-objective.vue'
import EnergySetupPrices from '@/components/energy/setup/energy-setup-prices.vue'
import EnergySetupReview from '@/components/energy/setup/energy-setup-review.vue'
import EnergySetupSolar from '@/components/energy/setup/energy-setup-solar.vue'

import { validateEnergyMetadata } from '@/assets/definitions/metadata/energy-validation.js'
import * as api from '@/api'
import { useUserStore } from '@/js/stores/useUserStore'
import { getEnergyParticipants, updateServiceSettings } from '@/js/energy/energy-api'
import { applyChanges, diffConfig, diffService } from '@/js/energy/energy-diff'
import { compactConfig } from '@/js/energy/energy-files'
import { parsePower } from '@/js/energy/energy-format'
import {
  SERVICE_ENGINE,
  SERVICE_PRICE,
  SETUP_SERVICES,
  commitDeclarations,
  desiredDeclarations,
  draftFromOriginals,
  originalsFromItems,
  planDraft
} from '@/js/energy/energy-setup'
import { batteryIssues, wizardSteps } from '@/js/energy/energy-setup-plain'
import { useDirty } from '@/pages/useDirty'

// the Items are read without states: those are read for the Items that are looked at, see energy-item-select
const ITEM_FIELDS = 'name,label,type,tags,groupNames,metadata,editable'
const ITEMS_URI = `/rest/items?staticDataOnly=true&metadata=semantics,energy&fields=${ITEM_FIELDS}`
const POLL_MS = 3000

/** The keys the framework adds to a configuration of its own: they are not settings and must not be written back. */
const isFrameworkKey = (key) => key.startsWith('felix.') || key.startsWith('service.') || key.startsWith('component.')

function describe(error) {
  return String(error?.message || error?.statusText || error || 'failed')
}

export default {
  components: {
    EnergySetupBattery,
    EnergySetupDevices,
    EnergySetupFuse,
    EnergySetupGoals,
    EnergySetupGrid,
    EnergySetupObjective,
    EnergySetupPrices,
    EnergySetupReview,
    EnergySetupSolar
  },
  props: {
    f7router: Object,
    f7route: Object
  },
  setup() {
    const { dirty, dirtyIndicator } = useDirty('energy-setup-page')
    return { dirty, dirtyIndicator }
  },
  data() {
    return {
      loaded: false,
      available: false,
      stepName: 'goals',
      goals: { save: true, protect: true },
      items: [],
      originals: new Map(),
      draft: null,
      services: {},
      participants: [],
      states: {},
      results: {},
      saving: false,
      saved: false,
      timer: null
    }
  },
  computed: {
    ...mapStores(useUserStore),
    steps() {
      return wizardSteps(this.goals, !!this.services[SERVICE_ENGINE], !!this.services[SERVICE_PRICE])
    },
    step() {
      return Math.max(0, this.steps.indexOf(this.stepName))
    },
    // the framework names a participant after its Equipment, so the wizard shows the same name as the dashboard
    labelledItems() {
      const labels = new Map(this.participants.map((p) => [p.itemName, p.label]))
      return this.items.map((item) => (labels.get(item.name) ? { ...item, label: labels.get(item.name) } : item))
    },
    shared() {
      return { draft: this.draft, items: this.labelledItems, originals: this.originals, services: this.services, states: this.states }
    },
    changes() {
      return this.draft ? planDraft(this.draft, this.originals) : []
    },
    serviceChanges() {
      return Object.values(this.services)
        .map((s) => diffService(s.id, s.original, s.desired))
        .filter(Boolean)
    },
    // what the framework would reject in what the wizard writes: the person has to fix it before saving
    blockers() {
      const messages = []
      for (const change of this.changes) {
        if (!change.after) continue
        const issues = validateEnergyMetadata(change.after.value, change.after.config)
        issues.errors.forEach((message) => messages.push(`${this.itemTitle(change.itemName)}: ${message}`))
      }
      const engine = this.services[SERVICE_ENGINE]
      if (engine && this.serviceChanges.some((c) => c.serviceId === SERVICE_ENGINE)) {
        batteryIssues(engine.desired).forEach((issue) =>
          messages.push(`${this.$t('energy.setup.step.battery')}: ${this.$t('energy.setup.battery.issue.' + issue.key, issue.params)}`)
        )
      }
      return messages
    },
    watchedItems() {
      return this.draft ? [...[this.draft.grid, this.draft.battery, ...this.draft.pv].filter(Boolean).map((s) => s.item)] : []
    }
  },
  watch: {
    changes() {
      this.updateDirty()
    },
    serviceChanges() {
      this.updateDirty()
    },
    watchedItems() {
      this.poll()
    }
  },
  methods: {
    goto(step) {
      this.stepName = this.steps[Math.min(Math.max(step, 0), this.steps.length - 1)]
      this.$nextTick(() => document.querySelector('.energy-setup-page .page-content')?.scrollTo({ top: 0 }))
    },
    itemTitle(name) {
      return this.labelledItems.find((i) => i.name === name)?.label || name
    },
    updateDirty() {
      this.dirty = this.changes.length > 0 || this.serviceChanges.length > 0
    },
    onPageInit() {
      this.load()
    },
    async load() {
      const [items, services, participants] = await Promise.all([
        this.$oh.api.get(ITEMS_URI).catch(() => []),
        api.getServices().catch(() => []),
        getEnergyParticipants()
      ])
      this.items = items
      this.originals = originalsFromItems(items)
      this.draft = draftFromOriginals(this.originals)
      this.participants = participants?.participants ?? []
      const energy = services.filter((s) => s.category === 'energy' && SETUP_SERVICES.includes(s.id))
      this.available = !!participants || energy.length > 0
      await Promise.all(energy.map((s) => this.loadService(s)))
      const wanted = this.f7route?.query?.step
      if (this.steps.includes(wanted)) this.stepName = wanted
      this.loaded = true
      this.poll()
    },
    async loadService(service) {
      try {
        const [config, description] = await Promise.all([
          this.$oh.api.get(`/rest/services/${service.id}/config`),
          service.configDescriptionURI
            ? this.$oh.api.get(`/rest/config-descriptions/${service.configDescriptionURI}`)
            : Promise.resolve(null)
        ])
        this.services[service.id] = this.makeService(service, config, description)
      } catch (e) {
        console.error(`Failed to load the configuration of ${service.id}`, e)
      }
    },
    makeService(service, config, description) {
      const fileManaged = Object.keys(config ?? {}).some((key) => key.startsWith('felix.fileinstall'))
      const settings = Object.fromEntries(Object.entries(config ?? {}).filter(([key]) => !isFrameworkKey(key)))
      return {
        id: service.id,
        label: service.label,
        parameters: description?.parameters ?? [],
        fileManaged,
        original: JSON.parse(JSON.stringify(settings)),
        desired: JSON.parse(JSON.stringify(settings))
      }
    },
    async poll() {
      const names = this.watchedItems
      const results = await Promise.allSettled(names.map((name) => this.$oh.api.getPlain(`/rest/items/${encodeURIComponent(name)}/state`)))
      results.forEach((result, index) => {
        this.states[names[index]] = result.status === 'fulfilled' ? parsePower(String(result.value)) : null
      })
    },
    startPolling() {
      if (this.timer) return
      this.timer = setInterval(() => this.poll(), POLL_MS)
    },
    stopPolling() {
      clearInterval(this.timer)
      this.timer = null
    },
    // ---- saving ----------------------------------------------------------------------------------------------------
    async save() {
      if (this.saving) return
      this.saving = true
      this.saved = false
      this.results = {}
      const steps = [
        ...this.changes.map((change) => ({
          key: 'item:' + change.itemName,
          item: change.itemName,
          title: this.itemTitle(change.itemName),
          file: change.viaFile,
          run: () => this.writeItem(change)
        })),
        ...this.serviceChanges.map((change) => ({
          key: 'service:' + change.serviceId,
          title: this.services[change.serviceId].label,
          file: this.services[change.serviceId].fileManaged,
          run: () => this.writeService(change)
        }))
      ]
      steps.forEach((s) => (this.results[s.key] = { state: s.file ? 'file' : 'pending', title: s.title }))
      for (const step of steps) {
        if (step.file) continue
        this.results[step.key] = { state: 'running', title: step.title }
        try {
          await step.run()
          this.results[step.key] = { state: 'ok', title: step.title }
        } catch (e) {
          this.results[step.key] = { state: 'error', title: step.title, message: describe(e) }
        }
      }
      const written = steps.filter((s) => s.item && this.results[s.key].state === 'ok').map((s) => s.item)
      commitDeclarations(this.draft, written)
      await this.reloadOriginals(written)
      this.saving = false
      this.saved = true
    },
    writeItem(change) {
      const uri = `/rest/items/${encodeURIComponent(change.itemName)}/metadata/energy`
      if (change.kind === 'removed') return this.$oh.api.delete(uri)
      return this.$oh.api.put(uri, { value: change.after.value, config: compactConfig(change.after.config) })
    },
    writeService(change) {
      const service = this.services[change.serviceId]
      // the change is applied to the configuration as the service has it now
      return updateServiceSettings(`/rest/services/${change.serviceId}/config`, (current) =>
        applyChanges(current, diffConfig(service.original, service.desired))
      )
    },
    // After a save what the site declares is what was written, so the changes list shrinks to what is still open.
    async reloadOriginals(written) {
      try {
        // only the Items that were written are read again
        const fresh = await Promise.all(
          written.map((name) =>
            this.$oh.api.get(`/rest/items/${encodeURIComponent(name)}?metadata=semantics,energy&fields=${ITEM_FIELDS}`).catch(() => null)
          )
        )
        const byName = new Map(fresh.filter(Boolean).map((item) => [item.name, item]))
        this.items = this.items.map((item) => byName.get(item.name) ?? item)
        this.originals = originalsFromItems(this.items)
        // a declaration the save could not remove (a file defines it) stays the wizard's, so the change stays listed
        this.draft.loaded = [...desiredDeclarations(this.draft)]
          .filter(([name, decl]) => decl || this.originals.has(name))
          .map(([name]) => name)
        const participants = await getEnergyParticipants()
        this.participants = participants?.participants ?? []
      } catch (e) {
        console.error('Failed to reload the declarations after saving', e)
      }
      for (const service of Object.values(this.services)) {
        if (this.results['service:' + service.id]?.state === 'ok') service.original = JSON.parse(JSON.stringify(service.desired))
      }
    }
  }
}
</script>
