<template>
  <div class="energy-tab">
    <div class="energy-grid">
      <div v-if="!attention" class="energy-area-full energy-status-bar">
        <component
          :is="isAdmin ? 'a' : 'span'"
          :href="isAdmin ? '/settings/energy/' : undefined"
          class="energy-status-chip"
          :class="'manager-' + manager.id"
          :title="managerText">
          <f7-icon :f7="managerIcon" size="14" />
          <span>{{ managerShort }}</span>
        </component>
        <span v-if="chip" class="energy-status-chip" :class="'level-' + chip.color">
          <f7-icon :f7="chip.icon" size="14" />
          <span>{{ $t('energy.page.level.' + chip.index) }}</span>
        </span>
      </div>

      <f7-card v-else class="energy-area-full energy-attention-card" :class="'manager-' + manager.id">
        <f7-card-content>
          <div v-if="manager.id !== 'automatic' && manager.id !== 'partial'" class="energy-attention-line">
            <f7-icon :f7="managerIcon" size="18" />
            <span>{{ managerText }}</span>
            <f7-button v-if="isAdmin && manager.id === 'watching'" small fill @click="letItSwitch">
              {{ $t('energy.page.manager.watching.button') }}
            </f7-button>
            <f7-button v-else-if="isAdmin && manager.id === 'notConnected' && canFixSink(live.status)" small fill @click="fixSink">
              {{ $t('energy.page.manager.notConnected.button') }}
            </f7-button>
            <f7-link v-if="isAdmin" href="/settings/energy/">{{ $t('energy.page.manager.settings') }}</f7-link>
          </div>
          <div v-if="stale" class="energy-stale-notice">
            <f7-icon f7="exclamationmark_triangle_fill" />
            <div>
              <strong v-if="staleReadings.length">{{
                $t(staleReadings.length === 1 ? 'energy.stale.title.one' : 'energy.stale.title.many', { count: staleReadings.length })
              }}</strong>
              <span v-else>{{ $t('energy.page.stale') }}</span>
              <energy-stale-readings v-if="staleReadings.length" :readings="staleReadings" :participants="participantList" />
            </div>
          </div>
        </f7-card-content>
      </f7-card>

      <oh-energy-period-card class="energy-area-full energy-period-card" :context="widgetContext('oh-energy-period-card')">
        <template v-if="isAdmin" #actions>
          <f7-button small outline class="energy-edit-button" :aria-label="$t('energy.dashboard.edit')" @click="editing = true">
            <f7-icon f7="slider_horizontal_3" size="16" />
            <span class="energy-edit-label">{{ $t('energy.dashboard.edit') }}</span>
          </f7-button>
        </template>
        <template v-if="warnings.length" #footer>
          <div class="energy-period-warnings">
            <a href="#" class="energy-warning-toggle" :aria-expanded="warningsOpen" @click.prevent="warningsOpen = !warningsOpen">
              <f7-icon f7="info_circle" size="14" />
              <span>{{ $t('energy.history.partial') }}</span>
              <f7-icon :f7="warningsOpen ? 'chevron_up' : 'chevron_down'" size="10" />
            </a>
            <ul v-if="warningsOpen">
              <li v-for="warning in warnings" :key="warning">{{ warning }}</li>
            </ul>
          </div>
        </template>
      </oh-energy-period-card>

      <energy-overview v-if="showOverview" class="energy-overview-card energy-chart-card" />
      <oh-energy-usage-card
        v-else-if="showUsage"
        class="energy-usage-card energy-chart-card"
        :context="widgetContext('oh-energy-usage-card')" />

      <f7-card class="energy-hero" :class="{ 'energy-area-full': !hasChart, 'energy-hero-beside': hasChart }">
        <f7-card-header class="energy-card-header">
          <span>{{ $t('energy.page.live') }}</span>
          <f7-segmented strong tag="p" class="energy-hero-switch">
            <f7-button :active="heroMode === 'now'" @click="heroMode = 'now'">{{ $t('energy.page.hero.now') }}</f7-button>
            <f7-button :active="heroMode === 'period'" @click="heroMode = 'period'">{{ tilesHeading }}</f7-button>
          </f7-segmented>
        </f7-card-header>
        <f7-card-content>
          <energy-live v-if="heroMode === 'now'" :store="context?.store" :show-kpis="false" />
          <energy-history-state v-else :loading="historyLoading" :problem="historyProblem">
            <energy-distribution v-if="history" :history="history" :locale="locale" :top-devices="4" />
          </energy-history-state>
        </f7-card-content>
      </f7-card>

      <f7-card class="energy-tiles-card">
        <f7-card-header class="energy-card-header">
          <span>{{ tilesHeading }}</span>
        </f7-card-header>
        <f7-card-content>
          <div v-if="tiles.length" class="energy-tiles">
            <component
              :is="tile.info ? 'button' : 'div'"
              v-for="tile in tiles"
              :key="tile.id"
              :type="tile.info ? 'button' : undefined"
              class="energy-tile"
              :class="['tile-' + tile.id, { 'energy-tile-open': tileInfo === tile.id, 'energy-tile-negative': tile.negative }]"
              :aria-expanded="tile.info ? tileInfo === tile.id : undefined"
              @click="tile.info && (tileInfo = tileInfo === tile.id ? null : tile.id)">
              <div class="energy-tile-caption">
                <span>{{ $t('energy.page.tile.' + tile.id) }}</span>
                <f7-icon v-if="tile.info" f7="info_circle" size="13" />
              </div>
              <div class="energy-tile-value">{{ tile.value }}</div>
              <div class="energy-tile-sub">{{ tile.sub }}</div>
            </component>
          </div>
          <div v-if="tileInfo === 'saved' && savedInfo" class="energy-tile-info">
            <p v-for="part in savedInfo.parts" :key="part.id">{{ part.text }}</p>
            <p>{{ $t('energy.page.saved.total', { money: savedInfo.total }) }}</p>
            <details v-if="savedInfo.basis.length" class="energy-tile-basis">
              <summary>{{ $t('energy.page.saved.basis') }}</summary>
              <dl>
                <template v-for="entry in savedInfo.basis" :key="entry.name">
                  <dt>{{ entry.name }}</dt>
                  <dd>{{ entry.text }}</dd>
                </template>
              </dl>
            </details>
          </div>
          <div v-if="tileInfo === 'solar' && solarInfo" class="energy-tile-info">
            <p>{{ solarInfo }}</p>
          </div>
          <div v-else class="energy-card-empty">{{ $t('energy.page.tiles.none') }}</div>
        </f7-card-content>
      </f7-card>

      <f7-card v-if="showLive" class="energy-timeline-card">
        <f7-card-header class="energy-card-header">
          <span>{{ $t('energy.page.timeline.title') }}</span>
          <f7-link
            v-if="decisions.length"
            class="energy-log-link"
            icon-f7="list_bullet_below_rectangle"
            icon-size="18"
            :aria-label="$t('energy.page.details.log')"
            :title="$t('energy.page.details.log')"
            @click="logOpen = true" />
        </f7-card-header>
        <f7-card-content>
          <ul v-if="timeline.length" class="energy-timeline">
            <li v-for="entry in timeline" :key="entry.key">
              <f7-icon :f7="entry.icon" size="20" />
              <span class="energy-timeline-time">{{ entry.clock }}</span>
              <span class="energy-timeline-text">{{ entry.text }}</span>
            </li>
          </ul>
          <div v-else class="energy-card-empty">{{ $t('energy.page.timeline.empty') }}</div>
          <div v-if="timeline.length && manager.id === 'watching'" class="energy-card-empty energy-timeline-note">
            {{ $t('energy.page.timeline.watching') }}
          </div>
        </f7-card-content>
      </f7-card>

      <f7-card v-if="showLive && comingUp.length" class="energy-coming-up-card">
        <f7-card-header class="energy-card-header">
          <span>{{ $t('energy.plan.title') }}</span>
        </f7-card-header>
        <f7-card-content>
          <energy-coming-up :lines="comingUp" />
        </f7-card-content>
      </f7-card>

      <div
        v-for="(segment, index) in segments"
        :key="index"
        class="energy-details"
        :class="segment.wide ? 'energy-area-full' : 'energy-columns'">
        <template v-for="card in segment.cards" :key="card.id">
          <component :is="widgets[card.widget]" v-if="card.widget" :context="widgetContext(card.widget)" />
        </template>
      </div>

      <f7-block v-if="!cards.length" class="energy-area-full text-align-center energy-none energy-details">
        {{ $t('energy.dashboard.none') }}
      </f7-block>
    </div>

    <f7-popup class="energy-log-popup" :opened="logOpen" close-on-escape swipe-to-close @popup:closed="logOpen = false">
      <f7-page>
        <f7-navbar :title="$t('energy.page.details.log')">
          <f7-nav-right>
            <f7-link popup-close>{{ $t('dialogs.close') }}</f7-link>
          </f7-nav-right>
        </f7-navbar>
        <energy-decisions :decisions="decisions" :names="names" :units="units" :now="now" :currency="currency" />
      </f7-page>
    </f7-popup>

    <energy-detail-sheet :opened="detailOpen" :target="detailTarget" :store="context?.store" @close="closeDetail" />

    <energy-dashboard-editor
      v-if="isAdmin"
      :opened="editing"
      :settings="settings"
      :saving="saving"
      @close="editing = false"
      @save="saveCards" />
  </div>
