import { profileOf } from '@/assets/definitions/metadata/energy.js'

import type { ConfigMap, ConfigValue, EnergyDeclaration } from './energy-files'
import { dayNightOf } from './energy-prices'
import { PRIORITY_STEP } from './energy-priorities'
import { fuseFromBudgets, DEFAULT_VOLTAGE, deviceDefaults, type SetupItem } from './energy-setup'

/** The fuse sizes people have at home, offered as buttons. */
export const FUSE_AMPS = [16, 20, 25, 32, 40, 50, 63]

/** A text key below `energy.setup.` with the values it needs; the page translates it. */
export interface Sentence {
  key: string
  params: Record<string, string | number>
}

function numberOf(value: ConfigValue | undefined): number | undefined {
  if (value === undefined || value === null || value === '') return undefined
  const n = Number(value)
  return Number.isFinite(n) ? n : undefined
}

/** What a main fuse lets through, in watts: every phase carries the fuse current at the nominal voltage. */
export function fuseWatts(phases: number, amps: number, voltage: number = DEFAULT_VOLTAGE): number {
  return Math.round(Math.min(Math.max(phases, 1), 3) * amps * voltage)
}

/** Watts as people say it: 17 kW from 10 kW up, 9.2 kW below. */
export function kilowatts(watts: number): string {
  const kw = watts / 1000
  return `${kw >= 10 ? Math.round(kw) : Math.round(kw * 10) / 10} kW`
}

/** The fuse as it is printed on the meter box: `3 × 25 A`. */
export function fuseLabel(phases: number, amps: number): string {
  return `${phases} × ${amps} A`
}

export type FuseState =
  | { kind: 'none' }
  | { kind: 'fuse'; phases: number; amps: number; watts: number }
  | { kind: 'custom'; watts?: number }

/** The nominal voltage of the site, or the default. */
export function voltageOf(config: ConfigMap): number {
  return numberOf(config.nominalVoltage) && Number(config.nominalVoltage) > 0 ? Number(config.nominalVoltage) : DEFAULT_VOLTAGE
}

/** How many phases the engine counts for its fuse: those with a current Item, or three. */
function limitPhases(config: ConfigMap, amps: number, voltage: number): number {
  const items = String(config.phaseCurrentItems ?? '')
    .split(',')
    .filter((entry) => /^\s*\d+\s*:/.test(entry))
  if (items.length) return Math.min(items.length, 3)
  // a single phase is told by the total the wizard writes beside the fuse, because the engine would count three
  const budget = numberOf(config.budget)
  return budget !== undefined && Math.abs(budget - fuseWatts(1, amps, voltage)) <= 1 ? 1 : 3
}

/**
 * The main fuse the engine settings describe. The main fuse per phase (`phaseCurrentLimit`) comes first; older settings
 * that only hold power limits are recognised when every phase has the same budget, or when the total fits a common fuse.
 * Anything else is a custom limit that the page leaves alone until a fuse is chosen.
 */
export function fuseFromConfig(config: ConfigMap): FuseState {
  const voltage = voltageOf(config)
  const limit = numberOf(config.phaseCurrentLimit)
  if (limit !== undefined && limit > 0) {
    const phases = limitPhases(config, limit, voltage)
    return { kind: 'fuse', phases, amps: limit, watts: fuseWatts(phases, limit, voltage) }
  }
  const budget = numberOf(config.budget)
  const perPhase = fuseFromBudgets(config.phaseBudgets, voltage)
  if (perPhase) {
    const watts = fuseWatts(perPhase.phases, perPhase.fuseAmps, voltage)
    if (budget === undefined || Math.abs(budget - watts) <= 1)
      return { kind: 'fuse', phases: perPhase.phases, amps: perPhase.fuseAmps, watts }
    return { kind: 'custom', watts: budget }
  }
  if (config.phaseBudgets !== undefined && String(config.phaseBudgets).trim() !== '') return { kind: 'custom', watts: budget }
  if (budget === undefined) return { kind: 'none' }
  for (const phases of [3, 1]) {
    const amps = FUSE_AMPS.find((a) => Math.abs(fuseWatts(phases, a, voltage) - budget) <= 1)
    if (amps) return { kind: 'fuse', phases, amps, watts: budget }
  }
  return { kind: 'custom', watts: budget }
}

