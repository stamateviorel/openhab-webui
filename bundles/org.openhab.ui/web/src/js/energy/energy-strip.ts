import { batteryDirection, formatPower, gridDirection, isNumber } from './energy-format'
import { batterySoc } from './energy-flow'
import type { EnergyFlows, EnergyParticipant } from './energy-types'

export type StripChipId = 'grid' | 'pv' | 'battery' | 'home'

export interface StripChip {
  id: StripChipId
  icon: string
  tone: string
  /** A word such as Buying, shown only when there is room. */
  label: string
  value: string
  arrow: 'up' | 'down' | null
}

export interface StripWords {
  import: string
  export: string
}

/** Flows older than this are not shown: the engine has stopped reporting. */
export const STALE_MS = 5 * 60 * 1000

const WIDE_PX = 14
const GAP_PX = 6
const CHAR_PX = 7.2
const CHIP_PAD_PX = 18

/** Chips in the order they are dropped from the end when the strip is narrow. */
const KEEP_ORDER: StripChipId[] = ['grid', 'pv', 'battery', 'home']

function hasRole(participants: EnergyParticipant[], role: string): boolean {
  return participants.some((p) => p.type === 'provider' && String(p.role).toLowerCase() === role)
}

/** Whether the flows are recent enough to show. A missing or unreadable timestamp counts as recent. */
export function isFresh(flows: Pick<EnergyFlows, 'timestamp'> | null, now: number = Date.now()): boolean {
  if (!flows) return false
  const time = Date.parse(flows.timestamp)
  return Number.isNaN(time) || now - time <= STALE_MS
}

/** The chips of the strip: only the parts the site has and has a reading for. */
export function stripChips(flows: EnergyFlows | null, participants: EnergyParticipant[], words: StripWords, locale?: string): StripChip[] {
  if (!flows) return []
  const chips: StripChip[] = []
  if (hasRole(participants, 'grid') && isNumber(flows.grid)) {
    const direction = gridDirection(flows.grid)
    chips.push({
      id: 'grid',
      icon: 'bolt_fill',
      tone: direction,
      label: direction === 'idle' ? '' : words[direction],
      value: formatPower(Math.abs(flows.grid), locale),
      arrow: null
    })
  }
  if (hasRole(participants, 'pv') && isNumber(flows.pv)) {
    chips.push({ id: 'pv', icon: 'sun_max_fill', tone: 'pv', label: '', value: formatPower(Math.max(0, flows.pv), locale), arrow: null })
  }
  if (hasRole(participants, 'battery') && isNumber(flows.battery)) {
    const soc = batterySoc(flows, participants)
    const direction = batteryDirection(flows.battery)
    const power = formatPower(Math.abs(flows.battery), locale)
    chips.push({
      id: 'battery',
      icon: 'battery_100',
      tone: 'battery',
      label: '',
      value: soc === null ? power : `${Math.round(soc)} %`,
      arrow: direction === 'charging' ? 'up' : direction === 'discharging' ? 'down' : null
    })
  }
  if (isNumber(flows.house)) {
    chips.push({
      id: 'home',
      icon: 'house_fill',
      tone: 'home',
      label: '',
      value: formatPower(Math.max(0, flows.house), locale),
      arrow: null
    })
  }
  return chips
}

function chipWidth(chip: StripChip, withWords: boolean): number {
  const chars = chip.value.length + (withWords && chip.label ? chip.label.length + 1 : 0)
  return WIDE_PX + (chip.arrow ? WIDE_PX : 0) + chars * CHAR_PX + CHIP_PAD_PX
}

function total(chips: StripChip[], withWords: boolean): number {
  return chips.reduce((sum, chip) => sum + chipWidth(chip, withWords), 0) + Math.max(0, chips.length - 1) * GAP_PX
}

/**
 * What fits in `width` pixels: first everything with its words, then everything as icon and number, then fewer chips
 * with the least important (home, then battery, then solar) dropped first.
 */
export function fitChips(chips: StripChip[], width: number): { chips: StripChip[]; words: boolean } {
  if (total(chips, true) <= width) return { chips, words: true }
  let kept = [...chips].sort((a, b) => KEEP_ORDER.indexOf(a.id) - KEEP_ORDER.indexOf(b.id))
  while (kept.length > 1 && total(kept, false) > width) kept = kept.slice(0, -1)
  const shown = chips.filter((chip) => kept.includes(chip))
  return total(shown, false) <= width ? { chips: shown, words: false } : { chips: [], words: false }
}
