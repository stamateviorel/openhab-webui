<template>
  <energy-wizard-sheet
    :title="$t('energy.setup.wizard.device')"
    :steps="['kind', 'item', 'order', 'mode', 'summary']"
    :initial-step="preset?.item ? 'item' : null"
    :loading="loading"
    :can-next="canNext"
    :can-save="!!decl"
    :sentences="sentences"
    :saving="saving"
    :done="done"
    :error="error"
    @save="save"
    @close="$emit('close')">
    <template #default="{ step }">
      <f7-block v-if="step === 'kind'" class="block-narrow">
        <f7-col>
          <f7-block-title>{{ $t('energy.setup.wizard.device.kind') }}</f7-block-title>
          <f7-block-footer class="padding-horizontal">{{ $t('energy.setup.wizard.device.kind.hint') }}</f7-block-footer>
          <div class="energy-wizard-kinds">
            <button v-for="k in kinds" :key="k.value" type="button" :class="{ selected: kind === k.value }" @click="kind = k.value">
              <f7-icon :f7="k.icon" />
              <span>{{ $t('energy.setup.kind.' + k.value) }}</span>
            </button>
          </div>
        </f7-col>
      </f7-block>

      <f7-block v-else-if="step === 'item'" class="block-narrow energy-setup-step">
        <f7-col>
          <f7-block-title>{{ $t('energy.setup.devices.pick.' + kind) }}</f7-block-title>
          <f7-block-footer class="padding-horizontal">{{ $t('energy.setup.wizard.device.item.hint') }}</f7-block-footer>
          <energy-item-select
            :model-value="itemName"
            :items="items"
            role="any"
            :exclude="exclude"
            :label="$t('energy.setup.wizard.device.item')"
            @update:model-value="pickItem" />
          <template v-if="decl">
            <energy-item-select
              :model-value="decl.config.measure"
              :items="items"
              role="measure"
              :exclude="exclude"
              :label="$t('energy.setup.device.measure')"
              @update:model-value="(value) => setKey('measure', value || '')" />
            <f7-block-footer class="padding-horizontal">{{ $t('energy.setup.device.measure.hint') }}</f7-block-footer>
            <f7-block-footer v-if="profile === 'controllable' && kind === 'charger' && prefilled" class="padding-horizontal">{{
              $t('energy.setup.wizard.device.charger.range')
            }}</f7-block-footer>
            <energy-config-fields v-if="fields.length" :parameters="fields" :configuration="decl.config" />
            <energy-device-questions
              v-if="profile === 'controllable' && !watchedOnly"
              :config="decl.config"
              :items="items"
              :exclude="exclude"
              :kind="kind"
              fuse-limited />
            <f7-list v-if="issues.errors.length" class="energy-issues">
              <f7-list-item v-for="message in issues.errors" :key="message" class="text-color-red" :title="message" />
            </f7-list>
          </template>
        </f7-col>
      </f7-block>

      <f7-block v-else-if="step === 'order'" class="block-narrow">
        <f7-col>
          <f7-block-title>{{ $t('energy.setup.wizard.device.order') }}</f7-block-title>
          <f7-block-footer class="padding-horizontal">{{ $t('energy.setup.wizard.device.order.hint') }}</f7-block-footer>
          <f7-list media-list class="no-margin-top">
            <f7-list-item
              v-for="row in rows"
              :key="row.id"
              :title="row.label"
              :subtitle="row.isNew ? $t('energy.setup.wizard.device.new') : undefined"
              :class="{ 'energy-new-row': row.isNew }">
              <template #after>
                <template v-if="row.isNew">
                  <f7-button
                    small
                    round
                    icon-f7="arrow_up"
                    :disabled="position === 0"
                    :aria-label="$t('energy.setup.devices.up', { device: row.label })"
                    @click="position--" />
                  <f7-button
                    small
                    round
                    icon-f7="arrow_down"
                    :disabled="position >= existing.length"
                    :aria-label="$t('energy.setup.devices.down', { device: row.label })"
                    @click="position++" />
                </template>
              </template>
            </f7-list-item>
          </f7-list>
        </f7-col>
      </f7-block>

      <f7-block v-else class="block-narrow">
        <f7-col>
          <f7-block-title>{{ $t('energy.setup.wizard.device.mode') }}</f7-block-title>
          <f7-list class="no-margin-top" strong-ios dividers-ios>
            <f7-list-item
              v-for="m in ['watch', 'auto']"
              :key="m"
              radio
              radio-icon="start"
              name="energy-device-mode"
              :value="m"
              :checked="mode === m"
              :disabled="m === 'auto' && watchedOnly ? true : null"
              :title="$t('energy.setup.devices.' + (m === 'watch' ? 'watch' : 'auto'))"
              :footer="$t('energy.setup.wizard.device.mode.' + m)"
              @change="mode = m" />
          </f7-list>
        </f7-col>
      </f7-block>
    </template>
  </energy-wizard-sheet>
