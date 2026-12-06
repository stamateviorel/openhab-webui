<template>
  <f7-block class="block-narrow energy-setup-step">
    <f7-col>
      <f7-block-title>{{ $t('energy.setup.devices.title') }}</f7-block-title>
      <f7-block-footer class="padding-horizontal">{{ $t('energy.setup.devices.intro') }}</f7-block-footer>

      <template v-if="draft.devices.length">
        <f7-block-footer v-if="draft.devices.length > 1" class="padding-horizontal energy-order-hint">
          <f7-icon f7="arrow_up_arrow_down" size="14" />
          {{ $t('energy.setup.devices.order') }}
        </f7-block-footer>
        <f7-list media-list sortable sortable-enabled class="energy-device-list" @sortable:sort="onSort">
          <f7-list-item
            v-for="(slot, index) in draft.devices"
            :key="slot.item"
            media-item
            link="#"
            :title="title(slot.item)"
            :subtitle="sentence(slot)"
            @click="edit(index)">
            <template #media>
              <f7-icon :f7="deviceIcon(profileOf(slot.decl.config))" class="energy-device-icon" />
            </template>
            <template #after>
              <f7-chip
                v-if="isHandsOff(slot)"
                class="energy-origin-chip"
                outline
                color="orange"
                :text="$t('energy.setup.device.watchedChip')" />
              <f7-icon v-if="problems(slot).length" f7="exclamationmark_triangle_fill" color="red" size="18" />
              <f7-button
                small
                round
                icon-f7="arrow_up"
                :disabled="index === 0"
                :aria-label="$t('energy.dashboard.edit.up') + ': ' + title(slot.item)"
                @click.stop="move(index, -1)" />
              <f7-button
                small
                round
                icon-f7="arrow_down"
                :disabled="index === draft.devices.length - 1"
                :aria-label="$t('energy.dashboard.edit.down') + ': ' + title(slot.item)"
                @click.stop="move(index, 1)" />
            </template>
          </f7-list-item>
        </f7-list>
      </template>
      <f7-block-footer v-else class="padding-horizontal">{{ $t('energy.setup.devices.empty') }}</f7-block-footer>

      <f7-block-title medium class="energy-kind-title">{{ $t('energy.setup.devices.add') }}</f7-block-title>
      <div class="energy-kind-cards">
        <button
          v-for="kind in kinds"
          :key="kind.value"
          type="button"
          class="energy-kind-card"
          :class="{ selected: addKind === kind.value }"
          @click="addKind = addKind === kind.value ? null : kind.value">
          <f7-icon :f7="kind.icon" />
          <span>{{ $t('energy.setup.kind.' + kind.value) }}</span>
        </button>
      </div>
      <energy-item-select
        v-if="addKind"
        :key="addKind + draft.devices.length"
        :model-value="null"
        :items="items"
        role="any"
        :exclude="exclude"
        :label="$t('energy.setup.devices.pick.' + addKind)"
        @update:model-value="addByName" />

      <template v-if="candidates.length">
        <f7-block-title>{{ $t('energy.setup.devices.suggested') }}</f7-block-title>
        <f7-list media-list class="no-margin-top">
          <f7-list-item
            v-for="c in candidates"
            :key="c.item.name"
            media-item
            link="#"
            :title="c.item.label || c.item.name"
            :subtitle="c.item.name"
            :footer="c.reasons.map((reason) => $t('energy.reason.' + reason)).join(', ')"
            @click="add(c.item.name, guessKind(c.item))">
            <template #media><f7-icon f7="plus_circle_fill" color="green" /></template>
          </f7-list-item>
        </f7-list>
      </template>
    </f7-col>

    <f7-popup v-model:opened="editorOpen" class="energy-device-popup" @popup:closed="editing = -1">
      <f7-page v-if="current">
        <f7-navbar :title="title(current.item)">
          <f7-nav-right>
            <f7-link @click="editorOpen = false">{{ $t('energy.setup.device.done') }}</f7-link>
          </f7-nav-right>
        </f7-navbar>
        <f7-block class="block-narrow">
          <f7-col>
            <f7-card class="no-margin-horizontal energy-device-says">
              <f7-card-content>{{ sentence(current) }}</f7-card-content>
            </f7-card>

            <energy-item-select
              :model-value="config.measure"
              :items="items"
              role="measure"
              :exclude="measureExclude"
              :label="$t('energy.setup.device.measure')"
              @update:model-value="(value) => setSlotKey(current, 'measure', value || '')" />
            <f7-block-footer class="padding-horizontal">{{ $t('energy.setup.device.measure.hint') }}</f7-block-footer>

            <f7-block-title>{{ $t('energy.setup.device.fields') }}</f7-block-title>
            <energy-config-fields :parameters="fieldParameters" :configuration="config" :f7router="f7router" />

            <template v-if="profile === 'controllable'">
              <f7-block-title>{{ $t('energy.setup.device.belowMinimum') }}</f7-block-title>
              <f7-list class="no-margin-top energy-below-minimum">
                <f7-list-item
                  v-for="option in belowMinimumOptions"
                  :key="option"
                  radio
                  radio-icon="start"
                  name="belowMinimum"
                  :value="option"
                  :checked="belowMinimum === option"
                  :title="$t('energy.setup.device.belowMinimum.' + option)"
                  :footer="$t('energy.setup.device.belowMinimum.' + option + '.hint')"
                  @change="setBelowMinimum(option)" />
              </f7-list>
            </template>

            <f7-list accordion-list class="energy-setup-more">
              <f7-list-item accordion-item :title="$t('energy.setup.advanced')">
                <f7-accordion-content>
                  <f7-block-footer class="padding-horizontal margin-top">
                    {{ $t('energy.setup.device.item', { item: current.item }) }}
                  </f7-block-footer>
                  <f7-block-title>{{ $t('energy.setup.device.profile') }}</f7-block-title>
                  <energy-card-select :cards="profileCards" :model-value="profile" @update:model-value="setProfile" />
                  <energy-meter-select
                    :model-value="config.meter"
                    :items="items"
                    :exclude="measureExclude"
                    :label="$t('energy.setup.meter.device')"
                    @update:model-value="(value) => setSlotKey(current, 'meter', value)" />
                </f7-accordion-content>
              </f7-list-item>
            </f7-list>

            <f7-list v-if="issues.errors.length" class="energy-issues">
              <f7-list-item v-for="message in issues.errors" :key="message" class="text-color-red" :title="message" />
            </f7-list>
            <f7-list v-if="issues.warnings.length" class="energy-issues">
              <f7-list-item v-for="message in issues.warnings" :key="message" class="text-color-orange" :title="message" />
            </f7-list>
            <f7-block-footer v-if="viaFile" class="padding-horizontal">{{ $t('energy.setup.device.file') }}</f7-block-footer>
            <f7-list class="no-margin-top">
              <f7-list-button color="red" :title="$t('energy.setup.device.remove')" @click="remove" />
            </f7-list>
          </f7-col>
        </f7-block>
      </f7-page>
    </f7-popup>
  </f7-block>
