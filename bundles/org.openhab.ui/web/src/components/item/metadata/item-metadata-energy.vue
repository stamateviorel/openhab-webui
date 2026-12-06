<template>
  <div>
    <group-box :title="$t('energy.metadata.title')" :description="$t('energy.metadata.description')">
      <f7-list>
        <f7-list-item
          v-for="k in kinds"
          :key="k.value"
          radio
          name="energy-kind"
          :title="k.label"
          :footer="k.description"
          :checked="kind === k.value ? true : null"
          :disabled="!editable ? true : null"
          @click="selectKind(k.value)" />
      </f7-list>
      <f7-block-footer v-if="kind" class="param-description padding-left padding-right">
        <small v-if="kind === 'provider'">
          {{ $t('energy.metadata.provider.hint') }}
        </small>
        <small v-else>
          {{ $t('energy.metadata.consumer.hint') }}
        </small>
      </f7-block-footer>
    </group-box>

    <group-box
      v-if="kind"
      :title="kind === 'provider' ? $t('energy.metadata.role') : $t('energy.metadata.profile')"
      :description="cardsDescription">
      <energy-card-select :cards="cards" :model-value="chosen" :disabled="!editable" @update:model-value="selectCard" />
    </group-box>

    <template v-if="kind">
      <f7-block-footer v-for="key in unknown" :key="key" class="padding-left padding-right energy-unknown-key">
        {{ $t('energy.metadata.unknownKey', { key }) }}
      </f7-block-footer>
      <config-sheet
        :parameterGroups="visibleGroups"
        :parameters="visibleParameters"
        :configuration="metadata.config"
        :read-only="!editable"
        :title="$t('settings.energy.title')" />
      <group-box v-if="issues.errors.length" :title="$t('energy.metadata.problems')" :description="$t('energy.metadata.problems.text')">
        <f7-list>
          <f7-list-item v-for="message in issues.errors" :key="message" class="text-color-red" :title="message" />
        </f7-list>
      </group-box>
      <group-box v-if="issues.warnings.length" :title="$t('energy.metadata.notes')" :description="$t('energy.metadata.notes.text')">
        <f7-list>
          <f7-list-item v-for="message in issues.warnings" :key="message" class="text-color-orange" :title="message" />
        </f7-list>
      </group-box>
    </template>
  </div>
</template>

<script>
import ConfigSheet from '@/components/config/config-sheet.vue'
import EnergyCardSelect from '@/components/energy/energy-card-select.vue'
import ItemMetadataMixin from '@/components/item/metadata/item-metadata-mixin'

import {
  KINDS,
  PROFILE_CARDS,
  ROLE_CARDS,
  parameterGroups,
  roleOf,
  energyParameters,
  kindOf,
  profileOf,
  staleKeys,
  unknownKeys
} from '@/assets/definitions/metadata/energy.js'
import { validateEnergyMetadata } from '@/assets/definitions/metadata/energy-validation.js'

export default {
  props: {
    itemName: String,
    metadata: Object
  },
  mixins: [ItemMetadataMixin],
  components: {
    ConfigSheet,
    EnergyCardSelect
  },
  data() {
    return {
      kinds: KINDS,
      parameterGroups
    }
  },
  computed: {
    kind() {
      return kindOf(this.metadata.value)
    },
    profile() {
      return profileOf(this.metadata.config)
    },
    cards() {
      return this.kind === 'provider' ? ROLE_CARDS : PROFILE_CARDS
    },
    role() {
      return roleOf(this.metadata.config)
    },
    chosen() {
      return this.kind === 'provider' ? roleOf(this.metadata.config) : this.profile
    },
    cardsDescription() {
      return this.kind === 'provider' ? this.$t('energy.metadata.role.hint') : this.$t('energy.metadata.profile.hint')
    },
    // the cards replace the role and profile selectors of the sheet
    visibleParameters() {
      return this.parameters.filter((p) => p.name !== 'role' && p.name !== 'profile')
    },
    visibleGroups() {
      return this.parameterGroups.filter((g) => g.name !== 'role' && this.visibleParameters.some((p) => p.groupName === g.name))
    },
    parameters() {
      return energyParameters(this.metadata.value, this.metadata.config)
    },
    // keys the definitions do not know are kept as they are: they may come from a newer core
    unknown() {
      return unknownKeys(this.metadata.value, this.metadata.config)
    },
    issues() {
      return validateEnergyMetadata(this.metadata.value, this.metadata.config)
    }
  },
  watch: {
    profile() {
      this.dropStaleKeys()
    },
    role() {
      this.dropStaleKeys()
    }
  },
  methods: {
    selectKind(kind) {
      if (!this.editable || kind === this.kind) return
      this.metadata.value = kind
      this.dropStaleKeys()
    },
    selectCard(value) {
      if (!this.editable) return
      this.metadata.config[this.kind === 'provider' ? 'role' : 'profile'] = value
    },
    dropStaleKeys() {
      if (!this.editable) return
      staleKeys(this.metadata.value, this.metadata.config).forEach((key) => delete this.metadata.config[key])
    }
  }
}
</script>
