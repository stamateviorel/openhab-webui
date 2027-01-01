<template>
  <f7-block v-if="pages.length" class="block-narrow start-pages">
    <f7-col>
      <group-box :title="t('home.start.title')">
        <f7-list media-list>
          <f7-list-item
            v-for="page in pages"
            :key="page.uid"
            media-item
            :link="'/page/' + page.uid"
            :title="(page.config?.label as string) || page.uid">
            <template #media>
              <oh-icon :icon="getPageIcon(page)" height="32" width="32" />
            </template>
          </f7-list-item>
        </f7-list>
      </group-box>
    </f7-col>
  </f7-block>
  <empty-state-placeholder v-else icon="house" title="start.title" text="start.text" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import EmptyStatePlaceholder from '@/components/empty-state-placeholder.vue'

import { useComponentsStore } from '@/js/stores/useComponentsStore'
import { useUserStore } from '@/js/stores/useUserStore'
import { getPageIcon } from '@/pages/page-type'
import { startPages } from '@/pages/page-visibility'

const componentsStore = useComponentsStore()
const userStore = useUserStore()

// --- Composables ---
const { t } = useI18n()

// --- Computed ---
const pages = computed(() => startPages(componentsStore.pages(), userStore))
</script>
