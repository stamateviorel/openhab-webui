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

        <f7-list media-list>
          <f7-list-item
            media-item
            link="/settings/services/org.openhab.backup"
            title="Automatic Backups"
            :after="nextBackups.length ? 'On' : 'Off'"
            :footer="nextBackups.length ? '' : 'Choose how often and where backups are stored.'">
            <template v-if="nextBackups.length" #footer>
              <div v-for="{ place, time } in nextBackups" :key="place">{{ place }}: next on {{ dayjs(time).format('LLL') }}</div>
            </template>
          </f7-list-item>
        </f7-list>

        <group-box title="Copies in Other Places">
          <f7-list v-if="destinations.length" media-list>
            <f7-list-item
              v-for="destination in destinations"
              :key="destination.id"
              media-item
              :link="destination.state === 'AUTHORIZATION_REQUIRED' ? '#' : `/settings/services/${destination.configurationPID}`"
              :title="destination.label"
              :after="destination.uploading ? 'Copying...' : stateLabels[destination.state!]"
              :footer="describeDestination(destination)"
              @click="destination.state === 'AUTHORIZATION_REQUIRED' && authorizeDestination(destination)">
              <template v-if="destination.error" #text>
                <span class="text-color-red">{{ destination.error }}</span>
              </template>
            </f7-list-item>
          </f7-list>
          <f7-block v-else>
            Backups are only stored on the openHAB server. Install an
            <f7-link href="/addons/misc/">add-on</f7-link> to copy them to a network share, an FTP server, Google Drive or OneDrive.
          </f7-block>
        </group-box>

        <group-box title="Available Backups">
          <f7-list v-if="backups.length" media-list>
            <f7-list-item
              v-for="backup in backups"
              :key="backup.name"
              media-item
              :title="dayjs(backup.created).format('LLL')"
              :subtitle="
                [backup.version && `openHAB ${backup.version}`, formatSize(backup.size), backup.automatic && 'automatic']
                  .filter(Boolean)
                  .join(' · ')
              "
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
                  v-if="readyDestinations.length"
                  icon-f7="square_arrow_up_on_square"
                  tooltip="Copy to another place"
                  @click="selectDestination(backup.name!)" />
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
        <group-box v-if="totalSpace" title="Disk Space">
          <f7-block class="padding-vertical">
            <f7-progressbar :color="lowSpace ? 'red' : 'theme-alt'" :progress="usedPercentage" />
            <div class="margin-top-half">
              {{ formatSize(usableSpace) }} of {{ formatSize(totalSpace) }} free ({{ usedPercentage }}% used)
            </div>
            <div v-if="lowSpace" class="margin-top-half text-color-red">
              The disk is almost full. openHAB can fail or lose data when there is no space left.
            </div>
          </f7-block>
        </group-box>
        <f7-block-footer class="padding-horizontal">
          Backups are stored on the openHAB server in <code>{{ folder }}</code
          >.
          <template v-if="!readyDestinations.length">Download them to be protected against a failure of its disk.</template>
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
import type { Actions, Dialog, Router } from 'framework7'
import dayjs from 'dayjs'
import LocalizedFormat from 'dayjs/plugin/localizedFormat'

import * as api from '@/api'
import { showConfirmDialog, showToast } from '@/js/dialog-promises'
import { getErrorMessage } from '@/js/hey-api'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'
import { formatSize } from './format-size'
import { useBackups } from './useBackups'

dayjs.extend(LocalizedFormat)

const LOW_SPACE_USED_PERCENTAGE = 90

const { websiteUrl } = useRuntimeStore()

// --- Props ---
defineProps<{
  f7router: Router.Router
}>()

// --- Composables ---
const {
  backups,
  folder,
  totalSpace,
  usableSpace,
  job,
  destinations,
  nextAutomaticBackup,
  running,
  restore,
  restoreSupported,
  restartSupported,
  restarting,
  preparingRestore,
  load,
  create,
  remove,
  copy,
  authorize,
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
  () => window.location.reload(),
  () => {
    authorizationDialog?.close()
    void showToast('Access allowed')
  }
)

const stateLabels = { NOT_CONFIGURED: 'Not set up', AUTHORIZATION_REQUIRED: 'Sign in', READY: 'On' }

// --- State ---
let authorizationDialog: Dialog.Dialog | null = null
const ready = ref<boolean>(false)
const downloading = ref<string | null>(null)
const uploading = ref<boolean>(false)
const fileInput = ref<HTMLInputElement | null>(null)
const busy = computed<boolean>(() => running.value || restarting.value || uploading.value)

// --- Computed ---
const usedPercentage = computed<number>(() => Math.round(100 - (usableSpace.value * 100) / totalSpace.value))
const lowSpace = computed<boolean>(() => usedPercentage.value >= LOW_SPACE_USED_PERCENTAGE)

const nextBackups = computed<{ place: string; time: string }[]>(() =>
  [
    { place: 'openHAB server', time: nextAutomaticBackup.value },
    ...destinations.value.map(({ label, nextAutomaticBackup }) => ({ place: label!, time: nextAutomaticBackup }))
  ].filter((next): next is { place: string; time: string } => !!next.time)
)

const readyDestinations = computed<api.BackupDestination[]>(() => destinations.value.filter(({ state }) => state === 'READY'))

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

function describeDestination(destination: api.BackupDestination) {
  if (destination.uploading) return destination.uploading
  if (destination.lastUpload) return `Last copy on ${dayjs(destination.lastUpload).format('LLL')}: ${destination.lastBackup}`
  return destination.state === 'READY' ? 'No copies yet.' : ''
}

async function authorizeDestination(destination: api.BackupDestination) {
  try {
    const { url, code } = await authorize(destination.id!)
    authorizationDialog = f7.dialog.create({
      title: destination.label,
      text: 'Open this page on any device and enter the code:',
      content: '<p class="margin-top"><a class="link external" target="_blank" rel="noopener"></a></p><h2 style="user-select: all"></h2>',
      buttons: [{ text: 'Close', keyCodes: [27] }],
      destroyOnClose: true,
      on: {
        closed: () => {
          authorizationDialog = null
        }
      }
    })
    // The values come from the provider, so they are not inserted as HTML.
    authorizationDialog.$el.find('a').text(url!).attr('href', url!)
    authorizationDialog.$el.find('h2').text(code!)
    authorizationDialog.open()
  } catch (error) {
    reportError(`Failed to sign in to ${destination.label}`, error)
  }
}

function selectDestination(name: string) {
  if (readyDestinations.value.length === 1) {
    void copyBackup(name, readyDestinations.value[0]!)
    return
  }
  f7.actions
    .create({
      buttons: [
        readyDestinations.value.map((destination) => ({
          text: destination.label!,
          onClick: () => void copyBackup(name, destination)
        })),
        [{ text: 'Cancel', color: 'red' }]
      ],
      destroyOnClose: true
    } as Actions.Parameters)
    .open()
}

async function copyBackup(name: string, destination: api.BackupDestination) {
  try {
    await copy(name, destination.id!)
    void showToast(`Copying the backup to ${destination.label}`)
  } catch (error) {
    reportError(`Failed to copy the backup to ${destination.label}`, error)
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
