import { kindOf, profileOf, roleOf } from '@/assets/definitions/metadata/energy.js'

import { planMetadata, type MetadataChange } from './energy-diff'
import type { ConfigMap, ConfigValue, EnergyDeclaration } from './energy-files'
import { orderByPriority, prioritiesForOrder, PRIORITY_STEP } from './energy-priorities'

/** An Item as the wizard reads it from `/rest/items`. */
export interface SetupItem {
  name: string
  label?: string
  type?: string
  tags?: string[]
  groupNames?: string[]
  editable?: boolean
  state?: string
  stateDescription?: { pattern?: string; readOnly?: boolean }
  metadata?: Record<string, { value: string; config?: Record<string, unknown>; editable?: boolean }>
}

/** What an Item declares today. `editable` is false when the declaration comes from a file. */
export interface OriginalDeclaration extends EnergyDeclaration {
  editable: boolean
}

/** One Item with its (possibly new) declaration. The declaration holds every key, also those the wizard never shows. */
export interface Slot {
  item: string
  decl: EnergyDeclaration
}

export interface SetupDraft {
  grid: Slot | null
  pv: Slot[]
  battery: Slot | null
  devices: Slot[]
  /** The Items that had a place in the wizard when it opened; one that lost its place gets its declaration removed. */
  loaded: string[]
  /** The person dragged the device list, so the priorities are numbered anew. */
  reordered: boolean
}

export const SERVICE_ENGINE = 'org.openhab.core.energy'
export const SERVICE_PRICE = 'org.openhab.core.energy.price'
export const SERVICE_FORECAST = 'org.openhab.core.energy.forecast'
export const SETUP_SERVICES = [SERVICE_ENGINE, SERVICE_PRICE, SERVICE_FORECAST]

export const DEFAULT_VOLTAGE = 230

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function toConfig(config: Record<string, unknown> | undefined): ConfigMap {
  return clone((config ?? {}) as ConfigMap)
}

/** The energy declarations of the Items, keyed by Item name. */
export function originalsFromItems(items: SetupItem[]): Map<string, OriginalDeclaration> {
  const result = new Map<string, OriginalDeclaration>()
  for (const item of items) {
    const energy = item.metadata?.energy
    if (!energy) continue
    result.set(item.name, { value: String(energy.value ?? ''), config: toConfig(energy.config), editable: energy.editable !== false })
  }
  return result
}

function numberOf(value: ConfigValue): number | undefined {
  if (value === undefined || value === null || value === '') return undefined
  const n = Number(value)
  return Number.isFinite(n) ? n : undefined
}

/** Fills the wizard from what the site declares today. Declarations the wizard has no place for stay untouched. */
export function draftFromOriginals(originals: Map<string, OriginalDeclaration>): SetupDraft {
  const draft: SetupDraft = { grid: null, pv: [], battery: null, devices: [], loaded: [], reordered: false }
  const consumers: { name: string; priority?: ConfigValue; decl: EnergyDeclaration }[] = []
  for (const [name, original] of originals) {
    const decl: EnergyDeclaration = { value: original.value, config: clone(original.config) }
    const kind = kindOf(original.value)
    if (kind === 'provider') {
      const role = roleOf(original.config)
      if (role === 'grid' && !draft.grid) draft.grid = { item: name, decl }
      else if (role === 'pv') draft.pv.push({ item: name, decl })
      else if (role === 'battery' && !draft.battery) draft.battery = { item: name, decl }
      else continue
      draft.loaded.push(name)
    } else if (kind === 'consumer') {
      consumers.push({ name, priority: original.config.priority, decl })
      draft.loaded.push(name)
    }
  }
  draft.devices = orderByPriority(consumers.map((c) => ({ ...c, priority: numberOf(c.priority) }))).map((c) => ({
    item: c.name,
    decl: c.decl
  }))
  return draft
}

/** A slot for an Item: its own declaration when it already is of the same kind and role, a fresh one otherwise. */
export function slotFor(item: string, originals: Map<string, OriginalDeclaration>, value: 'provider' | 'consumer', role?: string): Slot {
  const original = originals.get(item)
  if (original && kindOf(original.value) === value && (value === 'consumer' || roleOf(original.config) === role)) {
    return { item, decl: { value: original.value, config: clone(original.config) } }
  }
  return { item, decl: { value, config: value === 'provider' ? { role } : {} } }
}

function setKey(config: ConfigMap, key: string, value: ConfigValue): void {
  if (value === undefined || value === null || value === '' || value === false) delete config[key]
  else config[key] = value
}

/**
 * Priorities in the device order, lower served first; `undefined` leaves the key out. The devices the site already
 * declares keep what they have, and a new device continues after the last priority. A drag numbers the whole list anew
 * in steps of ten, because the new order is what the person wants.
 */
