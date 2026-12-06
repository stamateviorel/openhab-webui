import type { ConfigMap, ConfigValue } from './energy-files'

export type ImportMode = 'fixed' | 'item'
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
  return has(config, 'item') ? 'item' : 'fixed'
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
  if (mode === 'fixed') {
    clear(source, IMPORT_ITEM_KEYS)
    // a flat price is the complete price: no components to compose
    if (price) delete price.components
  } else {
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