/**
 * Writes a fuse into the engine settings as the main fuse per phase; the engine works out the total from it. The engine
 * counts three phases, so a single phase also gets its total, unless the settings already held a total of their own:
 * `ownsBudget` is false then, and a total or per-phase limits set before are never changed here.
 */
export function applyFuse(config: ConfigMap, phases: number, amps: number, ownsBudget: boolean = true): void {
  config.phaseCurrentLimit = amps
  if (!ownsBudget) return
  if (phases === 1) config.budget = fuseWatts(1, amps, voltageOf(config))
  else delete config.budget
}

/** The power limits set beside the fuse, which win over it: a total, and limits per phase. */
export function fuseOverrides(config: ConfigMap, ownsBudget: boolean): { budget?: number; phaseBudgets?: string } {
  const overrides: { budget?: number; phaseBudgets?: string } = {}
  const budget = numberOf(config.budget)
  if (!ownsBudget && budget !== undefined) overrides.budget = budget
  const phaseBudgets = String(config.phaseBudgets ?? '').trim()
  if (phaseBudgets) overrides.phaseBudgets = phaseBudgets
  return overrides
}

/** Whether a total the settings had before the wizard is theirs to keep. */
export function hadOwnBudget(original: ConfigMap): boolean {
  return numberOf(original.budget) !== undefined
}

/** Takes the fuse limits out of the engine settings. */
export function clearFuse(config: ConfigMap): void {
  delete config.phaseCurrentLimit
  delete config.budget
  delete config.phaseBudgets
}

// ---- wizard steps --------------------------------------------------------------------------------------------------

export interface Goals {
  save: boolean
  protect: boolean
}

export type StepName = 'goals' | 'grid' | 'prices' | 'solar' | 'battery' | 'fuse' | 'devices' | 'objective' | 'review'

/**
 * The questions to ask: the fuse only when the installation is to be protected, what power costs and the goal only when
 * saving is.
 */
export function wizardSteps(goals: Goals, objectiveAvailable: boolean = true, pricesAvailable: boolean = true): StepName[] {
  return [
    'goals',
    'grid',
    ...(goals.save && pricesAvailable ? (['prices'] as const) : []),
    'solar',
    'battery',
    ...(goals.protect ? (['fuse'] as const) : []),
    'devices',
    ...(goals.save && objectiveAvailable ? (['objective'] as const) : []),
    'review'
  ]
}

export const OBJECTIVES = ['cost', 'self-consumption', 'carbon'] as const
export type Objective = (typeof OBJECTIVES)[number]

/** The goal the settings name; the engine optimises for cost when none is set. */
export function objectiveOf(config: ConfigMap): Objective {
  const value = String(config.objective ?? '').trim()
  return (OBJECTIVES as readonly string[]).includes(value) ? (value as Objective) : 'cost'
}

/** Sets the goal; the default is left out, because a setting only names what differs. */
export function setObjective(config: ConfigMap, value: Objective, saved: ConfigMap = {}): void {
  if (value === 'cost' && (saved.objective === undefined || saved.objective === '')) delete config.objective
  else config.objective = value
}

// ---- devices -------------------------------------------------------------------------------------------------------

export type DeviceKind = 'charger' | 'boiler' | 'heatpump' | 'washer' | 'dishwasher' | 'pool' | 'other'

export const DEVICE_KINDS: { value: DeviceKind; icon: string }[] = [
  { value: 'charger', icon: 'car_fill' },
  { value: 'boiler', icon: 'flame_fill' },
  { value: 'heatpump', icon: 'thermometer' },
  { value: 'washer', icon: 'drop_fill' },
  { value: 'dishwasher', icon: 'sparkles' },
  { value: 'pool', icon: 'wind' },
  { value: 'other', icon: 'plus_circle' }
]

/** The current range of a typical home charger: 6 A is the least a car accepts, 16 A the most most chargers allow. */
export const CHARGER_MIN = '6 A'
export const CHARGER_MAX = '16 A'

