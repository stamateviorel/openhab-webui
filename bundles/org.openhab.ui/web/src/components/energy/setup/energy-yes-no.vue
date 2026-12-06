<template>
  <f7-segmented strong tag="div" class="energy-yes-no" role="radiogroup">
    <f7-button :active="modelValue === true" role="radio" :aria-checked="modelValue === true" @click="$emit('update:modelValue', true)">{{
      $t('energy.setup.yes')
    }}</f7-button>
    <f7-button
      :active="modelValue === false"
      role="radio"
      :aria-checked="modelValue === false"
      @click="$emit('update:modelValue', false)"
      >{{ $t('energy.setup.no') }}</f7-button
    >
  </f7-segmented>
</template>

<style lang="stylus">
.energy-yes-no
  max-width 280px
  margin 8px var(--f7-block-padding-horizontal)
</style>

<script>
export default {
  name: 'EnergyYesNo',
  props: { modelValue: { type: Boolean, default: null } },
  emits: ['update:modelValue']
}
</script>
