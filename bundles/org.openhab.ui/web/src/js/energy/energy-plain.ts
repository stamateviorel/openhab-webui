import type { EngineState } from './energy-live'
import { actionVerb, isNumber } from './energy-format'
import type { EnergyDecision } from './energy-types'
import type { HistoryTotals } from './history-types'

export type ManagerId = 'stopped' | 'watching' | 'notConnected' | 'automatic' | 'partial'

export interface PlainManager {
  id: ManagerId
  /** Devices the manager switches. */
  devices?: number
  total?: number
}

/** What the energy manager is doing. `partial` is how many devices are handed over while others are still watched. */
export function managerLine(state: EngineState, devices: number, partial?: { live: number; total: number } | null): PlainManager {
  if (state === 'stopped') return { id: 'stopped' }
  if (state === 'shadow') return { id: 'watching' }
  if (state === 'idle') return { id: 'notConnected' }
  if (partial) return { id: 'partial', devices: partial.live, total: partial.total }
  return { id: 'automatic', devices }
}

export type LevelChip = { index: 0 | 1 | 2 | 3; color: string; icon: string }

const LEVEL_CHIPS: LevelChip[] = [
  { index: 0, color: 'gray', icon: 'hand_raised_fill' },
  { index: 1, color: 'blue', icon: 'checkmark_circle_fill' },
  { index: 2, color: 'green', icon: 'bolt_fill' },
  { index: 3, color: 'orange', icon: 'sun_max_fill' }
]

/** The chip for an energy level index (see `levelIndex`); null for an unknown level or when levels are not set up. */
export function levelChip(index: number, configured: boolean): LevelChip | null {
  return configured ? (LEVEL_CHIPS[index] ?? null) : null
}

export type TileId = 'solar' | 'bought' | 'sold' | 'own'

export interface PlainTile {
  id: TileId
  kWh?: number
  /** The price paid or received; only when prices are known. */
  money?: number
  /** 0 to 1. */
  fraction?: number
}

/** The tiles of a period; a figure the site has none for leaves its tile out. */
export function todayTiles(totals: HistoryTotals | null | undefined): PlainTile[] {
  if (!totals) return []
  const tiles: PlainTile[] = []
  if (isNumber(totals.solar)) tiles.push({ id: 'solar', kWh: totals.solar })
  if (isNumber(totals.gridImport))
    tiles.push({ id: 'bought', kWh: totals.gridImport, ...(isNumber(totals.cost) ? { money: totals.cost } : {}) })
  if (isNumber(totals.gridExport) && totals.gridExport > 0) {
    tiles.push({ id: 'sold', kWh: totals.gridExport, ...(isNumber(totals.compensation) ? { money: totals.compensation } : {}) })
  }
  if (isNumber(totals.selfSufficiency)) tiles.push({ id: 'own', fraction: totals.selfSufficiency })
  return tiles
}

export type TimelineVerb = 'on' | 'off' | 'current' | 'power' | 'mode' | 'hold' | 'pause' | 'stop' | 'failed'
export type ReasonId = 'spareSolar' | 'fuse' | 'text'

export interface TimelineEntry {
  key: string
  time: string
  name: string
  verb: TimelineVerb
  /** `true` when the manager only watched: the sentence says what it would have done. */
  watching: boolean
  value: string
  reason: ReasonId | null
  reasonText: string
  icon: string
}

const ICONS: Record<TimelineVerb, string> = {
  on: 'power',
  off: 'power',
  current: 'speedometer',
  power: 'speedometer',
  mode: 'slider_horizontal_3',
  hold: 'pause_circle',
  pause: 'pause_circle_fill',
  stop: 'stop_circle_fill',
  failed: 'exclamationmark_triangle_fill'
}

function reasonOf(reason: string): { id: ReasonId | null; text: string } {
  const text = String(reason ?? '').trim()
  if (!text) return { id: null, text: '' }
  if (/surplus|solar|excess/i.test(text)) return { id: 'spareSolar', text }
  if (/fuse|budget|peak|breaker/i.test(text)) return { id: 'fuse', text }
  return { id: 'text', text: text.replace(/\.$/, '') }
}

function startOfDay(ms: number): number {
  const day = new Date(ms)
  day.setHours(0, 0, 0, 0)
  return day.getTime()
}

/**
 * The things the manager did (or, in watch-only mode, would have done) on the day of `now`, newest first. Decisions that
 * changed nothing (superseded, deferred, withheld) are not listed. `units` gives the unit of a device's control item, so that
 * a stop reads as a pause for a current.
 */
export function timelineEntries(
  decisions: EnergyDecision[],
  names: Record<string, string>,
  units: Record<string, string>,
  now: number,
  /** Also what it did before today; the page lists only today. */
  anyDay: boolean = false
): TimelineEntry[] {
  const today = startOfDay(now)
  const entries: TimelineEntry[] = []
  for (const decision of decisions) {
    const at = Date.parse(decision.cycle)
    if (!Number.isFinite(at) || (!anyDay && (at < today || at > today + 86400000))) continue
    const status = String(decision.status).toUpperCase()
    if (!['APPLIED', 'SHADOWED', 'REJECTED', 'STOPPED'].includes(status)) continue
    const { id, value } = actionVerb(decision.action)
    let verb: TimelineVerb
    if (status === 'REJECTED') verb = 'failed'
    else if (id === 'stop') {
      const unit = String(units[decision.participantId] ?? '').trim()
      verb = unit === 'A' ? 'pause' : 'stop'
    } else if (id === 'on' || id === 'off' || id === 'current' || id === 'power' || id === 'mode') verb = id
    else verb = 'hold'
    const reason = reasonOf(decision.reason)
    entries.push({
      key: `${decision.participantId}@${decision.cycle}`,
      time: decision.cycle,
      name: decision.participantLabel || names[decision.participantId] || decision.participantId,
      verb,
      watching: decision.shadow === true || status === 'SHADOWED',
      value,
      reason: reason.id,
      reasonText: reason.text,
      icon: ICONS[verb]
    })
  }
  return entries.sort((a, b) => Date.parse(b.time) - Date.parse(a.time))
}

/** What an entry says in a sentence: "Turned Boiler on — spare solar". `t` is the translate function of the page. */
export function timelineSentence(entry: TimelineEntry, t: (key: string, params?: Record<string, string>) => string): string {
  const watch = entry.watching && entry.verb !== 'failed' ? '.watch' : ''
  let text = t(`energy.page.did.${entry.verb}${watch}`, { name: entry.name, value: entry.value })
  if (entry.reason === 'text') text += ` — ${entry.reasonText}`
  else if (entry.reason) text += ` — ${t('energy.page.reason.' + entry.reason)}`
  return text
}