/** The phases a device draws on, as the buttons of the wizard: one phase (which one), all three, or anything else. */
export type PhaseChoice = { kind: 'none' } | { kind: 'one'; phase: number } | { kind: 'three' } | { kind: 'other'; text: string }

export function phaseChoice(value: ConfigValue | undefined): PhaseChoice {
  const text = String(value ?? '').trim()
  if (!text) return { kind: 'none' }
  const phases = [...new Set(text.split(/[,;\s]+/).filter(Boolean))].sort()
  if (phases.length === 1 && /^[123]$/.test(phases[0])) return { kind: 'one', phase: Number(phases[0]) }
  if (phases.join(',') === '1,2,3') return { kind: 'three' }
  return { kind: 'other', text }
}

/** Writes the phases chosen with the wizard buttons. */
export function setPhaseChoice(config: ConfigMap, choice: PhaseChoice): void {
  if (choice.kind === 'one') config.phases = String(choice.phase)
  else if (choice.kind === 'three') config.phases = '1,2,3'
  else if (choice.kind === 'other') config.phases = choice.text
  else delete config.phases
}

/** What the device can be told, picked from the kind and from the Item the person chose for it. */
export function deviceForKind(kind: DeviceKind, item: SetupItem): EnergyDeclaration {
  const decl = deviceDefaults(item)
  const config = decl.config
  const readOnly = config.handsOff === true
  if (readOnly) return decl
  const numeric = config.profile === 'controllable'
  const text = config.profile === 'mode'
  switch (kind) {
    case 'charger':
      if (numeric) {
        config.profile = 'controllable'
        // a charger Item in watts or percent would not take a current; its range is left for the person to type
        if (/^Number(?::ElectricCurrent)?$/.test(item.type ?? '')) {
          config.min ??= CHARGER_MIN
          config.max ??= CHARGER_MAX
        }
      }
      break
    case 'boiler':
    case 'pool':
      if (!numeric && !text) config.profile = 'simple'
      break
    case 'heatpump':
      break
    case 'washer':
    case 'dishwasher':
      config.profile = 'batch'
      break
    default:
      break
  }
  return decl
}

/** The icon of a device, from the profile its declaration has. */
export function deviceIcon(profile: string | null | undefined): string {
  return { simple: 'power', controllable: 'slider_horizontal_3', batch: 'timer', mode: 'gearshape_fill' }[String(profile)] ?? 'power'
}

/** What a device does, as a key of the `energy.setup.device.` messages. `fuseLimited` adds that the fuse limit is kept. */
export function deviceSentence(config: ConfigMap, fuseLimited: boolean = false): Sentence {
  const tail = fuseLimited ? '.fuse' : ''
  const handsOff = config.handsOff === true || String(config.handsOff).toLowerCase() === 'true'
  if (handsOff) return { key: 'watched', params: {} }
  const profile = profileOf(config)
  switch (profile) {
    case 'simple': {
      const level = String(config.level ?? '')
        .trim()
        .toLowerCase()
      const word = level === 'encouraged' || level === 'overcapacity' ? 'good' : level === 'normal' ? 'normal' : 'solar'
      return { key: `simple.${word}`, params: {} }
    }
    case 'controllable': {
      const hold =
        String(config.belowMinimum ?? '')
          .trim()
          .toLowerCase() === 'hold'
      const min = String(config.min ?? '').trim()
      const max = String(config.max ?? '').trim()
      const range = min && max ? '.range' : ''
      return { key: `controllable${hold ? '.hold' : ''}${range}${tail}`, params: { min, max } }
    }
    case 'batch':
      return { key: 'batch', params: {} }
    case 'mode':
      return { key: 'mode', params: {} }
    default:
      return { key: 'unknown', params: {} }
  }
}

// ---- the settings page ---------------------------------------------------------------------------------------------

export interface SetupFacts {
  /** The roles of the energy sources that are set up. */
  roles: string[]
  fuse: FuseState
  devices: number
}

