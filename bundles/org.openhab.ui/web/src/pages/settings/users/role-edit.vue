<template>
  <f7-page ref="roleEditPage" class="role-edit-page">
    <f7-navbar>
      <oh-nav-content
        :title="(createMode ? 'Add Role' : roleName) + dirtyIndicator"
        back-link="Users & Roles"
        back-link-url="/settings/users/"
        :editable="isEditable"
        :save-link="createMode ? 'Create' : `Save${$device.desktop ? ' (Ctrl-S)' : ''}`"
        @save="save()"
        :f7router />
    </f7-navbar>

    <f7-block v-if="ready && role" class="block-narrow">
      <f7-col>
        <access-control-hint :enabled="accessControlEnabled" />

        <group-box title="Role" :description="isEditable ? undefined : 'This role is built in and cannot be changed.'">
          <f7-list class="no-margin" inline-labels no-hairlines-md>
            <f7-list-input
              v-if="createMode"
              label="Name"
              type="text"
              placeholder="Required"
              info="Note: cannot be changed after the creation"
              validate
              :pattern="ROLE_NAME_PATTERN"
              error-message="A-Z, a-z, 0-9, _ and - only"
              :value="role.name"
              @input="role.name = $event.target.value" />
            <f7-list-input
              label="Description"
              type="text"
              :disabled="!isEditable"
              :value="role.description"
              @input="role.description = $event.target.value" />
          </f7-list>
        </group-box>

        <group-box title="Permissions" description="Everything that is not listed here stays hidden.">
          <f7-list media-list>
            <f7-list-item
              v-if="isAdministrator"
              media-item
              title="Everything"
              footer="Administrators can see, control and configure all." />
            <f7-list-item v-else-if="!role.permissions.length && !isEditable" media-item title="None" />
            <f7-list-item
              v-for="(permission, index) in role.permissions"
              :key="`${permission.resourceType} ${permission.selector} ${permission.action}`"
              media-item
              :link="isEditable"
              no-chevron
              :title="describeTarget(permission, labelOf)"
              :footer="describeAction(permission)"
              @click="isEditable && openPermission(index)">
              <template #media>
                <f7-icon :f7="ICONS[permission.resourceType]" color="gray" />
              </template>
              <template v-if="isEditable" #after>
                <f7-link
                  icon-f7="minus_circle_fill"
                  icon-color="red"
                  tooltip="Remove permission"
                  aria-label="Remove permission"
                  @click.stop="removePermission(index)" />
              </template>
            </f7-list-item>
            <f7-list-item v-if="isEditable" media-item link no-chevron subtitle="Add permission" @click="openPermission(-1)">
              <template #media>
                <f7-icon color="green" aurora="f7:plus_circle_fill" ios="f7:plus_circle_fill" md="material:control_point" />
              </template>
            </f7-list-item>
          </f7-list>
          <f7-block-footer v-if="isEditable" class="padding-horizontal padding-bottom">
            A page or sitemap only shows the Items that the role can see, so allow those as well.
          </f7-block-footer>
        </group-box>

        <f7-list v-if="!createMode && isEditable">
          <f7-list-button color="red" @click="remove()"> Delete Role </f7-list-button>
        </f7-list>
      </f7-col>
    </f7-block>

    <permission-popup
      v-if="isEditable"
      v-model:opened="popupOpened"
      :permission="editedIndex < 0 ? undefined : role?.permissions[editedIndex]"
      :items
      :pages
      :sitemaps
      @save="savePermission" />
  </f7-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { Router } from 'framework7'
import { f7 } from 'framework7-vue'
import { onKeyStroke } from '@vueuse/core'
import escape from 'lodash/escape'

import AccessControlHint from './access-control-hint.vue'
import PermissionPopup from './permission-popup.vue'

import * as api from '@/api'
import { showAlertDialog, showConfirmDialog, showToast } from '@/js/dialog-promises'
import { useComponentsStore } from '@/js/stores/useComponentsStore'
import { useDirty } from '@/pages/useDirty'
import { describeAction, describeTarget, type ResourceType, ROLE_NAME_PATTERN, withPermission } from './permissions'
import { getErrorReason, useAccessControl } from './useAccessControl'

const ICONS: Record<ResourceType, string> = { ITEM: 'square_on_circle', PAGE: 'tv', SITEMAP: 'menu' }

