<template>
  <f7-block class="block-narrow energy-setup-step">
    <f7-col>
      <f7-block-title>{{ $t('energy.setup.fuse.title') }}</f7-block-title>
      <f7-block-footer class="padding-horizontal">{{ $t('energy.setup.fuse.intro') }}</f7-block-footer>

      <f7-block-title medium class="energy-fuse-question">{{ $t('energy.setup.fuse.phases') }}</f7-block-title>
      <f7-segmented strong tag="div" class="energy-fuse-phases">
        <f7-button :active="phases === 1" @click="setPhases(1)">{{ $t('energy.setup.fuse.phases.one') }}</f7-button>
        <f7-button :active="phases === 3" @click="setPhases(3)">{{ $t('energy.setup.fuse.phases.three') }}</f7-button>
      </f7-segmented>

      <f7-block-title medium class="energy-fuse-question">{{ $t('energy.setup.fuse.amps') }}</f7-block-title>
      <div class="energy-fuse-amps">
        <f7-button v-for="a in FUSE_AMPS" :key="a" :fill="amps === a" :outline="amps !== a" @click="setAmps(a)">{{ a }} A</f7-button>
      </div>
      <f7-list strong-ios dividers-ios class="energy-fuse-other">
        <f7-list-input
          type="number"
          min="1"
          step="1"
          inputmode="numeric"
          :label="$t('energy.setup.fuse.other')"
          :value="otherAmps"
          :error-message="$t('energy.setup.fuse.other.invalid')"
          :error-message-force="otherAmps !== '' && !amps"
          clear-button
          @input="onOther($event.target.value)" />
      </f7-list>

      <f7-card v-if="result" class="no-margin-horizontal energy-fuse-result">
        <f7-card-content>
          <f7-icon f7="shield_lefthalf_fill" />
          <span>{{ $t('energy.setup.fuse.result', { fuse: result.fuse, power: result.power }) }}</span>
        </f7-card-content>
      </f7-card>
      <f7-block-footer v-else-if="custom" class="padding-horizontal">{{
        $t('energy.setup.fuse.custom', { power: customPower })
      }}</f7-block-footer>
      <f7-block-footer v-if="result && overrideText" class="padding-horizontal energy-fuse-override">
        <f7-icon f7="info_circle" size="14" />
        {{ overrideText }}
      </f7-block-footer>

      <f7-list accordion-list class="energy-setup-more">
        <f7-list-item accordion-item :title="$t('energy.setup.fuse.exact')">
          <f7-accordion-content>
            <f7-block-footer class="padding-horizontal margin-top">{{ $t('energy.setup.fuse.exact.hint') }}</f7-block-footer>
            <energy-config-fields :parameters="exactParameters" :configuration="engine.desired" :f7router="f7router" />
          </f7-accordion-content>
        </f7-list-item>
      </f7-list>
    </f7-col>
  </f7-block>
</template>

<style lang="stylus">
.energy-setup-step
  .energy-fuse-question
    margin-top 20px
    white-space normal
  .energy-fuse-phases
    max-width 280px
    margin 4px var(--f7-block-padding-horizontal)
  .energy-fuse-amps
    display flex
    flex-wrap wrap
    gap 8px
    padding 4px var(--f7-block-padding-horizontal)
    .button
      min-width 64px
  .energy-fuse-other
    margin-top 12px
  .energy-fuse-override
    .icon
      vertical-align -2px
  .energy-fuse-result
    border-left 4px solid var(--f7-theme-color)
    .card-content
      display flex
      align-items center
      gap 10px
      font-size 16px
    .icon
      flex none
      font-size 24px
      color var(--f7-theme-color)
</style>

<script>
import EnergyConfigFields from './energy-config-fields.vue'

import {
  applyFuse,
  FUSE_AMPS,
  fuseFromConfig,
  fuseLabel,
  fuseOverrides,
  fuseWatts,
  hadOwnBudget,
  kilowatts,
  voltageOf
} from '@/js/energy/energy-setup-plain'
import { SERVICE_ENGINE } from '@/js/energy/energy-setup'

export default {
  name: 'EnergySetupFuse',
  components: { EnergyConfigFields },
  props: {
    services: { type: Object, required: true },
    f7router: Object
  },
  data() {
    const fuse = fuseFromConfig(this.services[SERVICE_ENGINE]?.desired ?? {})
    return {
      FUSE_AMPS,
      phases: fuse.kind === 'fuse' ? fuse.phases : 3,
      amps: fuse.kind === 'fuse' ? fuse.amps : null,
      otherAmps: fuse.kind === 'fuse' && !FUSE_AMPS.includes(fuse.amps) ? String(fuse.amps) : ''
    }
  },
  computed: {
    engine() {
      return this.services[SERVICE_ENGINE]
    },
    state() {
      return fuseFromConfig(this.engine.desired)
    },
    // a limit the engine has that is not a fuse of the choices stays until a fuse is chosen
    custom() {
      return this.state.kind === 'custom'
    },
    customPower() {
      return this.state.kind === 'custom' && this.state.watts ? kilowatts(this.state.watts) : ''
    },
    result() {
      const state = this.state
      if (state.kind !== 'fuse') return null
      // the settings cannot always tell one phase from three when a total of the site's own stands beside the fuse
      const phases = this.amps === state.amps ? this.phases : state.phases
      return { fuse: fuseLabel(phases, state.amps), power: kilowatts(fuseWatts(phases, state.amps, voltageOf(this.engine.desired))) }
    },
    // a total set before the wizard is the site's own: the fuse is written beside it, never over it
    ownsBudget() {
      return !hadOwnBudget(this.engine.original ?? {})
    },
    overrideText() {
      const { budget, phaseBudgets } = fuseOverrides(this.engine.desired, this.ownsBudget)
      if (budget !== undefined && phaseBudgets)
        return this.$t('energy.setup.fuse.override.both', { power: kilowatts(budget), phases: phaseBudgets })
      if (budget !== undefined) return this.$t('energy.setup.fuse.override.budget', { power: kilowatts(budget) })
      if (phaseBudgets) return this.$t('energy.setup.fuse.override.phases', { phases: phaseBudgets })
      return ''
    },
    exactParameters() {
      return ['phaseCurrentLimit', 'budget', 'phaseBudgets', 'nominalVoltage']
        .map((name) => this.engine.parameters.find((p) => p.name === name))
        .filter(Boolean)
    }
  },
  methods: {
    setPhases(count) {
      this.phases = count
      this.write()
    },
    setAmps(value) {
      this.amps = value
      this.otherAmps = ''
      this.write()
    },
    onOther(text) {
      this.otherAmps = text
      const value = Number(text)
      this.amps = text !== '' && Number.isFinite(value) && value > 0 ? value : null
      this.write()
    },
    write() {
      if (this.amps) applyFuse(this.engine.desired, this.phases, this.amps, this.ownsBudget)
    }
  }
}
</script>