/** The parts of "Solar ✓ · Grid ✓ · Battery ✓ · Main fuse 3 × 25 A · 4 devices"; a source that is missing is left out. */
export function settingsSummary(facts: SetupFacts): Sentence[] {
  const parts: Sentence[] = []
  for (const role of ['pv', 'grid', 'battery']) if (facts.roles.includes(role)) parts.push({ key: `source.${role}`, params: {} })
  if (facts.fuse.kind === 'fuse') parts.push({ key: 'fuse', params: { fuse: fuseLabel(facts.fuse.phases, facts.fuse.amps) } })
  else if (facts.fuse.kind === 'custom' && facts.fuse.watts)
    parts.push({ key: 'fuse.limit', params: { power: kilowatts(facts.fuse.watts) } })
  parts.push({ key: facts.devices === 1 ? 'devices.one' : 'devices', params: { count: facts.devices } })
  return parts
}

/** The line under the setup card: what the manager does now. `managed` are the devices it may switch. */
export function managerLine(state: string, managed: number, total: number): Sentence {
  if (state === 'stopped') return { key: 'manager.stopped', params: {} }
  if (state === 'idle') return { key: 'manager.idle', params: {} }
  if (state === 'shadow' || managed === 0) return { key: 'manager.watching', params: {} }
  if (managed < total) return { key: 'manager.partly', params: { count: managed, total } }
  return { key: managed === 1 ? 'manager.automatic.one' : 'manager.automatic', params: { count: managed } }
}

/** The reason a device may need a look, in one plain sentence; the engine's own wording is shortened to its first part. */
export function attentionText(reason: string | undefined): string {
  const first = String(reason ?? '')
    .split(/[.;\n]/)[0]
    .trim()
  return first
}

/** The sentences of the last wizard step about the main fuse and the goal. */
export function siteSentences(config: ConfigMap, objective: ConfigMap, goals: Goals): Sentence[] {
  const lines: Sentence[] = []
  if (goals.protect) {
    const fuse = fuseFromConfig(config)
    if (fuse.kind === 'fuse')
      lines.push({ key: 'review.fuse', params: { fuse: fuseLabel(fuse.phases, fuse.amps), power: kilowatts(fuse.watts) } })
    else if (fuse.kind === 'custom' && fuse.watts) lines.push({ key: 'review.fuse.limit', params: { power: kilowatts(fuse.watts) } })
  }
  if (goals.save) lines.push({ key: `review.goal.${objectiveOf(objective)}`, params: {} })
  return lines
}

/** Semantic equipment tags that name the kind of a device, checked before the name. */
const KIND_TAGS: [string, DeviceKind][] = [
  ['EVSE', 'charger'],
  ['Car', 'charger'],
  ['Vehicle', 'charger'],
  ['Boiler', 'boiler'],
  ['WaterHeater', 'boiler'],
  ['HeatPump', 'heatpump'],
  ['Dishwasher', 'dishwasher'],
  ['WashingMachine', 'washer'],
  ['Dryer', 'washer'],
  ['SwimmingPool', 'pool'],
  ['PoolHeater', 'pool'],
  // a battery or an inverter is a source, never a device: its name must not make it a charger
  ['Battery', 'other'],
  ['Inverter', 'other']
]

const KIND_WORDS: [RegExp, DeviceKind][] = [
  [/\b(?:ev|evse|car|ocpp|wall ?box|e?charger|charging|charge ?point|laad\w*)\d*\b/, 'charger'],
  [/\b(?:boiler|water ?heater|dhw|geyser)\d*\b/, 'boiler'],
  [/\b(?:heat ?pump|warmtepomp|hvac)\d*\b/, 'heatpump'],
  [/\b(?:dish ?washer|dishwash|vaatwas(?:ser|machine)?)\d*\b/, 'dishwasher'],
  [/\b(?:wash(?:er|ing)?(?: ?machine)?|dryer|laundry|was ?machine|droger)\d*\b/, 'washer'],
  [/\b(?:pool|swimming ?pool|zwembad)\d*\b/, 'pool']
]

/** The words of a name or label: `EVCharger_Current3` reads as `ev charger current3`. */
function wordsOf(text: string): string {
  return text
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/[^A-Za-z\d]+/g, ' ')
    .toLowerCase()
    .trim()
}

