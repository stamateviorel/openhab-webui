<template>
  <f7-page ref="userEditPage">
    <f7-navbar>
      <oh-nav-content
        :title="(createMode ? 'Add User' : userId) + dirtyIndicator"
        back-link="Users & Roles"
        back-link-url="/settings/users/"
        :save-link="createMode ? 'Create' : `Save${$device.desktop ? ' (Ctrl-S)' : ''}`"
        @save="save()"
        :f7router />
    </f7-navbar>

    <f7-block v-if="ready && form" class="block-narrow">
      <f7-col>
        <access-control-hint :enabled="accessControlEnabled" />

        <group-box v-if="createMode" title="User">
          <f7-list class="no-margin" inline-labels no-hairlines-md>
            <f7-list-input
              label="Name"
              type="text"
              placeholder="Required"
              info="Note: cannot be changed after the creation"
              autocomplete="off"
              :value="form.name"
              @input="form.name = $event.target.value" />
          </f7-list>
        </group-box>

        <group-box title="Roles" description="The user gets what any of these roles allows.">
          <f7-list media-list>
            <f7-list-item
              v-for="role in roleOptions"
              :key="role.name"
              media-item
              checkbox
              :title="role.name"
              :footer="role.description"
              :checked="form.roles.includes(role.name)"
              @change="toggleRole(role.name, $event.target.checked)" />
          </f7-list>
        </group-box>

        <group-box
          :title="createMode ? 'Password' : 'Change Password'"
          :description="createMode ? undefined : 'Leave empty to keep the current password.'">
          <f7-list class="no-margin" inline-labels no-hairlines-md>
            <f7-list-input
              label="Password"
              type="password"
              autocomplete="new-password"
              :placeholder="createMode ? 'Required' : ''"
              :value="form.password"
              @input="form.password = $event.target.value" />
            <f7-list-input
              label="Repeat password"
              type="password"
              autocomplete="new-password"
              :value="form.repeatedPassword"
              @input="form.repeatedPassword = $event.target.value" />
          </f7-list>
        </group-box>

        <f7-list v-if="!createMode && !isOwnAccount">
          <f7-list-button color="red" @click="remove()"> Delete User </f7-list-button>
        </f7-list>
      </f7-col>
    </f7-block>
  </f7-page>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import type { Router } from 'framework7'
import { f7 } from 'framework7-vue'
import { onKeyStroke } from '@vueuse/core'
import escape from 'lodash/escape'

import AccessControlHint from './access-control-hint.vue'

import * as api from '@/api'
import { showAlertDialog, showConfirmDialog, showToast } from '@/js/dialog-promises'
import { useUserStore } from '@/js/stores/useUserStore'
import { useDirty } from '@/pages/useDirty'
import { getErrorReason, useAccessControl } from './useAccessControl'

interface UserForm {
  name: string
  roles: string[]
  password: string
  repeatedPassword: string
}

const ADMINISTRATOR = 'administrator'
const userStore = useUserStore()

// --- Defines ---
const props = defineProps<{
  userId?: string
  createMode?: boolean
  f7router: Router.Router
}>()

// --- Composables ---
const { dirty, dirtyIndicator, setupDirtyWatch } = useDirty('userEditPage')
const { accessControlEnabled, loadAccessControl } = useAccessControl()

// --- State ---
const ready = ref<boolean>(false)
const saving = ref<boolean>(false)
const roles = ref<api.Role[]>([])
const savedRoles = ref<string[]>([])
const form = ref<UserForm | null>(null)

// --- Computed ---
const isOwnAccount = computed(() => !props.createMode && props.userId === userStore.user?.name)

const roleOptions = computed(() => {
  // the user can have a role that is not defined, e.g. from an earlier setup
  const undefinedRoles = savedRoles.value
    .filter((name) => !roles.value.some((role) => role.name === name))
    .map((name) => ({ name, description: 'This role is not defined and allows nothing.' }))
  return [...roles.value.map(({ name, description }) => ({ name, description })), ...undefinedRoles]
})

// --- Watchers ---
setupDirtyWatch(form)

// --- Lifecycle hooks ---
onMounted(() => {
  void load()
})

onKeyStroke(['s', 'S'], (ev) => {
  if (!f7.device.desktop || !(ev.ctrlKey || ev.metaKey) || ev.altKey || ev.shiftKey) return
  ev.preventDefault()
  void save()
})

// --- Methods ---
async function load() {
  void loadAccessControl()
  try {
    const [loadedRoles, user] = await Promise.all([
      api.getRoles(),
      props.createMode ? undefined : api.getUserById({ userId: props.userId! })
    ])
    roles.value = loadedRoles ?? []
    savedRoles.value = [...(user?.roles ?? [])].sort()
    form.value = { name: user?.name ?? '', roles: [...savedRoles.value], password: '', repeatedPassword: '' }
    ready.value = true
  } catch (error) {
    console.error('Failed to load user:', error)
    void showToast(`Failed to load user: ${await getErrorReason(error)}`)
  }
}

function toggleRole(name: string, checked: boolean) {
  if (!form.value) return
  const others = form.value.roles.filter((role) => role !== name)
  form.value.roles = (checked ? [...others, name] : others).sort()
}

async function save() {
  if (!form.value || saving.value) return
  const { password, repeatedPassword } = form.value
  const name = form.value.name.trim()
  const problem =
    props.createMode && !name
      ? 'Please give a name for the user'
      : props.createMode && !password
        ? 'Please give a password'
        : password !== repeatedPassword
          ? 'The passwords are not the same'
          : props.createMode && !form.value.roles.length
            ? 'Please choose at least one role'
            : null
  if (problem) {
    void showAlertDialog(problem, props.createMode ? 'Add User' : 'Save User')
    return
  }

  saving.value = true
  try {
    if (props.createMode) {
      await api.createUser({ createUser: { name, password, roles: form.value.roles } })
      dirty.value = false
      void showToast('User created')
      props.f7router.back('/settings/users/', { force: true })
    } else {
      await update(form.value)
    }
  } catch (error) {
    console.error('Failed to save user:', error)
    void showAlertDialog(await getErrorReason(error), 'Failed to save user')
  } finally {
    saving.value = false
  }
}

async function update(user: UserForm) {
  const userId = props.userId!
  if (user.roles.join() !== savedRoles.value.join()) {
    if (isOwnAccount.value && savedRoles.value.includes(ADMINISTRATOR) && !user.roles.includes(ADMINISTRATOR)) {
      const confirmed = await showConfirmDialog('You will no longer be an administrator. Are you sure?', 'Your Own Account')
      if (!confirmed) return
    }
    await api.updateUserRoles({ userId, body: user.roles })
    savedRoles.value = [...user.roles]
  }
  if (user.password) {
    await api.changeUserPassword({ userId, changePassword: { newPassword: user.password } })
    user.password = ''
    user.repeatedPassword = ''
    // the change above would otherwise mark the page as changed again
    await nextTick()
  }
  dirty.value = false
  void showToast('User updated')
}

async function remove() {
  const userId = props.userId!
  if (!(await showConfirmDialog(`Are you sure you want to delete ${escape(userId)}?`, 'Delete User'))) return
  try {
    await api.deleteUser({ userId })
    dirty.value = false
    void showToast('User deleted')
    props.f7router.back('/settings/users/', { force: true })
  } catch (error) {
    console.error('Failed to delete user:', error)
    void showAlertDialog(await getErrorReason(error), 'Failed to delete user')
  }
}
</script>
