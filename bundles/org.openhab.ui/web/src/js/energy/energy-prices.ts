import type { ConfigMap, ConfigValue } from './energy-files'

export type ImportMode = 'fixed' | 'daynight' | 'item'
export type FeedInMode = 'none' | 'fixed' | 'item'

/** The roles an import price Item can have; `consumption` is the complete price and needs no components. */
export const IMPORT_ROLES = ['consumption', 'spot', 'gridTariff', 'taxesAndFees'] as const
/** The roles that are one component of the import price and have to be listed in the price composition. */
export const COMPONENT_ROLES = ['spot', 'gridTariff', 'taxesAndFees']

const IMPORT_FIXED_KEYS = ['fixedPrice']
const IMPORT_ITEM_KEYS = ['item', 'role', 'marketZone', 'vatPercent', 'fixedFee', 'scale']
const FEED_IN_FIXED_KEYS = ['feedInFixedPrice']
const FEED_IN_ITEM_KEYS = ['feedInItem', 'feedInVatPercent', 'feedInFixedFee', 'feedInScale']

function has(config: ConfigMap, key: string): boolean {
  const value = config[key]
  return value !== undefined && value !== null && String(value).trim() !== ''
}

function clear(config: ConfigMap, keys: string[]): void {
  keys.forEach((key) => delete config[key])
}

/** What the person pays for grid power: from an Item when one is set, a flat price otherwise. */
export function importMode(config: ConfigMap): ImportMode {
  if (has(config, 'item')) return 'item'
  return dayNightOf(config) ? 'daynight' : 'fixed'
}

/** What the person is paid for power sent back. */
export function feedInMode(config: ConfigMap): FeedInMode {
  if (has(config, 'feedInItem')) return 'item'
  return has(config, 'feedInFixedPrice') ? 'fixed' : 'none'
}

/**
 * Switches the import price to a flat or an Item-based one and drops the keys of the other. A removed key is a key that
 * is gone from the wanted configuration, which the update sends as an explicit null.
 */
export function setImportMode(source: ConfigMap, price: ConfigMap | undefined, mode: ImportMode): void {
  if (mode === 'fixed' || mode === 'daynight') {
    clear(source, IMPORT_ITEM_KEYS)
    // a flat price is the complete price: no components to compose
    if (price) delete price.components
    if (mode === 'fixed') clearDayNight(source)
    else if (!dayNightOf(source))
      setDayNight(source, { night: numberOrUndefined(source.fixedPrice), from: DEFAULT_DAY_FROM, to: DEFAULT_DAY_TO })
  } else {
    clearDayNight(source)
    clear(source, IMPORT_FIXED_KEYS)
    if (!has(source, 'role')) source.role = 'consumption'
    syncComponents(source, price)
  }
}

export function setFeedInMode(source: ConfigMap, mode: FeedInMode): void {
  if (mode === 'none') clear(source, [...FEED_IN_FIXED_KEYS, ...FEED_IN_ITEM_KEYS])
  else if (mode === 'fixed') clear(source, FEED_IN_ITEM_KEYS)
  else clear(source, FEED_IN_FIXED_KEYS)
}

/**
 * Keeps the price composition in line with the role of the import Item: the complete price needs no components, another
 * role has to be one of them. Components the person chose by hand stay as they are.
 */
export function syncComponents(source: ConfigMap, price: ConfigMap | undefined): void {
  if (!price) return
  const role = String(source.role ?? 'consumption')
  if (!has(source, 'item') || !COMPONENT_ROLES.includes(role)) return
  const components = price.components
  if (!Array.isArray(components) || !components.length) price.components = [role]
}

export function numberOrUndefined(text: ConfigValue): number | undefined {
  if (text === undefined || text === null || String(text).trim() === '') return undefined
  const n = Number(String(text).replace(',', '.'))
  return Number.isFinite(n) ? n : undefined
}

/** A day and a night price: the night price all day, and the day price between `from` and `to`. */
export interface DayNight {
  day?: number
  night?: number
  from: string
  to: string
}

export const DAY_PERIOD = 'day'
export const DEFAULT_DAY_FROM = '07:00'
export const DEFAULT_DAY_TO = '22:00'

const TIME = /^([01]?\d|2[0-3]):[0-5]\d$/

function periodsOf(config: ConfigMap): string[] {
  const value = config.tariffPeriods
  if (Array.isArray(value)) return value.map(String).filter((entry) => entry.trim() !== '')
  return String(value ?? '')
    .split('\n')
    .filter((entry) => entry.trim() !== '')
}

function round(value: number): number {
  return Math.round(value * 1e6) / 1e6
}

/**
 * The day and night price the wizard wrote: a flat night price with one tariff window `day` on every day of the year
 * that adds the difference. Any other tariff window is not one the wizard can show, and `null` is returned.
 */
export function dayNightOf(config: ConfigMap): DayNight | null {
  if (has(config, 'item')) return null
  const periods = periodsOf(config)
  if (periods.length !== 1) return null
  const parts = periods[0].split(';').map((part) => part.trim())
  if (parts.length !== 6 || parts[0] !== DAY_PERIOD || parts[1] !== '' || parts[2] !== '') return null
  const night = numberOrUndefined(config.fixedPrice)
  const extra = numberOrUndefined(parts[5])
  if (extra === undefined) return null
  return { night, day: night === undefined ? undefined : round(night + extra), from: parts[3], to: parts[4] }
}

/** Writes a day and night price; until both prices are known the day window adds nothing. */
export function setDayNight(config: ConfigMap, value: DayNight): void {
  clear(config, IMPORT_ITEM_KEYS)
  if (value.night === undefined) delete config.fixedPrice
  else config.fixedPrice = value.night
  if (value.night === undefined || value.day === undefined) {
    config.tariffPeriods = [`${DAY_PERIOD};;;${value.from};${value.to};0`]
    return
  }
  config.tariffPeriods = [`${DAY_PERIOD};;;${value.from};${value.to};${round(value.day - value.night)}`]
}

/** Whether a time of day reads as `HH:MM`. */
export function isTimeOfDay(text: string): boolean {
  return TIME.test(text.trim())
}

/** Drops the day window the wizard wrote; tariff windows from elsewhere stay. */
export function clearDayNight(config: ConfigMap): void {
  if (dayNightOf(config) !== null) delete config.tariffPeriods
}