function tagsOf(item: { tags?: string[]; metadata?: { semantics?: { value?: string } } }): string[] {
  // a semantic tag id is the path of its parents, `Equipment_HVAC_HeatPump`
  return [...(item.tags ?? []), ...String(item.metadata?.semantics?.value ?? '').split('_')].filter(Boolean)
}

/**
 * The kind of device an Item belongs to, to suggest it for an Item the wizard found: from the semantic equipment tag of
 * the Item or of the Groups it is in, else from whole words of its label and name.
 */
export function guessKind(
  item: { name: string; label?: string; tags?: string[]; groupNames?: string[]; metadata?: { semantics?: { value?: string } } },
  items: { name: string; tags?: string[]; metadata?: { semantics?: { value?: string } } }[] = []
): DeviceKind {
  const groups = (item.groupNames ?? []).map((name) => items.find((i) => i.name === name)).filter((g) => g !== undefined)
  for (const owner of [item, ...groups]) {
    const tags = tagsOf(owner)
    const found = KIND_TAGS.find(([tag]) => tags.includes(tag))
    if (found) return found[1]
  }
  const text = wordsOf(`${item.label ?? ''} ${item.name}`)
  return KIND_WORDS.find(([words]) => words.test(text))?.[1] ?? 'other'
}

/**
 * The priorities that change when a device moves up or down in the order of who gets spare power first. Every device
 * is numbered anew in steps of ten, and only those whose number differs from what they have are returned.
 */
export function priorityChanges(
  order: { id: string; priority?: number | string | null }[],
  index: number,
  delta: number
): Record<string, number> {
  const to = index + delta
  if (index < 0 || index >= order.length || to < 0 || to >= order.length) return {}
  const ids = order.map((entry) => entry.id)
  ids.splice(to, 0, ids.splice(index, 1)[0])
  const changes: Record<string, number> = {}
  ids.forEach((id, i) => {
    const wanted = (i + 1) * PRIORITY_STEP
    const have = Number(order.find((entry) => entry.id === id)?.priority)
    if (have !== wanted) changes[id] = wanted
  })
  return changes
}

// ---- the small wizards ---------------------------------------------------------------------------------------------

