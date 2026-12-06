<template>
  <energy-wizard-sheet
    :title="$t('energy.setup.wizard.prices')"
    :steps="['prices', 'summary']"
    :loading="loading"
    :can-save="changed && !blocked"
    :sentences="sentences"
    :saving="saving"
    :done="done"
    :error="error"
    @save="save"
    @close="$emit('close')">
    <f7-block class="block-narrow energy-setup-step">
      <f7-col>
        <f7-block-footer class="padding-horizontal">{{ $t('energy.setup.wizard.prices.intro') }}</f7-block-footer>
        <energy-setup-prices :items="items" :services="services" />
      </f7-col>
    </f7-block>
    <template #summary>
      <f7-block-footer v-if="blocked" class="padding-horizontal">{{ $t('energy.setup.wizard.file') }}</f7-block-footer>
    </template>
  </energy-wizard-sheet>
</template>

<script>
import EnergySetupPrices from './energy-setup-prices.vue'
import EnergyWizardSheet from './energy-wizard-sheet.vue'

import { SERVICE_PRICE } from '@/js/energy/energy-setup'
import { priceSentences } from '@/js/energy/energy-setup-plain'
import { loadServiceStates, loadSetupItems, saveServiceStates, serviceChanges } from '@/js/energy/energy-wizard-data'

export default {
  name: 'EnergyWizardPrices',
  components: { EnergySetupPrices, EnergyWizardSheet },
  props: { f7router: Object },
  emits: ['close', 'saved'],
  data() {
    return { loading: true, services: {}, items: [], saving: false, done: false, error: '' }
  },
  computed: {
    changed() {
      return serviceChanges(this.services).length > 0
    },
    blocked() {
      return Object.values(this.services).some((s) => s.fileManaged)
    },
    sentences() {
      const titles = Object.fromEntries(this.items.map((i) => [i.name, i.label || i.name]))
      return priceSentences(this.services[SERVICE_PRICE]?.desired ?? {}, titles).map((line) =>
        this.$t('energy.setup.' + line.key, line.params)
      )
    }
  },
  async created() {
    const [services, items] = await Promise.all([loadServiceStates([SERVICE_PRICE]), loadSetupItems()])
    this.services = services
    this.items = items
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
