<template>
  <energy-wizard-sheet
    :title="$t('energy.setup.wizard.fuse')"
    :steps="['fuse', 'summary']"
    :loading="loading"
    :can-next="!enabled || state.kind === 'fuse'"
    :can-save="changed && !blocked"
    :sentences="sentences"
    :saving="saving"
    :done="done"
    :error="error"
    @save="save"
    @close="$emit('close')">
    <template #default>
      <f7-block class="block-narrow no-margin-bottom">
        <f7-col>
          <f7-list strong-ios dividers-ios class="no-margin-top">
            <f7-list-item :title="$t('energy.setup.wizard.fuse.use')" :footer="$t('energy.setup.wizard.fuse.use.hint')">
              <template #after
                ><f7-toggle :checked="enabled" :aria-label="$t('energy.setup.wizard.fuse.use')" @toggle:change="(v) => (enabled = v)"
              /></template>
            </f7-list-item>
          </f7-list>
        </f7-col>
      </f7-block>
      <energy-setup-fuse v-if="enabled" :services="services" :f7router="f7router" />
    </template>
    <template #summary>
      <f7-block-footer v-if="blocked" class="padding-horizontal">{{ $t('energy.setup.wizard.file') }}</f7-block-footer>
    </template>
  </energy-wizard-sheet>
</template>

<script>
import EnergySetupFuse from './energy-setup-fuse.vue'
import EnergyWizardSheet from './energy-wizard-sheet.vue'

import { SERVICE_ENGINE } from '@/js/energy/energy-setup'
import { clearFuse, fuseFromConfig, fuseLabel, kilowatts } from '@/js/energy/energy-setup-plain'
import { loadServiceStates, saveServiceStates, serviceChanges } from '@/js/energy/energy-wizard-data'

export default {
  name: 'EnergyWizardFuse',
  components: { EnergySetupFuse, EnergyWizardSheet },
  props: { f7router: Object },
  emits: ['close', 'saved'],
  data() {
    return { loading: true, services: {}, enabled: true, saving: false, done: false, error: '' }
  },
  computed: {
    engine() {
      return this.services[SERVICE_ENGINE]
    },
    state() {
      return fuseFromConfig(this.engine?.desired ?? {})
    },
    changed() {
      return serviceChanges(this.services).length > 0
    },
    blocked() {
      return !!this.engine?.fileManaged
    },
    sentences() {
      if (!this.enabled) return [this.$t('energy.setup.wizard.fuse.off')]
      const s = this.state
      if (s.kind === 'fuse') return [this.$t('energy.setup.review.fuse', { fuse: fuseLabel(s.phases, s.amps), power: kilowatts(s.watts) })]
      return [this.$t('energy.setup.wizard.fuse.off')]
    }
  },
  watch: {
    enabled(on) {
      if (!on && this.engine) clearFuse(this.engine.desired)
    }
  },
  async created() {
    this.services = await loadServiceStates([SERVICE_ENGINE])
    this.loading = false
  },
  methods: {
    async save() {
      this.saving = true
      this.error = ''
      try {
        await saveServiceStates(this.services)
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
