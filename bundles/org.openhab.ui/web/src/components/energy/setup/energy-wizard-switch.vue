<template>
  <energy-wizard-sheet
    :title="$t('energy.setup.wizard.switch')"
    :steps="['review', 'devices', 'summary']"
    :loading="loading"
    :can-next="true"
    :can-save="chosen.length > 0 && !fileManaged"
    :sentences="sentences"
    :saving="saving"
    :done="done"
    :error="error"
    @save="save"
    @close="$emit('close')">
    <template #default="{ step }">
      <f7-block v-if="step === 'review'" class="block-narrow">
        <f7-col>
          <f7-block-title>{{ $t('energy.setup.wizard.switch.review') }}</f7-block-title>
          <f7-card v-if="would.length" class="no-margin-horizontal">
            <f7-card-content>
              <ul class="energy-wizard-sentences">
                <li v-for="line in would" :key="line">{{ line }}</li>
              </ul>
            </f7-card-content>
          </f7-card>
          <f7-block-footer v-else class="padding-horizontal">{{ $t('energy.setup.wizard.switch.nothing') }}</f7-block-footer>
          <f7-block-footer class="padding-horizontal">{{ $t('energy.setup.wizard.switch.note') }}</f7-block-footer>
        </f7-col>
      </f7-block>
      <f7-block v-else class="block-narrow">
        <f7-col>
          <f7-block-title>{{ $t('energy.setup.wizard.switch.which') }}</f7-block-title>
          <f7-block-footer class="padding-horizontal">{{ $t('energy.setup.wizard.switch.which.hint') }}</f7-block-footer>
          <f7-list strong-ios dividers-ios class="no-margin-top">
            <f7-list-item
              v-for="p in devices"
              :key="p.id"
              checkbox
              :title="p.label || p.itemName"
              :checked="ticked.includes(p.id)"
              @change="toggle(p.id)" />
          </f7-list>
          <f7-block-footer v-if="fileManaged" class="padding-horizontal">{{ $t('energy.setup.wizard.file') }}</f7-block-footer>
        </f7-col>
      </f7-block>
    </template>
  </energy-wizard-sheet>
</template>

<script>
import EnergyWizardSheet from './energy-wizard-sheet.vue'

import { getEnergyStatus, updateServiceSettings } from '@/js/energy/energy-api'
import { idList, withShadow } from '@/js/energy/energy-live'
import { SERVICE_ENGINE } from '@/js/energy/energy-setup'
import { wouldHaveDone } from '@/js/energy/energy-setup-plain'
import { loadServiceStates } from '@/js/energy/energy-wizard-data'

export default {
  name: 'EnergyWizardSwitch',
  components: { EnergyWizardSheet },
  props: {
    /** The devices of the site: participants of type consumer. */
    consumers: { type: Array, default: () => [] }
  },
  emits: ['close', 'saved'],
  data() {
    return { loading: true, decisions: [], fileManaged: false, ticked: [], saving: false, done: false, error: '' }
  },
  computed: {
    devices() {
      return this.consumers.filter((p) => !p.handsOff)
    },
    chosen() {
      return this.devices.filter((p) => this.ticked.includes(p.id))
    },
    would() {
      return wouldHaveDone(this.decisions, Date.now()).map((line) => this.$t('energy.setup.' + line.key, line.params))
    },
    sentences() {
      const names = (list) => list.map((p) => p.label || p.itemName).join(', ')
      const rest = this.devices.filter((p) => !this.ticked.includes(p.id))
      return [
        this.$t('energy.setup.wizard.switch.will', { devices: names(this.chosen) }),
        ...(rest.length ? [this.$t('energy.setup.wizard.switch.rest', { devices: names(rest) })] : [])
      ]
    }
  },
  async created() {
    const [status, services] = await Promise.all([getEnergyStatus(), loadServiceStates([SERVICE_ENGINE])])
    this.decisions = status?.lastDecisions ?? []
    this.fileManaged = !!services[SERVICE_ENGINE]?.fileManaged
    // one device at a time: the first, which is the one that gets spare power first
    this.ticked = this.devices.slice(0, 1).map((p) => p.id)
    this.loading = false
  },
  methods: {
    toggle(id) {
      this.ticked = this.ticked.includes(id) ? this.ticked.filter((x) => x !== id) : [...this.ticked, id]
    },
    async save() {
      this.saving = true
      this.error = ''
      try {
        const keep = this.devices.filter((p) => !this.ticked.includes(p.id)).map((p) => p.id)
        await updateServiceSettings('/rest/services/' + SERVICE_ENGINE + '/config', (current) => {
          const next = withShadow(current, false)
          const others = idList(current.shadowedParticipants).filter((id) => !this.devices.some((p) => p.id === id))
          const list = [...others, ...keep]
          if (list.length) next.shadowedParticipants = list
          else delete next.shadowedParticipants
          return next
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