export function assignPriorities(devices: Slot[], reordered: boolean, existing: string[] = []): (number | undefined)[] {
  if (reordered) {
    const numbers = prioritiesForOrder(devices.map((d) => d.item))
    return devices.map((d) => numbers[d.item])
  }
  let last = 0
  return devices.map((device) => {
    const current = numberOf(device.decl.config.priority)
    if (existing.includes(device.item) || current !== undefined) {
      if (current !== undefined) last = Math.max(last, current)
      return current
    }
    last += PRIORITY_STEP
    return last
  })
}

/** The declaration every Item gets once the draft is saved; `null` removes a declaration the wizard owned. */
export function desiredDeclarations(draft: SetupDraft): Map<string, EnergyDeclaration | null> {
  const result = new Map<string, EnergyDeclaration | null>()
  const put = (slot: Slot, role: 'grid' | 'pv' | 'battery'): void => {
    const config = clone(slot.decl.config)
    config.role = role
    result.set(slot.item, { value: 'provider', config })
  }
  if (draft.grid) put(draft.grid, 'grid')
  draft.pv.forEach((slot) => put(slot, 'pv'))
  if (draft.battery) put(draft.battery, 'battery')
  const priorities = assignPriorities(draft.devices, draft.reordered, draft.loaded)
  draft.devices.forEach((slot, index) => {
    const config = clone(slot.decl.config)
    setKey(config, 'priority', priorities[index])
    result.set(slot.item, { value: 'consumer', config })
  })
  for (const name of draft.loaded) if (!result.has(name)) result.set(name, null)
  return result
}

export interface PlannedMetadata extends MetadataChange {
  /** The declaration lives in a file, so it cannot be written through the API. */
  viaFile: boolean
}

/** The metadata changes the draft makes, each marked when a file defines the Item's existing declaration. */
export function planDraft(draft: SetupDraft, originals: Map<string, OriginalDeclaration>): PlannedMetadata[] {
  const desired = desiredDeclarations(draft)
  const before = new Map<string, EnergyDeclaration>()
  originals.forEach((o, name) => before.set(name, { value: o.value, config: o.config }))
  return planMetadata(before, desired).map((change) => ({ ...change, viaFile: originals.get(change.itemName)?.editable === false }))
}

/** Sets the invert flag of a provider: on when the Item counts the other way round, absent otherwise. */
export function setInvert(slot: Slot, invert: boolean): void {
  setKey(slot.decl.config, 'invert', invert)
}

export function isInverted(slot: Slot | null): boolean {
  const value = slot?.decl.config.invert
  return value === true || String(value).toLowerCase() === 'true'
}

/** Sets or clears a key of a slot's declaration; an empty value removes the key. */
export function setSlotKey(slot: Slot, key: string, value: ConfigValue): void {
  setKey(slot.decl.config, key, value)
}

/** The Items a slot reads in addition to its own: phase readings, state of charge, control, measurement and energy meters. */
export function referencedItems(slot: Slot): string[] {
  const c = slot.decl.config
  return ['phase1', 'phase2', 'phase3', 'soc', 'control', 'measure', 'ready', 'meter', 'returnMeter']
    .map((k) => String(c[k] ?? ''))
    .filter(Boolean)
}

// ---- site settings -------------------------------------------------------------------------------------------------

/** A per-phase budget text such as `1:5750,2:5750,3:5750` as phase numbers and watts. */
export function parsePhaseBudgets(text: ConfigValue): { phase: number; watts: number }[] {
  return String(text ?? '')
    .split(',')
    .map((part) => part.trim().split(':'))
    .filter((p) => p.length === 2)
    .map(([phase, watts]) => ({ phase: Number(phase), watts: Number(watts) }))
    .filter((p) => Number.isInteger(p.phase) && p.phase >= 1 && p.phase <= 3 && Number.isFinite(p.watts))
}

/** The per-phase budget text for a main fuse: every phase may draw the fuse current at the nominal voltage. */
export function phaseBudgetsFor(phases: number, fuseAmps: number, voltage: number = DEFAULT_VOLTAGE): string {
  const watts = Math.round(fuseAmps * voltage)
  return Array.from({ length: Math.min(Math.max(phases, 1), 3) }, (_, i) => `${i + 1}:${watts}`).join(',')
}

/** Reads a per-phase budget back as phases and fuse current, when every phase has the same budget. */
export function fuseFromBudgets(text: ConfigValue, voltage: number = DEFAULT_VOLTAGE): { phases: number; fuseAmps: number } | null {
  const budgets = parsePhaseBudgets(text)
  const first = budgets[0]
  if (!first || budgets.some((b) => b.watts !== first.watts)) return null
  return { phases: budgets.length, fuseAmps: Math.round((first.watts / voltage) * 10) / 10 }
}