</template>

<style lang="stylus">
.energy-setup-step
  .energy-device-icon
    font-size 24px
    color var(--f7-theme-color)
  .energy-kind-title
    margin-top 24px
  .energy-kind-cards
    display grid
    grid-template-columns repeat(auto-fill, minmax(120px, 1fr))
    gap 8px
    padding 4px var(--f7-block-padding-horizontal) 12px
  .energy-kind-card
    display flex
    flex-direction column
    align-items center
    gap 6px
    padding 14px 8px
    font inherit
    font-size 14px
    text-align center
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
  .energy-device-says
    border-left 4px solid var(--f7-theme-color)
  .energy-order-hint
    display flex
    align-items center
    gap 6px
  .energy-origin-chip
    height 20px
    font-size 11px
  .energy-issues
    margin-top 8px
</style>

<script>
import EnergyCardSelect from '../energy-card-select.vue'
import EnergyConfigFields from './energy-config-fields.vue'
import EnergyItemSelect from './energy-item-select.vue'
import EnergyMeterSelect from './energy-meter-select.vue'

import { BELOW_MINIMUM, PROFILE_CARDS, energyParameters, profileOf, staleKeys } from '@/assets/definitions/metadata/energy.js'
import { validateEnergyMetadata } from '@/assets/definitions/metadata/energy-validation.js'
import { suggestCandidates } from '@/js/energy/energy-candidates'
import { setSlotKey, slotFor, usedItems } from '@/js/energy/energy-setup'
import { DEVICE_KINDS, deviceForKind, deviceIcon, deviceSentence, guessKind } from '@/js/energy/energy-setup-plain'
import { moveElement } from '@/js/energy/energy-priorities'