/** A price per kWh in the currency of the site, with as many decimals as it needs up to four. */
export function formatPrice(value: number, currency: string = 'EUR'): string {
  const code = /^[A-Za-z]{3}$/.test(currency) ? currency.toUpperCase() : 'EUR'
  return new Intl.NumberFormat('en', { style: 'currency', currency: code, minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(
    value
  )
}

/** What the person pays and gets back for power, as sentences of the `energy.setup.price.` messages. */
export function priceSentences(config: ConfigMap, titles: Record<string, string> = {}): Sentence[] {
  const currency = String(config.currency ?? '') || 'EUR'
  const lines: Sentence[] = []
  const fixed = numberOf(config.fixedPrice)
  const item = String(config.item ?? '').trim()
  const dayNight = dayNightOf(config)
  if (item) lines.push({ key: 'price.buy.item', params: { item: titles[item] || item } })
  else if (dayNight?.day !== undefined && dayNight.night !== undefined)
    lines.push({
      key: 'price.buy.daynight',
      params: {
        day: formatPrice(dayNight.day, currency),
        night: formatPrice(dayNight.night, currency),
        from: dayNight.from,
        to: dayNight.to
      }
    })
  else if (fixed !== undefined) lines.push({ key: 'price.buy.fixed', params: { price: formatPrice(fixed, currency) } })
  else lines.push({ key: 'price.buy.none', params: {} })
  const feedFixed = numberOf(config.feedInFixedPrice)
  const feedItem = String(config.feedInItem ?? '').trim()
  if (feedItem) lines.push({ key: 'price.sell.item', params: { item: titles[feedItem] || feedItem } })
  else if (feedFixed !== undefined) lines.push({ key: 'price.sell.fixed', params: { price: formatPrice(feedFixed, currency) } })
  else lines.push({ key: 'price.sell.none', params: {} })
  return lines
}

/**
 * The priorities that give a new device its place in the list of who gets spare power first: `position` 0 is first. The
 * whole list is numbered anew in steps of ten and only the numbers that differ are returned, the new device always.
 */
export function placeNewDevice(
  order: { id: string; priority?: number | string | null }[],
  id: string,
  position: number
): Record<string, number> {
  const ids = order.map((entry) => entry.id)
  ids.splice(Math.min(Math.max(position, 0), ids.length), 0, id)
  const changes: Record<string, number> = {}
  ids.forEach((name, i) => {
    const wanted = (i + 1) * PRIORITY_STEP
    if (name === id || Number(order.find((entry) => entry.id === name)?.priority) !== wanted) changes[name] = wanted
  })
  return changes
}

export interface WouldHave {
  cycle: string
  status: string
  action: string
  participantId: string
  participantLabel?: string
  reason: string
}

/**
 * What the manager would have done while it only watched, as sentences, newest first. Only decisions of the last `hours`
 * that were worked out but not carried out count, and a device that would have been told the same thing again is listed once.
 */
export function wouldHaveDone(decisions: WouldHave[], now: number, hours: number = 12, limit: number = 8): Sentence[] {
  const from = now - hours * 3600000
  const lines: Sentence[] = []
  const last = new Map<string, string>()
  const sorted = [...decisions].sort((a, b) => Date.parse(a.cycle) - Date.parse(b.cycle))
  const entries: { at: number; line: Sentence }[] = []
  for (const d of sorted) {
    const at = Date.parse(d.cycle)
    if (!Number.isFinite(at) || at < from || String(d.status).toUpperCase() !== 'SHADOWED') continue
    const action = String(d.action ?? '').trim()
    if (last.get(d.participantId) === action) continue
    last.set(d.participantId, action)
    const m = /^(?:current|power|setpoint)\D*?([\d.]+\s*[A-Za-z]*)$/i.exec(action)
    const verb = /^on$/i.test(action) ? 'on' : /^off$/i.test(action) ? 'off' : /^stop/i.test(action) ? 'stop' : m ? 'set' : 'other'
    const reason = String(d.reason ?? '')
      .split(/[.;\n]/)[0]
      .trim()
    entries.push({
      at,
      line: {
        key: `would.${verb}${reason ? '.reason' : ''}`,
        params: { name: d.participantLabel || d.participantId, value: m?.[1] ?? '', reason }
      }
    })
  }
  entries.sort((a, b) => b.at - a.at)
  for (const e of entries.slice(0, limit)) lines.push(e.line)
  return lines
}

// ---- home battery --------------------------------------------------------------------------------------------------

export type BatteryStrategy = 'self-consumption' | 'price-aware'

/** How the engine runs the battery; it only stores spare solar unless told otherwise. */
export function batteryStrategyOf(config: ConfigMap): BatteryStrategy {
  return String(config.batteryStrategy ?? '').trim() === 'price-aware' ? 'price-aware' : 'self-consumption'
}

/** Sets the strategy; the default is left out unless the settings already name one. */
export function setBatteryStrategy(config: ConfigMap, value: BatteryStrategy, saved: ConfigMap = {}): void {
  if (value === 'self-consumption' && (saved.batteryStrategy === undefined || saved.batteryStrategy === '')) delete config.batteryStrategy
  else config.batteryStrategy = value
}

/**
 * What is wrong with the battery settings, as keys of the `energy.setup.battery.issue.` messages: each says what is wrong
 * and how to put it right.
 */
export function batteryIssues(config: ConfigMap): Sentence[] {
  const issues: Sentence[] = []
  const capacityText = String(config.batteryCapacity ?? '').trim()
  const capacity = numberOf(config.batteryCapacity)
  if (capacityText && (capacity === undefined || capacity <= 0)) issues.push({ key: 'capacity', params: { value: capacityText } })
  const reserveText = String(config.batteryReserveSoc ?? '').trim()
  const reserve = numberOf(config.batteryReserveSoc)
  if (reserveText && (reserve === undefined || reserve < 0 || reserve > 100))
    issues.push({ key: 'reserve', params: { value: reserveText } })
  if (batteryStrategyOf(config) === 'price-aware' && !capacityText) issues.push({ key: 'priceAware', params: {} })
  return issues
}
