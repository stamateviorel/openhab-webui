<template>
  <f7-popup v-model:opened="open" class="energy-wizard-popup" @popup:closed="$emit('close')">
    <f7-page class="energy-wizard-page">
      <f7-navbar :title="title">
        <f7-nav-right>
          <f7-link popup-close>{{ $t('dialogs.close') }}</f7-link>
        </f7-nav-right>
      </f7-navbar>

      <f7-block v-if="loading" class="text-align-center"><f7-preloader /></f7-block>
      <template v-else>
        <div v-if="steps.length > 1" class="energy-wizard-progress">
          <span>{{ $t('energy.setup.step', { n: index + 1, total: steps.length }) }}</span>
          <f7-progressbar :progress="((index + 1) / steps.length) * 100" />
        </div>

        <slot v-if="step !== 'summary'" :step="step" />
        <f7-block v-else class="block-narrow">
          <f7-col>
            <f7-block-title>{{ $t('energy.setup.wizard.summary') }}</f7-block-title>
            <f7-card class="no-margin-horizontal">
              <f7-card-content>
                <ul class="energy-wizard-sentences">
                  <li v-for="line in sentences" :key="line">{{ line }}</li>
                </ul>
              </f7-card-content>
            </f7-card>
            <slot name="summary" />
            <p v-if="error" class="text-color-red">{{ error }}</p>
            <p v-if="done" class="text-color-green">{{ $t('energy.setup.review.saved') }}</p>
          </f7-col>
        </f7-block>
      </template>

      <f7-toolbar v-if="!loading" position="bottom" class="energy-wizard-nav">
        <f7-button :disabled="index === 0 || saving" :text="$t('energy.setup.back')" @click="index--" />
        <f7-button v-if="step !== 'summary'" fill :disabled="!canNext" :text="$t('energy.setup.next')" @click="index++" />
        <f7-button v-else-if="!done" fill :disabled="saving || !canSave" @click="$emit('save')">
          <f7-preloader v-if="saving" size="18" color="white" />
          <span v-else>{{ $t('energy.setup.review.save') }}</span>
        </f7-button>
        <f7-button v-else fill popup-close :text="$t('energy.setup.finish')" />
      </f7-toolbar>
    </f7-page>
  </f7-popup>
</template>

<style lang="stylus">
.energy-wizard-page
  .energy-wizard-progress
    padding 12px var(--f7-block-padding-horizontal) 0
    font-size 13px
    color var(--f7-list-item-footer-text-color)
    .progressbar
      margin-top 6px
  .energy-wizard-sentences
    margin 0
    padding-left 20px
    li
      margin-bottom 6px
  .energy-wizard-nav .toolbar-inner
    justify-content space-between
    gap 12px
    padding 0 var(--f7-block-padding-horizontal)
  .energy-wizard-nav .button
    min-width 96px
  .page-content
    padding-bottom calc(var(--f7-toolbar-height) + var(--f7-safe-area-bottom) + 24px)
</style>

<script>
export default {
  name: 'EnergyWizardSheet',
  props: {
    title: String,
    /** The step names in order; the last one is `summary`. */
    steps: { type: Array, required: true },
    initialStep: { type: String, default: null },
    loading: Boolean,
    canNext: { type: Boolean, default: true },
    canSave: { type: Boolean, default: true },
    sentences: { type: Array, default: () => [] },
    saving: Boolean,
    done: Boolean,
    error: String
  },
  emits: ['save', 'close'],
  data() {
    return { open: false, index: Math.max(0, this.steps.indexOf(this.initialStep)) }
  },
  mounted() {
    // opened after mounting, so the popup is moved out of the page and does not scroll with it
    this.$nextTick(() => (this.open = true))
  },
  computed: {
    step() {
      return this.steps[Math.min(this.index, this.steps.length - 1)]
    }
  }
}
</script>
