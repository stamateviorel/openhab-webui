<template>
  <f7-block class="block-narrow energy-setup-step">
    <f7-col>
      <f7-block-title>{{ $t('energy.setup.review.summary') }}</f7-block-title>
      <f7-card class="no-margin-horizontal energy-summary">
        <f7-card-content>
          <p v-if="!summary.length && !site.length" class="no-margin">{{ $t('energy.setup.summary.empty') }}</p>
          <template v-else>
            <ul class="energy-summary-list">
              <li v-for="line in sources" :key="line.key">{{ $t('energy.setup.summary.' + line.key, line.params) }}</li>
              <li v-for="line in site" :key="line.key">{{ $t('energy.setup.' + line.key, line.params) }}</li>
            </ul>
            <p v-if="steered.length" class="energy-summary-lead">{{ $t('energy.setup.summary.lead') }}</p>
            <ol v-if="steered.length" class="energy-summary-list">
              <li v-for="line in steered" :key="line.params.item">{{ $t('energy.setup.summary.' + line.key, line.params) }}</li>
            </ol>
            <p v-if="steered.length > 1" class="energy-summary-trail">{{ $t('energy.setup.summary.trail') }}</p>
            <ul v-if="watched.length" class="energy-summary-list">
              <li v-for="line in watched" :key="line.params.item">{{ $t('energy.setup.summary.' + line.key, line.params) }}</li>
            </ul>
          </template>
        </f7-card-content>
      </f7-card>

      <f7-block-title>{{ $t('energy.setup.start.title') }}</f7-block-title>
      <f7-list class="no-margin-top energy-start-mode" strong-ios dividers-ios>
        <f7-list-item
          v-for="mode in ['watch', 'switch']"
          :key="mode"
          radio
          radio-icon="start"
          name="energy-start-mode"
          :value="mode"
          :checked="(mode === 'watch') === shadowOn"
          :disabled="!engine ? true : null"
          :title="$t('energy.setup.start.' + mode)"
          :footer="$t('energy.setup.start.' + mode + '.text')"
          @change="setShadow(mode === 'watch')" />
      </f7-list>
      <div v-if="!shadowOn" class="energy-warning">
        <f7-icon f7="exclamationmark_triangle_fill" />
        <span>
          {{ $t('energy.setup.start.warning') }}
          <template v-if="sinkSet"> {{ $t('energy.setup.review.shadow.sink') }}</template>
        </span>
      </div>
      <p v-else-if="hasDevices" class="energy-shadow-hint padding-horizontal">{{ $t('energy.setup.start.later') }}</p>

      <f7-card v-if="blockers.length" class="no-margin-horizontal energy-blockers">
        <f7-card-header>{{ $t('energy.setup.review.blockers') }}</f7-card-header>
        <f7-card-content>
          <ul class="energy-summary-list">
            <li v-for="message in blockers" :key="message" class="text-color-red">{{ message }}</li>
          </ul>
        </f7-card-content>
      </f7-card>

      <template v-if="saved && resultList.length">
        <f7-block-title>{{ $t('energy.setup.review.lastsave') }}</f7-block-title>
        <f7-list class="no-margin-top energy-results">
          <f7-list-item v-for="result in resultList" :key="result.key" :title="result.title" :footer="result.message">
            <template #media><f7-icon :f7="resultIcon(result.key)" :color="resultColor(result.key)" /></template>
            <template #after>{{ $t('energy.setup.review.state.' + result.state) }}</template>
          </f7-list-item>
        </f7-list>
      </template>

      <div class="energy-save-row">
        <f7-button fill large :disabled="!canSave" @click="$emit('save')">
          <f7-preloader v-if="saving" size="18" color="white" />
          <span v-else>{{ $t('energy.setup.review.save') }}</span>
        </f7-button>
        <p v-if="notWritable" class="energy-save-note">{{ $t('energy.setup.review.notwritable') }}</p>
        <p v-if="saved && !failed" class="energy-save-note text-color-green">{{ $t('energy.setup.review.saved') }}</p>
        <p v-if="failed" class="energy-save-note text-color-red">{{ $t('energy.setup.review.failed') }}</p>
      </div>

      <f7-list accordion-list class="energy-setup-more">
        <f7-list-item accordion-item :title="$t('energy.setup.review.technical')">
          <f7-accordion-content>
            <f7-block-title>{{ $t('energy.setup.review.changes') }}</f7-block-title>
            <f7-block-footer v-if="!changes.length && !serviceChanges.length" class="padding-horizontal">{{
              $t('energy.setup.review.nochanges')
            }}</f7-block-footer>
            <f7-list v-else media-list class="no-margin-top energy-changes">
              <f7-list-item
                v-for="change in changes"
                :key="'i:' + change.itemName"
                media-item
                :title="title(change.itemName)"
                :subtitle="change.itemName">
                <template #media
                  ><f7-icon :f7="resultIcon('item:' + change.itemName)" :color="resultColor('item:' + change.itemName)"
                /></template>
                <template #after>
                  <f7-chip
                    outline
                    class="energy-origin-chip"
                    :color="kindColor(change.kind)"
                    :text="$t('energy.setup.review.kind.' + change.kind)" />
                  <f7-chip
                    v-if="change.viaFile"
                    outline
                    class="energy-origin-chip"
                    color="orange"
                    :text="$t('energy.setup.review.infile')" />
                </template>
                <template #footer>
                  <div v-for="key in change.keys" :key="key.key" class="energy-key-line">{{ keyLine(key) }}</div>
                  <div v-if="change.valueChange" class="energy-key-line">{{ change.valueChange.from }} → {{ change.valueChange.to }}</div>
                  <div v-if="results['item:' + change.itemName]?.message" class="energy-key-line text-color-red">
                    {{ results['item:' + change.itemName].message }}
                  </div>
                </template>
              </f7-list-item>
              <f7-list-item
                v-for="change in serviceChanges"
                :key="'s:' + change.serviceId"
                media-item
                :title="serviceTitle(change.serviceId)"
                :subtitle="change.serviceId">
                <template #media
                  ><f7-icon :f7="resultIcon('service:' + change.serviceId)" :color="resultColor('service:' + change.serviceId)"
                /></template>
                <template #after>
                  <f7-chip
                    v-if="services[change.serviceId]?.fileManaged"
                    outline
                    class="energy-origin-chip"
                    color="orange"
                    :text="$t('energy.setup.review.infile')" />
                </template>
                <template #footer>
                  <div v-for="key in change.keys" :key="key.key" class="energy-key-line">{{ keyLine(key) }}</div>
                  <div v-if="results['service:' + change.serviceId]?.message" class="energy-key-line text-color-red">
                    {{ results['service:' + change.serviceId].message }}
                  </div>
                </template>
              </f7-list-item>
            </f7-list>

            <template v-if="fileEntries.length || fileCfg.length || showFiles">
              <f7-block-title>{{ $t('energy.setup.review.file.title') }}</f7-block-title>
              <f7-block-footer class="padding-horizontal margin-bottom">{{
                showFiles ? $t('energy.setup.review.file.all') : $t('energy.setup.review.file.hint')
              }}</f7-block-footer>
              <div class="padding-horizontal">
                <energy-snippet v-if="itemsText" :title="$t('energy.setup.review.file.items')" :text="itemsText" />
                <energy-snippet v-if="cfgText" :title="$t('energy.setup.review.file.cfg')" :text="cfgText" />
                <p v-for="name in removedInFile" :key="name" class="energy-remove-note">
                  {{ $t('energy.setup.review.file.remove', { item: name }) }}
                </p>
              </div>
            </template>

            <f7-list class="no-margin-top" strong-ios dividers-ios>
              <f7-list-item :title="$t('energy.setup.review.showfiles')" :footer="$t('energy.setup.review.showfiles.hint')">
                <template #after
                  ><f7-toggle
                    :checked="showFiles"
                    :aria-label="$t('energy.setup.review.showfiles')"
                    @toggle:change="(value) => (showFiles = value)"
                /></template>
              </f7-list-item>
            </f7-list>
          </f7-accordion-content>
        </f7-list-item>
      </f7-list>
    </f7-col>
  </f7-block>