</template>

<style lang="stylus">
.energy-tab
  .energy-grid
    display grid
    grid-template-columns minmax(0, 1fr)
    gap 8px
    align-items start
    max-width 1800px
    margin 0 auto
    padding 0 var(--f7-block-padding-horizontal, 16px) 16px
    padding-left calc(var(--f7-block-padding-horizontal, 16px) + var(--f7-safe-area-left))
    padding-right calc(var(--f7-block-padding-horizontal, 16px) + var(--f7-safe-area-right))
    > *
      min-width 0
    .card
      margin 0
      box-sizing border-box
    .card-header
      min-height 0
      padding 8px 12px
      font-size 15px
    .card-content-padding, .card-content.padding
      padding 12px
    // the order of a phone: the energy manager, the period, the chart, the picture, the figures, what it did, the charts
    .energy-status-bar, .energy-attention-card
      order 1
    .energy-period-card
      order 2
    .energy-chart-card
      order 3
    .energy-hero
      order 4
    .energy-tiles-card
      order 5
    .energy-timeline-card
      order 6
    .energy-coming-up-card
      order 7
    .energy-details
      order 8
  .energy-area-full
    grid-column 1 / -1
  .energy-period-warnings
    font-size 12px
    color var(--f7-list-item-footer-text-color)
    .energy-warning-toggle
      display inline-flex
      align-items center
      gap 4px
      color inherit
      text-decoration none
    ul
      margin 6px 0 0
      padding-left 20px
  .energy-period-card .energy-edit-button
    white-space nowrap
    .icon
      margin-right 6px
  // on a phone the cards of a run follow each other, on a tablet and wider they are cells of the grid
  .energy-columns
    display block
    > *
      margin 0 0 8px
      display block
      width 100%
      box-sizing border-box
  @media (max-width 520px)
    .energy-edit-label
      display none
    .energy-edit-button .icon
      margin-right 0
  .energy-card-empty, .energy-none
    text-align center
    font-size 14px
    color var(--f7-list-item-footer-text-color)
  .energy-status-bar
    display flex
    flex-wrap wrap
    gap 6px
  .energy-status-chip
    --chip-color var(--f7-color-green)
    --chip-rgb var(--f7-color-green-rgb)
    display inline-flex
    align-items center
    gap 5px
    padding 3px 10px
    border-radius 999px
    font-size 13px
    color var(--f7-text-color)
    background unquote('rgba(var(--chip-rgb), 0.14)')
    .icon
      color var(--chip-color)
    &.level-orange
      --chip-color var(--f7-color-orange)
      --chip-rgb var(--f7-color-orange-rgb)
    &.level-blue
      --chip-color var(--f7-color-blue)
      --chip-rgb var(--f7-color-blue-rgb)
    &.level-gray
      --chip-color var(--f7-color-gray)
      --chip-rgb var(--f7-color-gray-rgb)
  .energy-attention-card
    --manager-color var(--f7-color-orange)
    border-left 4px solid var(--manager-color)
    &.manager-stopped
      --manager-color var(--f7-color-red)
    &.manager-watching
      --manager-color var(--f7-color-blue)
  .energy-attention-line
    display flex
    flex-wrap wrap
    align-items center
    gap 4px 10px
    font-size 14px
    .icon
      color var(--manager-color)
    .button
      margin 0
  .energy-log-link
    margin-left auto
  .energy-attention-line + .energy-stale-notice
    margin-top 10px
  .energy-stale-notice
    display flex
    gap 10px
    align-items flex-start
    padding 10px 12px
    border-radius 10px
    font-size 14px
    background unquote('rgba(var(--f7-color-orange-rgb), 0.14)')
    > div
      min-width 0
    > .icon
      flex none
      margin-top 2px
      color var(--f7-color-orange)
  .energy-hero
    .energy-card-header
      flex-wrap wrap
      gap 8px
    .energy-hero-switch
      margin 0
      flex none
      .button
        width auto
        flex none
        padding 0 8px
        font-size 12px
        white-space nowrap
        text-overflow clip
    .energy-flow
      max-width 520px
      margin 0 auto
  .energy-tiles
    display grid
    grid-template-columns repeat(2, minmax(0, 1fr))
    gap 8px
  .energy-tile
    --tile-color var(--f7-color-gray)
    display block
    width 100%
    margin 0
    font inherit
    color inherit
    text-align left
    border none
    padding 8px 10px
    border-radius var(--f7-card-border-radius)
    background var(--f7-page-bg-color)
    border-left 4px solid var(--tile-color)
    min-width 0
    &.tile-solar
      --tile-color var(--f7-color-yellow)
    &.tile-bought
      --tile-color var(--f7-color-red)
    &.tile-sold
      --tile-color var(--f7-color-green)
    &.tile-own
      --tile-color var(--f7-color-teal)
    &.tile-saved
      --tile-color var(--f7-color-purple)
    &.energy-tile-negative .energy-tile-sub
      color var(--f7-color-orange)
    &.energy-tile-open
      outline 2px solid var(--tile-color)
  button.energy-tile
    cursor pointer
  .energy-tile-caption
    display flex
    align-items center
    gap 4px
    font-size 13px
    color var(--f7-list-item-footer-text-color)
  .energy-tile-info
    margin-top 8px
    padding 8px 12px
    border-radius var(--f7-card-border-radius)
    background var(--f7-page-bg-color)
    font-size 13px
    p
      margin 0 0 6px
    .energy-tile-basis
      color var(--f7-list-item-footer-text-color)
      summary
        cursor pointer
      dl
        margin 6px 0 0
      dt
        font-family monospace
      dd
        margin 0 0 6px
  .energy-tile-value
    font-size 20px
    line-height 1.2
    font-weight 600
    white-space nowrap
    font-variant-numeric tabular-nums
  .energy-tile-sub
    min-height 1.3em
    font-size 12px
    color var(--f7-list-item-footer-text-color)
  .energy-timeline
    list-style none
    margin 0
    padding 0
    li
      display flex
      align-items flex-start
      gap 8px
      padding 6px 0
      font-size 14px
      & + li
        border-top 1px solid var(--f7-list-item-border-color, var(--f7-list-border-color))
      .icon
        flex none
        color var(--f7-color-blue)
    .energy-timeline-time
      flex none
      font-variant-numeric tabular-nums
      color var(--f7-list-item-footer-text-color)
    .energy-timeline-text
      min-width 0
  .energy-timeline-note
    margin-top 6px
    font-size 12px
  // a tablet: two columns
  @media (min-width 768px)
    .energy-grid
      grid-template-columns repeat(2, minmax(0, 1fr))
      gap 12px
      align-items stretch
    .energy-tiles
      grid-template-columns repeat(auto-fit, minmax(120px, 1fr))
    // the cards of a run are cells of the grid
    .energy-columns
      display contents
      > *
        margin 0
        width auto
        order 8
    .energy-hero-beside, .energy-chart-card
      grid-column span 1
    .energy-hero-beside
      order 4
    .energy-chart-card
      order 3
  // a wide screen: twelve columns, the figures on top, the picture and the chart side by side, three cards below
  @media (min-width 1280px)
    .energy-grid
      grid-template-columns repeat(12, minmax(0, 1fr))
      .energy-tiles-card
        grid-column span 12
        order 2
      .energy-period-card
        order 3
      .energy-hero-beside
        grid-column span 5
        order 4
      .energy-chart-card
        grid-column span 7
        order 5
      .energy-timeline-card
        grid-column span 4
        order 6
      .energy-coming-up-card
        grid-column span 4
        order 7
    .energy-columns > *
      grid-column span 4
  @media (min-width 768px) and (max-width 1279px)
    .energy-grid
      .energy-tiles-card
        grid-column span 2
        order 2
      .energy-period-card
        order 3
      .energy-hero-beside
        order 4
      .energy-chart-card
        order 5
      .energy-timeline-card
        order 6
      .energy-coming-up-card
        order 7
