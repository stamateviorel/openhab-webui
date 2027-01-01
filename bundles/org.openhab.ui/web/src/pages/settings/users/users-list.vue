<template>
  <f7-page class="users-list-page" @page:afterin="load">
    <f7-navbar>
      <oh-nav-content title="Users & Roles" back-link="Settings" back-link-url="/settings/" :f7router />
    </f7-navbar>

    <f7-block class="block-narrow">
      <f7-col>
        <access-control-hint :enabled="accessControlEnabled" />

        <group-box title="Users" description="Who can sign in.">
          <f7-list media-list>
            <template v-if="!ready">
              <f7-list-item v-for="n in 2" :key="n" media-item class="skeleton-text skeleton-effect-blink" title="Name" footer="Roles" />
            </template>
            <template v-else>
              <f7-list-item
                v-for="user in users"
                :key="user.name"
                media-item
                :link="`/settings/users/user/${encodeURIComponent(user.name)}`"
                :title="user.name"
                :after="user.name === userStore.user?.name ? 'You' : undefined"
                :footer="user.roles.join(', ') || 'No roles'">
                <template #media>
                  <f7-icon f7="person_fill" color="gray" />
                </template>
              </f7-list-item>
              <f7-list-item media-item no-chevron link="/settings/users/add-user" subtitle="Add user">
                <template #media>
                  <f7-icon color="green" aurora="f7:plus_circle_fill" ios="f7:plus_circle_fill" md="material:control_point" />
                </template>
              </f7-list-item>
            </template>
          </f7-list>
        </group-box>

        <group-box
          title="Roles"
          description="What users can see and control. A user can have several roles, and then gets what any of them allows.">
          <f7-list media-list>
            <template v-if="!ready">
              <f7-list-item v-for="n in 2" :key="n" media-item class="skeleton-text skeleton-effect-blink" title="Name" footer="Text" />
            </template>
            <template v-else>
              <f7-list-item
                v-for="role in roles"
                :key="role.name"
                media-item
                :link="`/settings/users/role/${encodeURIComponent(role.name)}`"
                :title="role.name"
                :after="userCount(role.name)"
                :footer="role.description">
                <template #media>
                  <f7-icon :f7="role.editable ? 'person_2_fill' : 'lock_fill'" color="gray" />
                </template>
              </f7-list-item>
              <f7-list-item media-item no-chevron link="/settings/users/add-role" subtitle="Add role">
                <template #media>
                  <f7-icon color="green" aurora="f7:plus_circle_fill" ios="f7:plus_circle_fill" md="material:control_point" />
                </template>
              </f7-list-item>
            </template>
          </f7-list>
        </group-box>
      </f7-col>
    </f7-block>
  </f7-page>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { Router } from 'framework7'

import AccessControlHint from './access-control-hint.vue'

import * as api from '@/api'
import { showToast } from '@/js/dialog-promises'
import { useUserStore } from '@/js/stores/useUserStore'
import { getErrorReason, useAccessControl } from './useAccessControl'

const userStore = useUserStore()

// --- Defines ---
defineProps<{
  f7router: Router.Router
}>()

// --- Composables ---
const { accessControlEnabled, loadAccessControl } = useAccessControl()

// --- State ---
const ready = ref<boolean>(false)
const users = ref<api.User[]>([])
const roles = ref<api.Role[]>([])

// --- Methods ---
async function load() {
  void loadAccessControl()
  try {
    const [loadedUsers, loadedRoles] = await Promise.all([api.getUsers(), api.getRoles()])
    users.value = (loadedUsers ?? []).sort((a, b) => a.name.localeCompare(b.name))
    roles.value = loadedRoles ?? []
    ready.value = true
  } catch (error) {
    console.error('Failed to load users and roles:', error)
    void showToast(`Failed to load users and roles: ${await getErrorReason(error)}`)
  }
}

function userCount(role: string): string | undefined {
  const count = users.value.filter((user) => user.roles.includes(role)).length
  if (!count) return undefined
  return count === 1 ? '1 user' : `${count} users`
}
</script>
