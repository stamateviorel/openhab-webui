<template>
  <div class="energy-config-fields">
    <config-parameter
      v-for="parameter in parameters"
      :key="parameter.name"
      :config-description="parameter"
      :value="configuration[parameter.name]"
      :parameters="parameters"
      :configuration="configuration"
      :read-only="readOnly"
      :f7router="f7router"
      @update="(value) => update(parameter, value)" />
  </div>
</template>

<style lang="stylus">
.energy-config-fields
  // Framework7 indents a list nested in a list; the field sits at the same left edge as the lists around it
  .config-parameter .list-group ul ul
    padding-left 0
</style>

<script>
import ConfigParameter from '@/components/config/config-parameter.vue'

export default {
  name: 'EnergyConfigFields',
  components: { ConfigParameter },
  props: {
    /** Parameter definitions, as the config description or the energy metadata definitions give them. */
    parameters: { type: Array, required: true },
    /** The configuration the fields edit in place. */
    configuration: { type: Object, required: true },
    readOnly: Boolean,
    f7router: Object
  },
  emits: ['change'],
  methods: {
    update(parameter, value) {
      const empty =
        value === '' ||
        value === undefined ||
        value === null ||
        (typeof value === 'number' && Number.isNaN(value)) ||
        (Array.isArray(value) && !value.length)
      if (empty) delete this.configuration[parameter.name]
      else this.configuration[parameter.name] = value
      this.$emit('change', parameter.name)
    }
  }
}
</script>