</style>

<script>
import { computed, provide, ref } from 'vue'

import EnergyDashboardEditor from '@/components/energy/energy-dashboard-editor.vue'
import EnergyDetailSheet from '@/components/energy/energy-detail-sheet.vue'
import EnergyComingUp from '@/components/energy/energy-coming-up.vue'
import EnergyDecisions from '@/components/energy/energy-decisions.vue'
import EnergyDistribution from '@/components/energy/energy-distribution.vue'
import EnergyHistoryState from '@/components/energy/energy-history-state.vue'
import EnergyLive from '@/components/energy/energy-live.vue'
import EnergyOverview from '@/components/energy/energy-overview.vue'
import EnergyStaleReadings from '@/components/energy/energy-stale-readings.vue'
import {
  OhEnergyDevicesCard,
  OhEnergyPeriodCard,
  OhEnergySolarCard,
  OhEnergySourcesCard,
  OhEnergyUsageCard
} from '@/components/widgets/standard'
import { cardConfig, cardSettings, visibleCards } from '@/js/energy/dashboard-cards'
import { INSPECT } from '@/js/energy/dashboard-detail'
import { useHistoryData } from '@/js/energy/history-data'
import { acquireLive, live, refreshStatus, releaseLive, sortedDecisions } from '@/js/energy/dashboard-live'
import { getEnergyConfig, getEnergyPlan, getItemUnits, setItemSink, updateServiceSettings } from '@/js/energy/energy-api'
import { planFormat, reasonFormat } from '@/js/energy/dashboard-format'
import { planLines } from '@/js/energy/energy-plan'
import { canFixSink, engineState, levelThresholdsSet, partlyLive, withShadow } from '@/js/energy/energy-live'
import { sharedAnchor, sharedPeriod, tickClock, usePeriod } from '@/js/energy/dashboard-period'
import { formatPower, levelIndex } from '@/js/energy/energy-format'
import { forecastNote, levelChip, managerLine, savingParts, timelineEntries, timelineSentence, todayTiles } from '@/js/energy/energy-plain'
import { containsNow, firstDayOfWeek, periodLabel, periodRange } from '@/js/energy/history-period'
import { formatKwh, formatMoney, formatPercent } from '@/js/energy/history-transform'
import oh from '@/js/openhab'
import { useComponentsStore } from '@/js/stores/useComponentsStore'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'
import { useUserStore } from '@/js/stores/useUserStore'
import { showConfirmDialog, showToast } from '@/js/dialog-promises'

