import type { ConfigMap, ConfigValue } from './energy-files'
import type { EnergyStatus } from './energy-types'

/** The sink that sends commands to the control Items of the devices. */
export const ITEM_SINK = 'item'

export type EngineState = 'stopped' | 'shadow' | 'idle' | 'live' | 'active'

/**
 * What the engine really does. `idle` is live without a command target (it only logs); `active` is the state of a core
 * that does not report `actuating`, where nothing more is known than that shadow mode is off.
 */
export function engineState(status: Pick<EnergyStatus, 'shadow' | 'stopped' | 'actuating'>): EngineState {
  if (status.stopped) return 'stopped'
  if (status.shadow) return 'shadow'
  if (status.actuating === undefined) return 'active'
  return status.actuating ? 'live' : 'idle'
}

/** The note says what the one fix is, in the one case that has an obvious one: the command target is not set. */
export function canFixSink(status: Pick<EnergyStatus, 'actuationNote'>): boolean {
  return /actuationSink/.test(status.actuationNote ?? '')
}

function isOff(value: ConfigValue | undefined): boolean {
  return value === false || String(value ?? '').toLowerCase() === 'false'
}

function isEmpty(value: ConfigValue | undefined): boolean {
  return value === undefined || value === null || String(value).trim() === ''
}

/** Whether shadow mode is on in a configuration; it is when the key is absent. */
export function shadowOn(config: ConfigMap): boolean {
  return !isOff(config.shadow)
}

/** A list setting as the REST API serves it (a list) or as a person typed it (comma separated). */
export function idList(value: ConfigValue | undefined): string[] {
  const parts = Array.isArray(value) ? value : String(value ?? '').split(',')
  return [...new Set(parts.map((part) => String(part).trim()).filter(Boolean))]
}

/**
 * Turns shadow mode off or on. Going live also points the command target at the Items when none is set, because without
 * one the engine decides but never switches. Going back to shadow leaves the target as it is, except in a draft: with the
 * `saved` configuration given, a target that this draft set is taken back, so switching there and back changes nothing.
 */
export function withShadow(config: ConfigMap, on: boolean, saved?: ConfigMap): ConfigMap {
  const next = { ...config }
  if (on) {
    next.shadow = true
    if (saved && isEmpty(saved.actuationSink) && next.actuationSink === ITEM_SINK) delete next.actuationSink
  } else {
    next.shadow = false
    if (isEmpty(next.actuationSink)) next.actuationSink = ITEM_SINK
  }
  return next
}

/** A device is live when shadow mode is off and the device is not on the list of devices kept in shadow mode. */
export function deviceLive(config: ConfigMap, id: string): boolean {
  return !shadowOn(config) && !idList(config.shadowedParticipants).includes(id)
}

/**
 * Hands one device over, or takes it back. While shadow mode is on, handing over the first device turns it off for
 * the site and keeps every other device in shadow mode, so only the chosen one is switched. `ids` are all devices.
 */
export function withDeviceLive(config: ConfigMap, ids: string[], id: string, live: boolean): ConfigMap {
  let next = { ...config }
  let kept = idList(next.shadowedParticipants)
  if (live) {
    if (shadowOn(next)) {
      next = withShadow(next, false)
      kept = ids.filter((other) => other !== id)
    } else {
      kept = kept.filter((other) => other !== id)
    }
  } else if (!kept.includes(id)) {
    kept = [...kept, id]
  }
  if (kept.length) next.shadowedParticipants = kept
  else delete next.shadowedParticipants
  return next
}

/**
 * How many of the devices the energy manager may switch it really switches: those not kept in shadow mode. `null` while
 * the site is not live, or when every device or none is handed over, since the banner for shadow mode or none says that.
 */
export function partlyLive(config: ConfigMap, ids: string[]): { live: number; total: number } | null {
  if (shadowOn(config)) return null
  const live = ids.filter((id) => deviceLive(config, id)).length
  return live > 0 && live < ids.length ? { live, total: ids.length } : null
}

/** Whether a surplus threshold is set on the level service; without one a solar surplus never raises the level. */
export function levelThresholdsSet(config: ConfigMap): boolean {
  return !isEmpty(config.encouragedFrom) || !isEmpty(config.overcapacityFrom)
}
