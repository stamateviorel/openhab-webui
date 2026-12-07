import { reactive } from 'vue'

import oh from '@/js/openhab'

import { getEnergyFlows, getEnergyParticipants, getEnergyStatus } from './energy-api'
import { mergeLatestDecisions, sortDecisions } from './energy-decisions'
import type { EnergyCycle, EnergyDecision, EnergyFlows, EnergyParticipant, EnergyStatus } from './energy-types'

const REFRESH_INTERVAL = 10000
const MIN_REFRESH_GAP = 1500
const PARTICIPANTS_INTERVAL = 300000

/** The live view of the energy engine, shared by every card that shows it. */
export const live = reactive<{
  loaded: boolean
  available: boolean
  participants: EnergyParticipant[]
  status: EnergyStatus | null
  flows: EnergyFlows | null
  decisions: Record<string, EnergyDecision>
}>({ loaded: false, available: true, participants: [], status: null, flows: null, decisions: {} })

let users = 0
let pollTimer: ReturnType<typeof setInterval> | null = null
let throttleTimer: ReturnType<typeof setTimeout> | null = null
let lastFlowsAt = 0
let lastParticipantsAt = 0
let lastEventAt = 0
let source: unknown = null
let loading: Promise<void> | null = null

function mergeDecisions(list: EnergyDecision[]): void {
  live.decisions = mergeLatestDecisions(live.decisions, list)
}

/** The latest decision of each device seen since the page opened, newest first. */
export function sortedDecisions(): EnergyDecision[] {
  return sortDecisions(live.decisions)
}

async function load(): Promise<void> {
  if (!loading) {
    loading = (async () => {
      const [participants, status, flows] = await Promise.all([getEnergyParticipants(), getEnergyStatus(), getEnergyFlows()])
      live.available = !!participants
      live.participants = participants?.participants ?? []
      lastParticipantsAt = Date.now()
      live.status = status
      live.flows = flows
      mergeDecisions(status?.lastDecisions ?? [])
      lastFlowsAt = Date.now()
      live.loaded = true
    })().finally(() => {
      loading = null
    })
  }
  return loading
}

/** Whether two readings of the same thing are the same numbers: then nothing is assigned and nothing redraws. */
export function sameReading(a: unknown, b: unknown): boolean {
  return a === b || (a != null && b != null && JSON.stringify(a) === JSON.stringify(b))
}

/** The poll only asks when the event stream has been quiet for two of its intervals; it is a fallback, not the feed. */
export function pollDue(now: number, lastEvent: number, interval: number = REFRESH_INTERVAL): boolean {
  return now - lastEvent >= interval * 2
}

function paused(): boolean {
  return document.hidden
}

/** Reads the flows again; a burst of calls becomes one request. */
export async function refreshFlows(): Promise<void> {
  if (!live.loaded || paused()) return
  const wait = lastFlowsAt + MIN_REFRESH_GAP - Date.now()
  if (wait > 0) {
    if (!throttleTimer) {
      throttleTimer = setTimeout(() => {
        throttleTimer = null
        void refreshFlows()
      }, wait)
    }
    return
  }
  lastFlowsAt = Date.now()
  const flows = await getEnergyFlows()
  if (flows && !sameReading(live.flows, flows)) live.flows = flows
}

/** Reads the engine status again, for example after its settings changed. */
export async function refreshStatus(): Promise<void> {
  const status = await getEnergyStatus()
  if (status) {
    const { lastDecisions, ...rest } = status
    const { lastDecisions: before, ...restBefore } = live.status ?? ({} as typeof status)
    if (!sameReading(rest, restBefore)) live.status = status
    mergeDecisions(lastDecisions)
  }
}

/** Reads the participants again, so that Items added to or removed from the energy setup show up. */
async function refreshParticipants(): Promise<void> {
  lastParticipantsAt = Date.now()
  const participants = await getEnergyParticipants()
  if (participants) {
    live.available = true
    live.participants = participants.participants
  }
}

async function poll(): Promise<void> {
  if (paused()) return
  // a first load that failed (the core was still starting) is tried again
  if (!live.loaded || !live.available) {
    await load()
    return
  }
  if (Date.now() - lastParticipantsAt >= PARTICIPANTS_INTERVAL) void refreshParticipants()
  if (!pollDue(Date.now(), lastEventAt)) return
  await refreshFlows()
  await refreshStatus()
}

function onVisibility(): void {
  if (document.hidden) return
  // events that came while the page was hidden were not acted on: read once now
  lastEventAt = 0
  void poll()
}

function onEvent(event: { type?: string; payload?: unknown }): void {
  let payload: Record<string, unknown> | null
  try {
    payload = (typeof event.payload === 'string' ? JSON.parse(event.payload) : event.payload) as Record<string, unknown> | null
  } catch {
    return
  }
  if (!payload) return
  lastEventAt = Date.now()
  if (event.type === 'EnergyDecisionEvent') {
    mergeDecisions([payload as unknown as EnergyDecision])
  } else if (event.type === 'EnergyCycleEvent' && live.status) {
    const shadow = payload.shadow === true
    // whether the engine actuates follows from its settings, which the event does not carry
    const changed = shadow !== live.status.shadow
    live.status = {
      ...live.status,
      shadow,
      stopped: payload.stopped === true,
      lastCycle: payload as unknown as EnergyCycle
    }
    void refreshFlows()
    if (changed) void refreshStatus()
  }
}

/** Starts the polling and the event stream for the first card that needs them. Pair with `releaseLive`. */
export function acquireLive(): void {
  users++
  if (users > 1) return
  lastEventAt = 0
  void load()
  pollTimer = setInterval(() => void poll(), REFRESH_INTERVAL)
  document.addEventListener('visibilitychange', onVisibility)
  source = oh.sse.connect('/rest/events?topics=openhab/energy/*', [], onEvent, () => {})
}

export function releaseLive(): void {
  users = Math.max(0, users - 1)
  if (users > 0) return
  if (pollTimer) clearInterval(pollTimer)
  pollTimer = null
  if (throttleTimer) clearTimeout(throttleTimer)
  throttleTimer = null
  document.removeEventListener('visibilitychange', onVisibility)
  if (source) oh.sse.close(source as never)
  source = null
}