</template>

<style lang="stylus">
.energy-wizard-page
  .energy-wizard-kinds
    display grid
    grid-template-columns repeat(auto-fill, minmax(120px, 1fr))
    gap 8px
    padding 8px var(--f7-block-padding-horizontal)
    button
      display flex
      flex-direction column
      align-items center
      gap 6px
      padding 14px 8px
      font inherit
      font-size 14px
      color var(--f7-text-color)
      cursor pointer
      background var(--f7-list-item-bg-color, var(--f7-page-bg-color))
      border 2px solid var(--f7-list-item-border-color, var(--f7-list-border-color))
      border-radius var(--f7-card-border-radius, 10px)
      .icon
        font-size 28px
        color var(--f7-theme-color)
      &.selected
        border-color var(--f7-theme-color)
        background unquote('rgba(var(--f7-theme-color-rgb), 0.1)')
  .energy-new-row
    background unquote('rgba(var(--f7-theme-color-rgb), 0.1)')
</style>

<script>
import EnergyConfigFields from './energy-config-fields.vue'
import EnergyDeviceQuestions from './energy-device-questions.vue'
import EnergyItemSelect from './energy-item-select.vue'
import EnergyWizardSheet from './energy-wizard-sheet.vue'

import { energyParameters, profileOf } from '@/assets/definitions/metadata/energy.js'
import { validateEnergyMetadata } from '@/assets/definitions/metadata/energy-validation.js'
import { updateServiceSettings } from '@/js/energy/energy-api'
import { idList, shadowOn, withDeviceLive } from '@/js/energy/energy-live'
import { compactConfig } from '@/js/energy/energy-files'
import { SERVICE_ENGINE } from '@/js/energy/energy-setup'
import { CHARGER_MAX, CHARGER_MIN, DEVICE_KINDS, deviceForKind, deviceSentence, placeNewDevice } from '@/js/energy/energy-setup-plain'
import { loadSetupItems } from '@/js/energy/energy-wizard-data'

// the settings a person needs for each way of controlling a device
const FIELDS = {
  simple: ['ratedPower', 'onThreshold'],
  controllable: ['min', 'max'],
  batch: ['ratedPower', 'runtimeHours'],
  mode: ['modes']
}