// --- Defines ---
const props = defineProps<{
  roleName?: string
  createMode?: boolean
  f7router: Router.Router
}>()

// --- Composables ---
const { dirty, dirtyIndicator, setupDirtyWatch } = useDirty('roleEditPage')
const { accessControlEnabled, loadAccessControl } = useAccessControl()

// --- State ---
const ready = ref<boolean>(false)
const saving = ref<boolean>(false)
const role = ref<api.Role | null>(null)
const items = ref<api.EnrichedItem[]>([])
const sitemaps = ref<{ name: string; label?: string }[]>([])
const popupOpened = ref<boolean>(false)
const editedIndex = ref<number>(-1)

// --- Computed ---
const isEditable = computed(() => role.value?.editable === true)
const isAdministrator = computed(() => !props.createMode && role.value?.name === 'administrator')
const pages = computed(() =>
  useComponentsStore()
    .pages()
    .map((page) => ({ name: page.uid, label: page.config?.label as string | undefined }))
)
const labels = computed(() => {
  const toMap = (resources: { name: string; label?: string }[]) => new Map(resources.map(({ name, label }) => [name, label]))
  return { ITEM: toMap(items.value), PAGE: toMap(pages.value), SITEMAP: toMap(sitemaps.value) }
})

// --- Watchers ---
setupDirtyWatch(role)

// --- Lifecycle hooks ---
onMounted(() => {
  void load()
})

onKeyStroke(['s', 'S'], (ev) => {
  if (!f7.device.desktop || !(ev.ctrlKey || ev.metaKey) || ev.altKey || ev.shiftKey) return
  ev.preventDefault()
  if (!popupOpened.value) void save()
})

// --- Methods ---
async function load() {
  void loadAccessControl()
  try {
    const [loadedRole, loadedItems, loadedSitemaps] = await Promise.all([
      props.createMode ? { name: '', description: '', permissions: [], editable: true } : api.getRoleByName({ name: props.roleName! }),
      api.getItems({ staticDataOnly: true, metadata: 'semantics' }),
      api.getSitemaps()
    ])
    items.value = loadedItems ?? []
    sitemaps.value = loadedSitemaps ?? []
    role.value = loadedRole ?? null
    ready.value = true
  } catch (error) {
    console.error('Failed to load role:', error)
    void showToast(`Failed to load role: ${await getErrorReason(error)}`)
  }
}

function labelOf(type: ResourceType, name: string): string | undefined {
  return labels.value[type].get(name)
}

function openPermission(index: number) {
  editedIndex.value = index
  popupOpened.value = true
}

function savePermission(permission: api.Permission) {
  if (role.value) role.value.permissions = withPermission(role.value.permissions, permission, editedIndex.value)
}

function removePermission(index: number) {
  role.value?.permissions.splice(index, 1)
}

async function save() {
  if (!role.value || !isEditable.value || saving.value) return
  const { name, description, permissions } = role.value
  if (props.createMode && !new RegExp(`^(?:${ROLE_NAME_PATTERN})$`).test(name)) {
    void showAlertDialog('Please give a name with only A-Z, a-z, 0-9, _ and -', 'Add Role')
    return
  }

  saving.value = true
  try {
    if (props.createMode && (await api.getRoles())?.some((existing) => existing.name === name)) {
      // saving would replace it
      void showAlertDialog('There already is a role with this name', 'Add Role')
      return
    }
    await api.putRole({ name, roleWritable: { name, description, permissions } })
    dirty.value = false
    void showToast(props.createMode ? 'Role created' : 'Role updated')
    if (props.createMode) props.f7router.back('/settings/users/', { force: true })
  } catch (error) {
    console.error('Failed to save role:', error)
    void showAlertDialog(await getErrorReason(error), 'Failed to save role')
  } finally {
    saving.value = false
  }
}

async function remove() {
  const name = props.roleName!
  if (!(await showConfirmDialog(`Are you sure you want to delete ${escape(name)}?`, 'Delete Role'))) return
  try {
    await api.deleteRole({ name })
    dirty.value = false
    void showToast('Role deleted')
    props.f7router.back('/settings/users/', { force: true })
  } catch (error) {
    console.error('Failed to delete role:', error)
    void showAlertDialog(await getErrorReason(error), 'Failed to delete role')
  }
}
</script>
