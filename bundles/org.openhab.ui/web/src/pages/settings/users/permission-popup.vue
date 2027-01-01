<template>
  <f7-popup class="permission-popup" v-model:opened="opened" @popup:open="onOpen">
    <f7-page>
      <f7-navbar :title="permission ? 'Edit Permission' : 'Add Permission'">
        <f7-nav-right>
          <f7-link @click="opened = false"> Cancel </f7-link>
          <f7-link :class="{ disabled: !isComplete }" @click="save()"> Done </f7-link>
        </f7-nav-right>
      </f7-navbar>

      <f7-block class="block-narrow">
        <f7-col>
          <f7-segmented strong class="margin-bottom">
            <f7-button
              v-for="{ type, plural } in RESOURCE_TYPES"
              :key="type"
              :active="resourceType === type"
              @click="setResourceType(type)">
              {{ plural }}
            </f7-button>
          </f7-segmented>

          <group-box title="Which">
            <f7-list>
              <f7-list-item
                v-for="{ kind, label } in selectorKinds(resourceType)"
                :key="kind"
                radio
                radio-icon="start"
                name="permission-selector"
                :title="label"
                :checked="selector.kind === kind"
                @change="selector = { kind, value: '' }" />
            </f7-list>
            <f7-list v-if="selector.kind === 'tag'" inline-labels no-hairlines-md>
              <f7-list-input
                label="Tag"
                type="text"
                placeholder="Required"
                :value="selector.value"
                @input="selector.value = $event.target.value.trim()" />
            </f7-list>
            <f7-list v-else-if="selector.kind !== 'all' && resourceType === 'ITEM'">
              <f7-list-group>
                <item-picker
                  :key="selector.kind"
                  :label="selector.kind === 'group' ? 'Group' : selector.kind === 'location' ? 'Location' : 'Item'"
                  :items
                  :filter-type="selector.kind === 'group' ? 'Group' : undefined"
                  :filter-semantic="selector.kind === 'location' ? 'Location' : undefined"
                  no-model-picker
                  :value="selector.value || undefined"
                  @input="selector.value = $event ?? ''" />
              </f7-list-group>
            </f7-list>
            <f7-list v-else-if="selector.kind !== 'all'">
              <f7-list-item v-if="!resources.length" title="There are none yet" />
              <f7-list-item
                v-for="resource in resources"
                :key="resource.name"
                radio
                name="permission-resource"
                :title="resource.label || resource.name"
                :footer="resource.label ? resource.name : undefined"
                :checked="selector.value === resource.name"
                @change="selector.value = resource.name" />
            </f7-list>
          </group-box>

          <group-box v-if="actions.length > 1" title="What">
            <f7-list>
              <f7-list-item
                v-for="option in actions"
                :key="option.action"
                radio
                radio-icon="start"
                name="permission-action"
                :title="option.label"
                :checked="action === option.action"
                @change="action = option.action" />
            </f7-list>
          </group-box>
        </f7-col>
      </f7-block>
    </f7-page>
  </f7-popup>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

import ItemPicker from '@/components/config/controls/item-picker.vue'

import type { EnrichedItem, Permission } from '@/api'
import { ACTIONS, formatSelector, parseSelector, RESOURCE_TYPES, type ResourceType, type Selector, selectorKinds } from './permissions'

interface Resource {
  name: string
  label?: string
}

// --- Defines ---
const props = defineProps<{
  /** the permission to edit, or none to add one */
  permission?: Permission
  items: EnrichedItem[]
  pages: Resource[]
  sitemaps: Resource[]
}>()

const emit = defineEmits<{
  save: [permission: Permission]
}>()

const opened = defineModel<boolean>('opened', { required: true })

// --- State ---
const resourceType = ref<ResourceType>('ITEM')
const selector = ref<Selector>({ kind: 'all', value: '' })
const action = ref<string>('READ')

// --- Computed ---
const resources = computed(() => (resourceType.value === 'PAGE' ? props.pages : props.sitemaps))
const actions = computed(() => {
  const offered = ACTIONS[resourceType.value]
  // keep an action that is not offered, as long as it is not changed
  return offered.some((a) => a.action === action.value) ? offered : [...offered, { action: action.value, label: action.value }]
})
const isComplete = computed(() => selector.value.kind === 'all' || selector.value.value !== '')

// --- Methods ---
function onOpen() {
  resourceType.value = props.permission?.resourceType ?? 'ITEM'
  // the default does not allow anything by accident
  selector.value = (props.permission && parseSelector(props.permission.selector)) ?? { kind: 'id', value: '' }
  action.value = props.permission?.action ?? 'READ'
}

function setResourceType(type: ResourceType) {
  if (type === resourceType.value) return
  resourceType.value = type
  selector.value = { kind: 'id', value: '' }
  action.value = 'READ'
}

function save() {
  if (!isComplete.value) return
  emit('save', { resourceType: resourceType.value, selector: formatSelector(selector.value), action: action.value })
  opened.value = false
}
</script>
