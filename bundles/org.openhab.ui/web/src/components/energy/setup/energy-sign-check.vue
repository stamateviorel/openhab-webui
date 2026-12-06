<template>
  <div class="energy-sign-check">
    <p v-if="watts === null" class="energy-sign-live text-color-gray">
      <f7-icon f7="waveform_path_ecg" size="18" color="gray" />
      {{ $t('energy.setup.sign.nolive') }}
    </p>

    <template v-if="statement && answer === null">
      <p class="energy-sign-question">{{ statement }} {{ $t('energy.setup.sign.right') }}</p>
      <div class="energy-sign-answers">
        <f7-button fill @click="confirm">{{ $t('energy.setup.sign.yes') }}</f7-button>
        <f7-button outline @click="flip">{{ $t('energy.setup.sign.no') }}</f7-button>
      </div>
    </template>
    <template v-else-if="answer === null">
      <p v-if="watts !== null" class="energy-sign-live">
        <f7-icon f7="waveform_path_ecg" size="18" color="gray" />
        {{ $t('energy.setup.sign.live', { value: formatPower(watts) }) }}
      </p>
      <p class="energy-sign-question">{{ $t('energy.setup.sign.q.' + role) }}</p>
      <div class="energy-sign-answers">
        <f7-button v-for="a in answers" :key="a" outline @click="choose(a)">{{ $t('energy.setup.sign.a.' + a) }}</f7-button>
      </div>
    </template>
    <template v-else>
      <p v-if="reason" class="energy-sign-note text-color-orange">{{ $t('energy.setup.sign.reason.' + reason) }}</p>
      <p class="energy-sign-result" :class="{ 'is-flipped': invert }">
        <f7-icon :f7="invert ? 'arrow_up_arrow_down_circle_fill' : 'checkmark_circle_fill'" size="18" />
        {{ invert ? $t('energy.setup.sign.result.inverted') : $t('energy.setup.sign.result.ok') }}
        <f7-link :text="$t('energy.setup.sign.again')" class="energy-sign-again" @click="reset" />
      </p>
    </template>

    <f7-list class="no-margin-vertical energy-sign-manual">
      <f7-list-item :title="$t('energy.setup.sign.manual')" :footer="$t('energy.setup.sign.convention.' + role)">
        <template #after>
          <f7-toggle
            :checked="invert"
            :aria-label="$t('energy.setup.sign.manual')"
            @toggle:change="(value) => $emit('update:invert', value)" />
        </template>
      </f7-list-item>
    </f7-list>
  </div>
</template>

<style lang="stylus">
.energy-sign-check
  padding 0 16px 8px
  .energy-sign-live
    display flex
    align-items center
    gap 6px
    font-size 14px
  .energy-sign-answers
    display flex
    flex-wrap wrap
    gap 8px
    .button
      flex 1 1 150px
      height auto
      min-height 32px
      padding 4px 10px
      line-height 1.25
      white-space normal
  .energy-sign-question
    margin 10px 0 8px
    font-weight 600
  .energy-sign-note
    margin 8px 0 0
    font-size 13px
  .energy-sign-result
    display flex
    align-items center
    gap 6px
    margin 10px 0 4px
    font-size 14px
    color var(--f7-color-green)
    &.is-flipped
      color var(--f7-color-blue)
    &.is-suggested
      color var(--f7-list-item-footer-text-color)
  .energy-sign-again
    margin-left 6px
    font-size 13px
  .list
    margin-left -16px
    margin-right -16px
</style>

<script>
import { formatPower } from '@/js/energy/energy-format'
import { invertFor, SIGN_ANSWERS, suggestedAnswer } from '@/js/energy/energy-signs'

export default {
  name: 'EnergySignCheck',
  props: {
    role: { type: String, required: true },
    /** The live reading of the Item in watts, or null while it has none. */
    watts: { type: Number, default: null },
    invert: Boolean
  },
  emits: ['update:invert'],
  data() {
    return { answer: null, reason: null }
  },
  computed: {
    answers() {
      return SIGN_ANSWERS[this.role] ?? []
    },
    // what the reading says the Item is doing under the sign it has now; the person confirms or corrects it
    suggested() {
      return suggestedAnswer(this.role, this.watts, this.invert)
    },
    statement() {
      if (!this.suggested) return ''
      return this.$t('energy.setup.sign.says.' + this.suggested, { value: formatPower(Math.abs(this.watts)) })
    }
  },
  watch: {
    // another Item was chosen for this place, so the earlier answer says nothing about it
    role() {
      this.reset()
    }
  },
  methods: {
    formatPower,
    reset() {
      this.answer = null
      this.reason = null
    },
    confirm() {
      this.answer = this.suggested
    },
    flip() {
      this.answer = this.suggested
      this.$emit('update:invert', !this.invert)
    },
    choose(answer) {
      this.answer = answer
      const result = invertFor(answer, this.watts)
      this.reason = result.invert === null ? result.reason : null
      if (result.invert !== null) this.$emit('update:invert', result.invert)
    }
  }
}
</script>