</template>

<style lang="stylus">
.energy-setup-step
  .energy-summary-list
    margin 0 0 8px
    padding-left 20px
    li
      margin-bottom 4px
  .energy-summary-lead
    margin 8px 0 4px
    font-weight 600
  .energy-summary-trail
    margin 0 0 8px
    font-size 13px
    color var(--f7-list-item-footer-text-color)
  .energy-shadow-hint
    margin-bottom 0
    font-size 14px
    color var(--f7-list-item-footer-text-color)
  .energy-warning
    display flex
    gap 8px
    margin 10px var(--f7-block-padding-horizontal) 0
    padding 10px 12px
    border-radius 8px
    font-size 14px
    background unquote('rgba(var(--f7-color-orange-rgb), 0.14)')
    .icon
      flex none
      color var(--f7-color-orange)
  .energy-key-line
    font-size 12px
    font-family var(--f7-font-family-monospace, monospace)
    word-break break-word
  .energy-save-row
    margin 16px 0
    text-align center
  .energy-save-note
    margin 8px 0 0
    font-size 13px
  .energy-remove-note
    font-size 13px
</style>

<script>
import EnergySnippet from './energy-snippet.vue'

import { itemsFile, cfgLines, compactConfig } from '@/js/energy/energy-files'
import { ITEM_SINK, shadowOn as isShadowOn, withShadow } from '@/js/energy/energy-live'
import { desiredDeclarations, summaryLines, SERVICE_ENGINE, SETUP_SERVICES } from '@/js/energy/energy-setup'
import { siteSentences } from '@/js/energy/energy-setup-plain'

