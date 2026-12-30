<template>
  <f7-page class="backups-page">
    <f7-navbar>
      <oh-nav-content title="Backups" back-link="Settings" back-link-url="/settings/" :f7router />
    </f7-navbar>

    <f7-block class="block-narrow">
      <f7-col>
        <f7-block-footer class="padding-horizontal">
          A backup contains the <code>conf</code> and <code>userdata</code> folders of openHAB. Data in an external database, such as
          InfluxDB, is not included. A backup can be restored {{ restoreSupported ? 'here or ' : '' }}with the restore script of openHAB.
          <f7-link external target="_blank" :href="`${websiteUrl}/docs/installation/linux.html#backup-and-restore`" text="Learn more" />
          <br />
          <br />
          <strong>Backups contain passwords and access tokens.</strong> Keep downloaded files in a safe place and do not share them.
        </f7-block-footer>
      </f7-col>
    </f7-block>

    <f7-block v-if="ready" class="block-narrow">
      <f7-col>
        <template v-if="!preparingRestore">
          <f7-block v-if="restarting" strong>
            <strong>openHAB is restarting to restore {{ restore?.name }}.</strong> This can take a few minutes.
          </f7-block>
          <f7-block v-else-if="restore?.state === 'PENDING'" strong>
            <p>
              <strong>Restart openHAB to restore {{ restore.name }}.</strong> Changes made until then will be lost.
            </p>
            <f7-button outline @click="cancelRestore">Cancel Restore</f7-button>
          </f7-block>
          <f7-block v-else-if="restore?.state === 'FAILED'" strong class="text-color-red">
            {{ restore.name }} could not be restored: {{ restore.error }}
          </f7-block>
          <f7-block v-else-if="restore?.state === 'COMPLETED'" strong>{{ restore.name }} has been restored.</f7-block>
        </template>

        <f7-list>
          <f7-list-button color="theme-alt" :class="{ disabled: busy }" @click="createBackup">
            {{ !running ? 'Create Backup' : preparingRestore ? 'Preparing restore...' : 'Creating backup...' }}
          </f7-list-button>
          <f7-list-button color="theme-alt" :class="{ disabled: busy }" @click="fileInput?.click()">
            {{ uploading ? 'Uploading backup...' : 'Upload Backup' }}
          </f7-list-button>
        </f7-list>
        <input ref="fileInput" type="file" accept=".zip" class="display-none" @change="uploadBackup" />
        <f7-progressbar v-if="busy" infinite />

        <f7-block v-if="job?.state === 'FAILED'" strong class="text-color-red">The last job failed: {{ job.error }}</f7-block>
        <f7-block v-if="job?.skippedFiles?.length" strong>
          <div>{{ job.name }} does not contain these files, because they could not be read:</div>
          <div v-for="file in job.skippedFiles" :key="file">
            <code>{{ file }}</code>
          </div>
        </f7-block>

        <group-box title="Available Backups">
          <f7-list v-if="backups.length" media-list>
            <f7-list-item
              v-for="backup in backups"
              :key="backup.name"
              media-item
              :title="dayjs(backup.created).format('LLL')"
              :subtitle="[backup.version && `openHAB ${backup.version}`, formatSize(backup.size)].filter(Boolean).join(' · ')"
              :footer="backup.name">
              <template #after>
                <f7-preloader v-if="downloading === backup.name" />
                <f7-link
                  v-else
                  icon-f7="cloud_download"
                  tooltip="Download"
                  :class="{ disabled: downloading !== null }"
                  @click="downloadBackup(backup.name)" />
                <f7-link
                  v-if="restoreSupported"
                  icon-f7="arrow_counterclockwise"
                  tooltip="Restore"
                  :class="{ disabled: busy }"
                  @click="restoreBackup(backup)" />
                <f7-link icon-f7="trash" color="red" tooltip="Delete" @click="deleteBackup(backup.name)" />
              </template>
            </f7-list-item>
          </f7-list>
          <f7-block v-else>There are no backups yet.</f7-block>
        </group-box>
        <f7-block-footer class="padding-horizontal">
          Backups are stored on the openHAB server in <code>{{ folder }}</code
          >. Download them to be protected against a failure of its disk.
        </f7-block-footer>
      </f7-col>
    </f7-block>
  </f7-page>
</template>

<style lang="stylus">
.backups-page
  .media-list .item-after
    gap 24px