// the contexts handed to the cards, per page: kept outside the reactive data so that they stay the plain objects the cards compare
const contextCache = new WeakMap()

const ENGINE_SERVICE_URI = '/rest/services/org.openhab.core.energy/config'
/** The plan is made again every cycle, but changes slowly: it is read at most this often. */
const PLAN_REFRESH_MS = 60000

const widgets = {
  'oh-energy-usage-card': OhEnergyUsageCard,
  'oh-energy-solar-card': OhEnergySolarCard,
  'oh-energy-sources-card': OhEnergySourcesCard,
  'oh-energy-devices-card': OhEnergyDevicesCard,
  'oh-energy-period-card': OhEnergyPeriodCard
}

const MANAGER_ICONS = {
  stopped: 'exclamationmark_octagon_fill',
  watching: 'eye_fill',
  notConnected: 'exclamationmark_triangle_fill',
  automatic: 'checkmark_seal_fill',
  partial: 'checkmark_seal_fill'
}

/**
 * The Energy tab of the home page, for someone who wants to know how the house is doing: the live picture, the figures of
 * the period and what the energy manager did, then the charts the administrator chose. The energy manager only gets a
 * card of its own when it needs attention; the technical log opens in a popup.
 */
export default {
  components: {
    EnergyStaleReadings,
    OhEnergyUsageCard,
    EnergyDashboardEditor,
    EnergyComingUp,
    EnergyDecisions,
    EnergyDetailSheet,
    EnergyDistribution,
    EnergyHistoryState,
    EnergyLive,
    EnergyOverview
  },
  props: {
    /** The home page context, whose `store` tracks Item states. */
    context: Object,
    /** The home page component, whose `slots.energy[0].config` keeps the order and the hidden cards. */
    page: Object
  },
  setup() {
    // the cards report a partial period once, under the period card: the same range is shared with the cards' requests
    provide('energyWarningsShared', true)
    const detailOpen = ref(false)
    const detailTarget = ref(null)
    // the pictures and tables below open the sheet of a source, the home or a device on a tap
    provide(INSPECT, (target) => {
      detailTarget.value = target
      detailOpen.value = true
    })
    const locale = computed(() => useRuntimeStore().locale)
    const view = usePeriod(
      () => undefined,
      () => locale.value
    )
    const { history, loading: historyLoading, problem: historyProblem } = useHistoryData(view.range, () => undefined)
    return { live, detailOpen, detailTarget, widgets, history, historyLoading, historyProblem, range: view.range }
  },
  data() {
    return {
      now: Date.now(),
      units: {},
      clockTimer: null,
      editing: false,
      saving: false,
      warningsOpen: false,
      logOpen: false,
      heroMode: 'now',
      engineConfig: null,
      levelConfig: null,
      plan: null,
      planReadAt: 0,
      tileInfo: null
    }
  },
  computed: {
    locale() {
      return useRuntimeStore().locale
    },
    isAdmin() {
      return useUserStore().isAdmin()
    },
    showLive() {
      return sharedPeriod.kind === 'day' && this.isToday
    },
    // how many devices the energy manager switches while others are still in shadow mode; only an administrator can read the settings
    partial() {
      if (!this.engineConfig) return null
      const ids = live.participants.filter((p) => p.type === 'consumer' && !p.handsOff).map((p) => p.id)
      return partlyLive(this.engineConfig, ids)
    },
    manager() {
      const devices = live.participants.filter((p) => p.type === 'consumer' && !p.handsOff).length
      return managerLine(live.status ? engineState(live.status) : 'live', devices, this.partial)
    },
    managerIcon() {
      return MANAGER_ICONS[this.manager.id]
    },
    // the page only spends words on the energy manager when it is not doing its job
    attention() {
      return this.stale || !['automatic', 'partial'].includes(this.manager.id)
    },
    managerShort() {
      const { id, devices, total } = this.manager
      if (id === 'partial') return this.$t('energy.page.manager.short.partial', { devices, total })
      return this.$t('energy.page.manager.short.' + (devices === 1 ? 'one' : 'many'), { devices })
    },
    managerText() {
      const { id, devices, total } = this.manager
      if (id === 'automatic') return this.$t('energy.page.manager.automatic.' + (devices === 1 ? 'one' : 'many'), { devices })
      return this.$t('energy.page.manager.' + id, { devices, total })
    },
    // a level only says something once thresholds or prices can move it off Normal
    chip() {
      if (!this.cycle) return null
      const index = levelIndex(this.cycle.level)
      const configured = this.levelConfig ? levelThresholdsSet(this.levelConfig) || index !== 1 : index !== 1
      return levelChip(index, configured)
    },
    stale() {
      return !!this.cycle?.measurementsStale
    },
    staleReadings() {
      return this.stale ? (this.cycle?.staleReadings ?? []) : []
    },
    tilesHeading() {
      const kind = this.range.kind
      return containsNow(this.range, new Date(this.now))
        ? this.$t('energy.page.tiles.' + (kind === 'day' ? 'today' : kind))
        : periodLabel(this.range, this.locale)
    },
    tiles() {
      const totals = this.history?.totals
      const money = (value) => (value === undefined ? '' : formatMoney(value, totals?.currency, this.locale))
      return todayTiles(totals).map((tile) => {
        if (tile.id === 'saved') {
          const { parts, negative } = savingParts(totals?.saved)
          const timing = parts.find((p) => p.id === 'timing')
          return {
            id: tile.id,
            value: money(tile.money),
            sub: negative
              ? this.$t('energy.page.tile.savedNegative', { money: money(timing.money) })
              : this.$t('energy.page.tile.savedNote'),
            negative,
            info: parts.length > 0
          }
        }
        const forecast = tile.id === 'solar' ? this.forecast : null
        let sub = tile.id === 'own' ? this.$t('energy.page.tile.ownNote') : money(tile.money)
        if (forecast) {
          const corrected = formatKwh(forecast.corrected, this.locale)
          sub = forecast.differs
            ? this.$t('energy.page.tile.forecastProvider', { forecast: corrected, provider: formatKwh(forecast.raw, this.locale) })
            : this.$t('energy.page.tile.forecast', { forecast: corrected })
        }
        return {
          id: tile.id,
          value: tile.fraction === undefined ? formatKwh(tile.kWh, this.locale) : formatPercent(tile.fraction, this.locale),
          sub,
          info: !!forecast
        }
      })
    },
    currency() {
      return this.plan?.currency || this.history?.totals?.currency || null
    },
    // today's forecast belongs to today: another period has its own figures
    forecast() {
      return this.showLive ? forecastNote(this.cycle?.solarForecast) : null
    },
    solarInfo() {
      const forecast = this.forecast
      if (!forecast) return ''
      const params = {
        forecast: formatKwh(forecast.corrected, this.locale),
        provider: formatKwh(forecast.raw, this.locale),
        days: String(forecast.learnedDays ?? '')
      }
      if (!forecast.differs) return this.$t('energy.page.forecast.same', params)
      return this.$t(forecast.learnedDays ? 'energy.page.forecast.learned' : 'energy.page.forecast.corrected', params)
    },
    savedInfo() {
      const totals = this.history?.totals
      const { parts, negative } = savingParts(totals?.saved)
      if (!parts.length) return null
      const money = (value) => formatMoney(value, totals?.currency, this.locale)
      const texts = parts.map((part) => {
        const params = {
          money: money(part.money),
          amount: money(Math.abs(part.money)),
          energy: part.kWh === undefined ? '' : formatKwh(part.kWh, this.locale),
          price: part.averagePrice === undefined ? '' : money(part.averagePrice) + '/kWh'
        }
        const key = part.id === 'solar' ? 'solar' : negative ? 'timingNegative' : 'timing'
        return { id: part.id, text: this.$t('energy.page.saved.' + key, params) }
      })
      const basis = Object.entries(this.history?.savingsBasis ?? {})
        .filter(([, text]) => typeof text === 'string' && text)
        .map(([name, text]) => ({ name, text }))
      return { parts: texts, total: money(totals?.saved?.total), basis }
    },
    comingUp() {
      const t = (key, params) => this.$t(key, params)
      const learned = this.cycle?.solarForecast?.learnedDays
      return planLines(this.plan, this.now, planFormat(this.locale, this.plan?.currency, t, this.now), learned ?? null)
    },
    timeline() {
      const t = (key, params) => this.$t(key, params)
      const format = reasonFormat(this.locale, this.currency, t, this.now)
      return timelineEntries(this.decisions, this.names, this.units, this.now).map((entry) => {
        return {
          key: entry.key,
          icon: entry.icon,
          text: timelineSentence(entry, t, format),
          clock: new Date(entry.time).toLocaleTimeString(this.locale, { hour: '2-digit', minute: '2-digit' })
        }
      })
    },
    cardConfig() {
      return this.page?.slots?.energy?.[0]?.config
    },
    settings() {
      return cardSettings(this.cardConfig)
    },
    isToday() {
      const range = periodRange('day', new Date(sharedAnchor()), firstDayOfWeek(useRuntimeStore().locale))
      return containsNow(range, new Date(this.now))
    },
    cards() {
      return visibleCards(this.cardConfig, sharedPeriod.kind, this.isToday)
    },
    // the usage chart is the main picture of every period but the live day, so it is not repeated under "More details"
    showOverview() {
      return !this.showLive && this.hasUsage
    },
    // the live day shows the usage chart beside the live picture rather than among the details
    showUsage() {
      return this.showLive && this.hasUsage
    },
    hasUsage() {
      return this.cards.some((card) => card.id === 'usage')
    },
    hasChart() {
      return this.hasUsage
    },
    detailCards() {
      return this.cards.filter((card) => card.id !== 'usage' && card.id !== 'decisions')
    },
    segments() {
      const segments = []
      for (const card of this.detailCards) {
        const last = segments[segments.length - 1]
        if (last && last.wide === !!card.wide && !card.wide) last.cards.push(card)
        else segments.push({ wide: !!card.wide, cards: [card] })
      }
      return segments
    },
    warnings() {
      return this.history?.warnings ?? []
    },
    cycle() {
      return live.status?.lastCycle || null
    },
    participantList() {
      return live.participants
    },
    names() {
      const names = {}
      for (const p of live.participants) names[p.id] = p.label || p.id
      return names
    },
    decisions() {
      return sortedDecisions()
    },
    controlItems() {
      return live.participants
        .filter((p) => p.type === 'consumer' && p.profileType === 'controllable' && p.controlItemName)
        .map((p) => [p.id, p.controlItemName])
    }
  },
  watch: {
    // the settings are read again when a cycle ran, which is when a change made in the settings shows
    'cycle.timestamp'() {
      void this.loadSettings()
      if (Date.now() - this.planReadAt >= PLAN_REFRESH_MS) void this.loadPlan()
    },
    // another period than today is about the charts, so they are open
    showLive: {
      immediate: true,
      handler(value) {
        this.heroMode = value ? 'now' : 'period'
      }
    },
    controlItems: {
      immediate: true,
      async handler(entries) {
        const units = await getItemUnits([...new Set(entries.map(([, item]) => item))])
        this.units = Object.fromEntries(entries.filter(([, item]) => units[item]).map(([id, item]) => [id, units[item]]))
      }
    }
  },
  mounted() {
    acquireLive()
    void this.loadSettings()
    void this.loadPlan()
    // a tab kept open overnight shows the new day as soon as it is back
    tickClock()
    this.clockTimer = setInterval(() => {
      this.now = Date.now()
      // without cycles (a stopped engine) the plan still moves on with the clock
      if (!document.hidden && this.now - this.planReadAt >= 5 * PLAN_REFRESH_MS) void this.loadPlan()
    }, 15000)
  },
  beforeUnmount() {
    clearInterval(this.clockTimer)
    releaseLive()
  },
  methods: {
    canFixSink,
    // the target stays until the sheet is gone, so that it does not empty while it slides away
    closeDetail() {
      this.detailOpen = false
    },
    async loadPlan() {
      this.planReadAt = Date.now()
      this.plan = await getEnergyPlan()
    },
    async loadSettings() {
      if (!this.isAdmin) return
      const engine = await getEnergyConfig('org.openhab.core.energy')
      this.engineConfig = engine
      this.levelConfig = engine
    },
    async letItSwitch() {
      const confirmed = await showConfirmDialog(
        this.$t('energy.page.manager.watching.confirm'),
        this.$t('energy.page.manager.watching.button')
      )
      if (!confirmed) return
      try {
        this.engineConfig = await updateServiceSettings(ENGINE_SERVICE_URI, (current) => withShadow(current, false))
        await refreshStatus()
      } catch (e) {
        showToast(this.$t('energy.page.manager.watching.failed', { error: String(e) }))
      }
    },
    async fixSink() {
      try {
        await setItemSink()
        showToast(this.$t('energy.settings.idle.fixed'))
        await refreshStatus()
      } catch (e) {
        showToast(this.$t('energy.settings.live.failed', { error: String(e) }))
      }
    },
    // the same context object for as long as the store is the same: a new one on every redraw reaches the cards as a changed prop
    widgetContext(name) {
      const store = this.context?.store
      let cached = contextCache.get(this)
      if (!cached || cached.store !== store) contextCache.set(this, (cached = { store, contexts: {} }))
      return (cached.contexts[name] ??= { component: { component: name, config: {} }, store })
    },
    async saveCards(settings, reset = false) {
      this.saving = true
      try {
        // read the page fresh: the copy in the store may be older than what another administrator saved
        let page = null
        try {
          page = await oh.api.get('/rest/ui/components/ui:page/home')
        } catch {
          page = null
        }
        const created = !page
        if (!page) page = { uid: 'home', component: 'oh-home-page', config: { label: 'Home' }, slots: {} }
        page.slots = page.slots || {}
        const slot = Array.isArray(page.slots.energy) && page.slots.energy.length ? page.slots.energy[0] : { component: 'oh-energy-tab' }
        const config = { ...(slot.config || {}) }
        delete config.cardOrder
        delete config.excludedCards
        if (!reset) Object.assign(config, cardConfig(settings))
        page.slots.energy = [{ ...slot, component: 'oh-energy-tab', config }]
        if (created) await oh.api.postPlain('/rest/ui/components/ui:page', JSON.stringify(page), 'text/plain', 'application/json')
        else await oh.api.put('/rest/ui/components/ui:page/home', page)
        await useComponentsStore().loadPagesAndWidgets()
        this.editing = false
        showToast(this.$t('energy.dashboard.saved'))
      } catch {
        showToast(this.$t('energy.dashboard.saveFailed'))
      } finally {
        this.saving = false
      }
    }
  }
}
</script>