export default {
  name: 'EnergySetupReview',
  components: { EnergySnippet },
  props: {
    draft: { type: Object, required: true },
    items: { type: Array, required: true },
    originals: { type: Object, required: true },
    services: { type: Object, required: true },
    /** Item changes of the draft, each marked when a file defines the Item. */
    changes: { type: Array, required: true },
    serviceChanges: { type: Array, required: true },
    blockers: { type: Array, default: () => [] },
    goals: { type: Object, default: () => ({ save: true, protect: true }) },
    results: { type: Object, default: () => ({}) },
    saving: Boolean,
    saved: Boolean
  },
  emits: ['save'],
  data() {
    return { showFiles: false }
  },
  computed: {
    engine() {
      return this.services[SERVICE_ENGINE] || null
    },
    shadowOn() {
      return isShadowOn(this.engine?.desired ?? {})
    },
    // going live points the command target at the Items, when the site has none yet
    sinkSet() {
      return !!this.engine && this.engine.desired.actuationSink === ITEM_SINK && this.engine.original.actuationSink !== ITEM_SINK
    },
    hasDevices() {
      return this.draft.devices.length > 0
    },
    site() {
      return siteSentences(this.engine?.desired ?? {}, this.engine?.desired ?? {}, this.goals)
    },
    summary() {
      return summaryLines(this.draft, this.titles)
    },
    titles() {
      return Object.fromEntries(this.items.map((i) => [i.name, i.label || i.name]))
    },
    sources() {
      return this.summary.filter((l) => !l.key.startsWith('device.'))
    },
    steered() {
      return this.summary.filter((l) => l.key.startsWith('device.') && l.key !== 'device.handsOff')
    },
    watched() {
      return this.summary.filter((l) => l.key === 'device.handsOff')
    },
    resultList() {
      return Object.entries(this.results).map(([key, result]) => ({ key, ...result }))
    },
    failed() {
      return Object.values(this.results).some((r) => r.state === 'error')
    },
    writable() {
      return (
        this.changes.filter((c) => !c.viaFile).length + this.serviceChanges.filter((c) => !this.services[c.serviceId]?.fileManaged).length
      )
    },
    notWritable() {
      return this.changes.length + this.serviceChanges.length > this.writable
    },
    canSave() {
      return !this.saving && !this.blockers.length && this.writable > 0
    },
    // what has to be put into a file by hand: file-defined Items and file-managed services
    fileEntries() {
      const desired = desiredDeclarations(this.draft)
      const names = this.showFiles
        ? [...desired.keys()]
        : this.changes.filter((c) => c.viaFile && c.kind !== 'removed').map((c) => c.itemName)
      return names
        .filter((name) => desired.get(name))
        .sort()
        .map((name) => {
          const item = this.items.find((i) => i.name === name)
          const decl = desired.get(name)
          return { name, type: item?.type, label: item?.label, declaration: { value: decl.value, config: compactConfig(decl.config) } }
        })
    },
    removedInFile() {
      return this.changes.filter((c) => c.viaFile && c.kind === 'removed').map((c) => c.itemName)
    },
    fileCfg() {
      const ids = this.showFiles
        ? SETUP_SERVICES.filter((id) => this.services[id])
        : this.serviceChanges.filter((c) => this.services[c.serviceId]?.fileManaged).map((c) => c.serviceId)
      return ids.flatMap((id) => cfgLines(id, this.services[id].desired))
    },
    itemsText() {
      return this.fileEntries.length ? itemsFile(this.fileEntries) : ''
    },
    cfgText() {
      return this.fileCfg.join('\n')
    }
  },
  methods: {
    title(name) {
      return this.titles[name] || name
    },
    serviceTitle(id) {
      return this.services[id]?.label || id
    },
    setShadow(on) {
      const config = this.engine.desired
      const next = withShadow(config, on, this.engine.original)
      if (on && this.engine.original.shadow === undefined) delete next.shadow
      for (const key of ['shadow', 'actuationSink']) {
        if (next[key] === undefined) delete config[key]
        else config[key] = next[key]
      }
    },
    kindColor(kind) {
      return { added: 'green', changed: 'blue', removed: 'red' }[kind]
    },
    keyLine(change) {
      const show = (value) => (Array.isArray(value) ? value.join(',') : String(value))
      if (change.kind === 'added') return `+ ${change.key} = ${show(change.to)}`
      if (change.kind === 'removed') return `− ${change.key} (${show(change.from)})`
      return `~ ${change.key}: ${show(change.from)} → ${show(change.to)}`
    },
    resultIcon(key) {
      const state = this.results[key]?.state
      return (
        { running: 'hourglass', ok: 'checkmark_circle_fill', error: 'exclamationmark_octagon_fill', file: 'doc_text', pending: 'circle' }[
          state
        ] || 'circle'
      )
    },
    resultColor(key) {
      return { ok: 'green', error: 'red', file: 'orange' }[this.results[key]?.state] || 'gray'
    }
  }
}
</script>