export default {
  name: 'EnergyWizardDevice',
  components: { EnergyConfigFields, EnergyDeviceQuestions, EnergyItemSelect, EnergyWizardSheet },
  props: {
    /** An item (and its kind) to start from, for a device the page suggested. */
    preset: { type: Object, default: null },
    /** The devices of the site: participants of type consumer, served-first order. */
    consumers: { type: Array, default: () => [] }
  },
  emits: ['close', 'saved'],
  data() {
    return {
      loading: true,
      items: [],
      kinds: DEVICE_KINDS,
      kind: this.preset?.kind ?? 'charger',
      itemName: null,
      decl: null,
      position: this.consumers.length,
      mode: 'watch',
      saving: false,
      done: false,
      error: ''
    }
  },
  computed: {
    existing() {
      return [...this.consumers]
    },
    exclude() {
      const names = new Set(
        this.existing.flatMap((p) => [p.itemName, p.controlItemName, p.measureItemName, p.meterItemName].filter(Boolean))
      )
      for (const item of this.items) if (item.metadata?.energy) names.add(item.name)
      return [...names].filter((name) => name !== this.itemName)
    },
    profile() {
      return profileOf(this.decl?.config ?? {})
    },
    fields() {
      const keys = FIELDS[this.profile] ?? []
      return energyParameters('consumer', this.decl?.config ?? {}).filter((p) => keys.includes(p.name))
    },
    issues() {
      return this.decl ? validateEnergyMetadata('consumer', this.decl.config) : { errors: [], warnings: [] }
    },
    canNext() {
      return this.itemName ? this.issues.errors.length === 0 : true
    },
    watchedOnly() {
      return this.decl?.config.handsOff === true
    },
    label() {
      return this.title(this.itemName)
    },
    prefilled() {
      return this.decl?.config.min === CHARGER_MIN && this.decl?.config.max === CHARGER_MAX
    },
    rows() {
      const rows = this.existing.map((p) => ({ id: p.id, label: p.label || p.itemName, isNew: false }))
      rows.splice(this.position, 0, { id: '__new', label: this.label || this.$t('energy.setup.wizard.device.new'), isNew: true })
      return rows
    },
    sentences() {
      if (!this.decl) return []
      const said = deviceSentence(this.decl.config, true)
      const before = this.position === 0 ? null : this.existing[this.position - 1]
      return [
        this.$t('energy.setup.wizard.device.adds', { device: this.label }),
        this.$t('energy.setup.device.' + said.key, said.params),
        before
          ? this.$t('energy.setup.wizard.device.after', { device: before.label || before.itemName })
          : this.$t('energy.setup.wizard.device.first'),
        this.$t(this.mode === 'auto' && !this.watchedOnly ? 'energy.setup.wizard.device.auto' : 'energy.setup.wizard.device.watch')
      ]
    }
  },
  async created() {
    this.items = await loadSetupItems()
    if (this.preset?.item) this.pickItem(this.preset.item, this.preset.kind)
    this.loading = false
  },
  methods: {
    setKey(key, value) {
      if (value === '' || value === null || value === undefined) delete this.decl.config[key]
      else this.decl.config[key] = value
    },
    title(name) {
      return this.items.find((i) => i.name === name)?.label || name || ''
    },
    pickItem(name, kind) {
      this.itemName = name || null
      if (!name) {
        this.decl = null
        return
      }
      const item = this.items.find((i) => i.name === name) ?? { name }
      this.decl = deviceForKind(kind ?? this.kind, item)
      if (this.decl.config.handsOff === true) this.mode = 'watch'
    },
    async save() {
      this.saving = true
      this.error = ''
      try {
        const order = this.existing.map((p) => ({ id: p.itemName, priority: p.priority }))
        const numbers = placeNewDevice(order, this.itemName, this.position)
        const put = (name, value, config) =>
          this.$oh.api.put(`/rest/items/${encodeURIComponent(name)}/metadata/energy`, { value, config: compactConfig(config) })
        for (const [name, priority] of Object.entries(numbers)) {
          if (name === this.itemName) continue
          const meta = this.items.find((i) => i.name === name)?.metadata?.energy
          if (meta && meta.editable !== false) await put(name, meta.value, { ...(meta.config ?? {}), priority })
        }
        await put(this.itemName, 'consumer', { ...this.decl.config, priority: numbers[this.itemName] })
        const id = String(this.decl.config.id || this.itemName)
        const ids = [...this.existing.filter((p) => !p.handsOff).map((p) => p.id), id]
        const live = this.mode === 'auto' && !this.watchedOnly
        await updateServiceSettings('/rest/services/' + SERVICE_ENGINE + '/config', (current) => {
          if (live) return withDeviceLive(current, ids, id, true)
          // a device that starts as watch only on a live site is kept out of the switching
          return shadowOn(current) || idList(current.shadowedParticipants).includes(id) ? current : withDeviceLive(current, ids, id, false)
        })
        this.done = true
        this.$emit('saved')
      } catch (e) {
        this.error = String(e?.message || e)
      } finally {
        this.saving = false
      }
    }
  }
}
</script>