/** A forecast source entry `solar-production=<id>` of the sources list, or an empty text. */
export function solarForecastSource(sources: ConfigValue): string {
  const list = Array.isArray(sources) ? sources : String(sources ?? '').split(',')
  const entry = list.map((s) => String(s).trim()).find((s) => s.startsWith('solar-production='))
  return entry ? entry.slice('solar-production='.length) : ''
}

/** The sources list with the solar forecast source set or removed; the other roles stay as they are. */
export function withSolarForecastSource(sources: ConfigValue, id: string): string[] {
  const list = (Array.isArray(sources) ? sources : String(sources ?? '').split(',')).map((s) => String(s).trim()).filter(Boolean)
  const rest = list.filter((s) => !s.startsWith('solar-production='))
  return id.trim() ? [...rest, `solar-production=${id.trim()}`] : rest
}

// ---- plain-language summary ----------------------------------------------------------------------------------------

export interface SummaryLine {
  /** A key of the energy.setup.summary messages. */
  key: string
  params: Record<string, string | number>
}

function itemTitle(name: string, titles: Record<string, string>): string {
  return titles[name] || name
}

/**
 * What the energy manager will do, as message keys with their parameters so the page can translate them. `titles` maps
 * an Item name to the text people know it by.
 */
export function summaryLines(draft: SetupDraft, titles: Record<string, string> = {}): SummaryLine[] {
  const lines: SummaryLine[] = []
  if (draft.grid) lines.push({ key: 'grid', params: { item: itemTitle(draft.grid.item, titles) } })
  if (draft.pv.length) lines.push({ key: 'pv', params: { items: draft.pv.map((s) => itemTitle(s.item, titles)).join(', ') } })
  if (draft.battery) {
    const control = String(draft.battery.decl.config.control ?? '')
    lines.push({ key: control ? 'batteryControlled' : 'battery', params: { item: itemTitle(draft.battery.item, titles) } })
  }
  const steered = draft.devices.filter((d) => !isHandsOff(d))
  const watched = draft.devices.filter((d) => isHandsOff(d))
  steered.forEach((device, index) => {
    const config = device.decl.config
    const profile = profileOf(config) ?? 'simple'
    const hold =
      profile === 'controllable' &&
      String(config.belowMinimum ?? '')
        .trim()
        .toLowerCase() === 'hold'
    lines.push({
      key: hold ? 'device.controllable.hold' : `device.${profile}`,
      params: {
        position: index + 1,
        item: itemTitle(device.item, titles),
        min: String(config.min ?? ''),
        max: String(config.max ?? ''),
        modes: String(config.modes ?? '').replace(/\s*,\s*/g, ', ')
      }
    })
  })
  watched.forEach((device) => lines.push({ key: 'device.handsOff', params: { item: itemTitle(device.item, titles) } }))
  return lines
}

function isHandsOff(slot: Slot): boolean {
  const value = slot.decl.config.handsOff
  return value === true || String(value).toLowerCase() === 'true'
}

/**
 * A first declaration for an Item that becomes a device: the profile that fits its type and, for an Item that can only
 * be read, hands-off with the Item as its own measurement.
 */
export function deviceDefaults(item: SetupItem): EnergyDeclaration {
  const type = item.type ?? ''
  const semantics = item.metadata?.semantics?.value ?? ''
  const readOnly =
    item.stateDescription?.readOnly === true || (item.tags ?? []).includes('Measurement') || semantics.includes('Measurement')
  const config: ConfigMap = {}
  if (type === 'String') config.profile = 'mode'
  else if (type === 'Dimmer' || (type.startsWith('Number') && !readOnly)) config.profile = 'controllable'
  else config.profile = 'simple'
  if (readOnly) {
    config.handsOff = true
    config.measure = item.name
  }
  return { value: 'consumer', config }
}

/** Every Item the draft already uses, in any place, so a second place does not offer it again. */
export function usedItems(draft: SetupDraft): Set<string> {
  const names = new Set<string>()
  for (const slot of [...(draft.grid ? [draft.grid] : []), ...draft.pv, ...(draft.battery ? [draft.battery] : []), ...draft.devices]) {
    names.add(slot.item)
    referencedItems(slot).forEach((name) => names.add(name))
  }
  return names
}

/**
 * Takes the written declarations into the draft, so that what was saved is the draft's own state: the priorities a new
 * device was given, and a drag that has been applied, no longer count as open changes.
 */
export function commitDeclarations(draft: SetupDraft, written: string[]): void {
  const desired = desiredDeclarations(draft)
  const take = (slot: Slot): void => {
    const decl = desired.get(slot.item)
    if (decl && written.includes(slot.item)) slot.decl = decl
  }
  if (draft.grid) take(draft.grid)
  draft.pv.forEach(take)
  if (draft.battery) take(draft.battery)
  draft.devices.forEach(take)
  if (draft.devices.every((d) => written.includes(d.item))) draft.reordered = false
}