// the settings a person needs for each profile; the other keys stay as they are
const KEY_FIELDS = {
  simple: ['ratedPower', 'onThreshold', 'handsOff'],
  controllable: ['min', 'max', 'phases', 'handsOff'],
  batch: ['ratedPower', 'runtimeHours', 'demandKwh', 'deadlineHour', 'handsOff'],
  mode: ['modes', 'modeDraws', 'handsOff']
}

export default {
  name: 'EnergySetupDevices',
  components: { EnergyCardSelect, EnergyConfigFields, EnergyItemSelect, EnergyMeterSelect },
  props: {
    draft: { type: Object, required: true },
    items: { type: Array, required: true },
    originals: { type: Object, required: true },
    participants: { type: Array, default: () => [] },
    fuseLimited: Boolean,
    f7router: Object
  },
  data() {
    return {
      editing: -1,
      editorOpen: false,
      addKind: null,
      kinds: DEVICE_KINDS,
      profileCards: PROFILE_CARDS,
      belowMinimumOptions: BELOW_MINIMUM.map((o) => o.value)
    }
  },
  computed: {
    current() {
      return this.draft.devices[this.editing] ?? null
    },
    config() {
      return this.current?.decl.config ?? {}
    },
    profile() {
      return profileOf(this.config)
    },
    belowMinimum() {
      return String(this.config.belowMinimum ?? 'stop')
        .trim()
        .toLowerCase() === 'hold'
        ? 'hold'
        : 'stop'
    },
    fieldParameters() {
      const names = KEY_FIELDS[this.profile] ?? []
      return energyParameters('consumer', this.config).filter((p) => names.includes(p.name))
    },
    issues() {
      return this.current ? validateEnergyMetadata('consumer', this.config) : { errors: [], warnings: [] }
    },
    viaFile() {
      return this.current ? this.originals.get(this.current.item)?.editable === false : false
    },
    exclude() {
      return [...usedItems(this.draft)]
    },
    measureExclude() {
      return [...usedItems(this.draft)].filter((name) => name !== this.config.measure && name !== this.current?.item)
    },
    candidates() {
      const used = usedItems(this.draft)
      const known = this.participants
        .flatMap((p) => [p.itemName, p.controlItemName, p.measureItemName, p.socItemName, p.meterItemName, p.returnMeterItemName])
        .filter(Boolean)
      const skip = new Set([...used, ...known])
      return suggestCandidates(this.items, [], 40)
        .filter((c) => !skip.has(c.item.name))
        .slice(0, 12)
    }
  },
  methods: {
    setSlotKey,
    title(name) {
      return this.items.find((i) => i.name === name)?.label || name
    },
    profileOf,
    deviceIcon,
    guessKind,
    sentence(slot) {
      const { key, params } = deviceSentence(slot.decl.config, this.fuseLimited)
      return this.$t('energy.setup.device.' + key, params)
    },
    isHandsOff(slot) {
      return slot.decl.config.handsOff === true || String(slot.decl.config.handsOff).toLowerCase() === 'true'
    },
    problems(slot) {
      return validateEnergyMetadata('consumer', slot.decl.config).errors
    },
    onSort(event) {
      this.draft.devices = moveElement(this.draft.devices, event.from, event.to)
      this.draft.reordered = true
    },
    move(index, delta) {
      const to = index + delta
      if (to < 0 || to >= this.draft.devices.length) return
      this.draft.devices = moveElement(this.draft.devices, index, to)
      this.draft.reordered = true
    },
    edit(index) {
      this.editing = index
      this.editorOpen = true
    },
    addByName(name) {
      if (name) this.add(name, this.addKind ?? 'other')
    },
    add(name, kind) {
      const item = this.items.find((i) => i.name === name)
      const slot = this.originals.has(name)
        ? slotFor(name, this.originals, 'consumer')
        : { item: name, decl: deviceForKind(kind, item ?? { name }) }
      this.addKind = null
      this.draft.devices.push(slot)
      this.edit(this.draft.devices.length - 1)
    },
    setBelowMinimum(option) {
      // the default is not written: a declaration only names what differs
      setSlotKey(this.current, 'belowMinimum', option === 'hold' ? 'hold' : '')
    },
    setProfile(profile) {
      const decl = this.current.decl
      decl.config.profile = profile
      staleKeys(decl.value, decl.config).forEach((key) => delete decl.config[key])
    },
    remove() {
      const index = this.editing
      this.editorOpen = false
      this.editing = -1
      this.draft.devices.splice(index, 1)
    }
  }
}
</script>
