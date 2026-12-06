export type ConfigValue = string | number | boolean | null | undefined | (string | number | boolean)[]
export type ConfigMap = Record<string, ConfigValue>

export interface EnergyDeclaration {
  value: string
  config: ConfigMap
}

// The keys a person reads first, in this order, before the rest in the order they were given.
const LEADING_KEYS = ['role', 'profile']

function quote(text: string): string {
  return '"' + text.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'
}

/** One value as the `.items` metadata syntax writes it: numbers and booleans bare, text in quotes. */
export function itemsValue(value: ConfigValue): string {
  if (Array.isArray(value)) return quote(value.join(','))
  if (typeof value === 'boolean') return String(value)
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return quote(String(value ?? ''))
}

function isSet(value: ConfigValue): boolean {
  return value !== undefined && value !== null && !(typeof value === 'string' && value.trim() === '')
}

/** The configuration keys that carry a value, leading keys first. */
export function configKeys(config: ConfigMap): string[] {
  const keys = Object.keys(config).filter((key) => isSet(config[key]))
  return [...LEADING_KEYS.filter((key) => keys.includes(key)), ...keys.filter((key) => !LEADING_KEYS.includes(key))]
}

/** The metadata of one Item as it goes into an `.items` file: `energy="consumer"[profile="simple", ...]`. */
export function itemsMetadata(declaration: EnergyDeclaration): string {
  const keys = configKeys(declaration.config)
  const config = keys.length ? '[' + keys.map((key) => `${key}=${itemsValue(declaration.config[key])}`).join(', ') + ']' : ''
  return `energy=${quote(declaration.value)}${config}`
}

export interface ItemsSnippetEntry {
  name: string
  type?: string
  label?: string
  declaration: EnergyDeclaration
}

/**
 * The snippet for one Item. The braces go after the Item's own definition; an Item that has other metadata keeps it in
 * the same braces, separated by commas.
 */
export function itemsSnippet(entry: ItemsSnippetEntry): string {
  const what = [entry.type, entry.name].filter(Boolean).join(' ')
  const label = entry.label && entry.label !== entry.name ? ` (${entry.label})` : ''
  return `// ${what}${label}: add to the Item's metadata braces\n{ ${itemsMetadata(entry.declaration)} }`
}

/** Every snippet, separated by a blank line. */
export function itemsFile(entries: ItemsSnippetEntry[]): string {
  return entries.map(itemsSnippet).join('\n\n')
}

/** One service value as a `.cfg` file writes it; a list is comma separated. */
export function cfgValue(value: ConfigValue): string {
  if (Array.isArray(value)) return value.join(',')
  return String(value ?? '')
}

/** The lines for `services/energy.cfg`: `pid:key=value`, sorted by key, without empty values. */
export function cfgLines(pid: string, config: ConfigMap): string[] {
  return Object.keys(config)
    .filter((key) => isSet(config[key]) && !(Array.isArray(config[key]) && (config[key] as unknown[]).length === 0))
    .sort()
    .map((key) => `${pid}:${key}=${cfgValue(config[key])}`)
}

/** The configuration without the keys that carry no value, as it is written through the API. */
export function compactConfig(config: ConfigMap): ConfigMap {
  const result: ConfigMap = {}
  for (const key of configKeys(config)) {
    const value = config[key]
    if (!(Array.isArray(value) && value.length === 0)) result[key] = value
  }
  return result
}