</style>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { f7 } from 'framework7-vue'
import type { Router } from 'framework7'
import dayjs from 'dayjs'
import LocalizedFormat from 'dayjs/plugin/localizedFormat'

import * as api from '@/api'
import { showConfirmDialog, showToast } from '@/js/dialog-promises'
import { getErrorMessage } from '@/js/hey-api'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'
import { formatSize } from './format-size'
import { useBackups } from './useBackups'

dayjs.extend(LocalizedFormat)

const { websiteUrl } = useRuntimeStore()

// --- Props ---
defineProps<{
  f7router: Router.Router
}>()

// --- Composables ---
const {
  backups,
  folder,
  job,
  running,
  restore,
  restoreSupported,
  restartSupported,
  restarting,
  preparingRestore,
  load,
  create,
  remove,
  prepareRestore,
  cancelRestore: cancelPreparedRestore,
  upload
} = useBackups(
  (finishedJob, isRestore) => {
    const completed = finishedJob.state === 'COMPLETED'
    if (!isRestore) {
      void showToast(completed ? 'Backup created' : 'Backup failed')
    } else if (!restarting.value) {
      void showToast(completed ? 'Restart openHAB to restore the backup' : 'Restore failed')
    }
  },
  // Everything that has been loaded before may be outdated.
  () => window.location.reload()
)

// --- State ---
const ready = ref<boolean>(false)
const downloading = ref<string | null>(null)
const uploading = ref<boolean>(false)
const fileInput = ref<HTMLInputElement | null>(null)
const busy = computed<boolean>(() => running.value || restarting.value || uploading.value)

// --- Lifecycle ---
onMounted(async () => {
  try {
    await load()
    ready.value = true
  } catch (error) {
    reportError('Failed to load backups', error)
  }
})

// --- Methods ---
function reportError(message: string, error: unknown) {
  void showToast(`${message}: ${getErrorMessage(error)}`)
  console.error(`${message}:`, error)
}

async function createBackup() {
  try {
    await create()
  } catch (error) {
    reportError('Failed to create backup', error)
  }
}

async function uploadBackup() {
  const file = fileInput.value?.files?.[0]
  if (!file) return
  uploading.value = true
  try {
    await upload(file)
    void showToast('Backup uploaded')
  } catch (error) {
    reportError('Failed to upload backup', error)
  } finally {
    uploading.value = false
    // The same file can be selected again.
    if (fileInput.value) fileInput.value.value = ''
  }
}

function restoreBackup(backup: api.Backup) {
  const dialog = f7.dialog.create({
    title: 'Restore Backup',
    text: `Restore the backup of ${dayjs(backup.created).format('LLL')} (openHAB ${backup.version})? ${restartSupported.value ? 'openHAB will be restarted, and the' : 'The'} content of the conf and userdata folders will be replaced${restartSupported.value ? '' : ' when openHAB is restarted'}.`,
    content: `<label class="display-flex align-items-center margin-top">
        <span class="checkbox"><input type="checkbox" checked /><i class="icon-checkbox"></i></span>
        <span class="margin-left-half">Back up the current state first</span>
      </label>`,
    buttons: [
      { text: 'Cancel', keyCodes: [27] },
      { text: 'Restore', color: 'red', onClick: () => void startRestore(backup.name, dialog.$el.find('input').prop('checked')) }
    ],
    destroyOnClose: true
  })
  dialog.open()
}

async function startRestore(name: string, backupCurrentState: boolean) {
  try {
    await prepareRestore(name, backupCurrentState)
  } catch (error) {
    reportError('Failed to restore backup', error)
  }
}

async function cancelRestore() {
  try {
    await cancelPreparedRestore()
    void showToast('Restore cancelled')
  } catch (error) {
    reportError('Failed to cancel the restore', error)
  }
}

async function downloadBackup(name: string) {
  downloading.value = name
  try {
    // A backup can be larger than the memory of the browser, so the browser downloads it to a file by itself.
    const { token } = (await api.createBackupDownload({ name }))!
    const link = document.createElement('a')
    link.href = `/rest/backups/downloads/${token}`
    link.download = name
    link.click()
  } catch (error) {
    reportError('Failed to download backup', error)
  } finally {
    downloading.value = null
  }
}

async function deleteBackup(name: string) {
  if (!(await showConfirmDialog(`Delete ${name}? This cannot be undone.`, 'Delete Backup'))) return
  try {
    await remove(name)
    void showToast('Backup deleted')
  } catch (error) {
    reportError('Failed to delete backup', error)
  }
}
</script>
