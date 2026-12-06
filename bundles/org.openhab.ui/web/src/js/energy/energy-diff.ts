import { compactConfig, configKeys, type ConfigMap, type ConfigValue, type EnergyDeclaration } from './energy-files'

export interface KeyChange {
  key: string
  from?: ConfigValue
  to?: ConfigValue
  kind: 'added' | 'changed' | 'removed'
}

export type ChangeKind = 'added' | 'changed' | 'removed'

export interface MetadataChange {
  itemName: string
  kind: ChangeKind
  /** The declaration before, absent when it is new. */
  before?: EnergyDeclaration
  /** The declaration after, absent when it is removed. */
  after?: EnergyDeclaration
  valueChange?: { from: string; to: string }
  keys: KeyChange[]
}

export interface ServiceChange {
  serviceId: string
  before: ConfigMap
  after: ConfigMap
  keys: KeyChange[]
}

function text(value: ConfigValue): string {
  if (Array.isArray(value)) return value.join(',')
  return value === undefined || value === null ? '' : String(value)
}

/** Whether two values are the same as far as the framework is concerned: `40`, `"40"` and `[40]` are all one value. */
export function sameValue(a: ConfigValue, b: ConfigValue): boolean {
  const x = text(a).trim()
  const y = text(b).trim()
  // the services hand numbers back as decimals: 9000.0 is 9000
  if (x !== '' && y !== '' && Number.isFinite(Number(x)) && Number.isFinite(Number(y))) return Number(x) === Number(y)
  return x === y
}

function present(config: ConfigMap, key: string): boolean {
  return configKeys(config).includes(key)
}

/** The keys that differ between two configurations; an empty value counts as absent. */
export function diffConfig(before: ConfigMap | undefined, after: ConfigMap | undefined): KeyChange[] {
  const a = before ?? {}
  const b = after ?? {}
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()
  const changes: KeyChange[] = []
  for (const key of keys) {
    const had = present(a, key)
    const has = present(b, key)
    if (!had && has) changes.push({ key, to: b[key], kind: 'added' })
    else if (had && !has) changes.push({ key, from: a[key], kind: 'removed' })
    else if (had && has && !sameValue(a[key], b[key])) changes.push({ key, from: a[key], to: b[key], kind: 'changed' })
  }
  return changes
}

/** What changes for one Item, or null when nothing does. */
export function diffMetadata(
  itemName: string,
  before: EnergyDeclaration | null | undefined,
  after: EnergyDeclaration | null | undefined
): MetadataChange | null {
  if (!before && !after) return null
  if (!before && after) {
    return { itemName, kind: 'added', after, keys: diffConfig({}, after.config) }
  }
  if (before && !after) {
    return { itemName, kind: 'removed', before, keys: diffConfig(before.config, {}) }
  }
  const b = before as EnergyDeclaration
  const a = after as EnergyDeclaration
  const keys = diffConfig(b.config, a.config)
  const valueChanged = b.value.trim().toLowerCase() !== a.value.trim().toLowerCase()
  if (!keys.length && !valueChanged) return null
  return { itemName, kind: 'changed', before: b, after: a, valueChange: valueChanged ? { from: b.value, to: a.value } : undefined, keys }
}

/** All changes between the declarations before and after, in Item name order. */
export function planMetadata(before: Map<string, EnergyDeclaration>, after: Map<string, EnergyDeclaration | null>): MetadataChange[] {
  const names = [...new Set([...before.keys(), ...after.keys()])].sort()
  const changes: MetadataChange[] = []
  for (const name of names) {
    if (!after.has(name)) continue
    const change = diffMetadata(name, before.get(name), after.get(name))
    if (change) changes.push(change)
  }
  return changes
}

/** The changes of one service configuration, or null when nothing changes. */
export function diffService(serviceId: string, before: ConfigMap | undefined, after: ConfigMap | undefined): ServiceChange | null {
  const keys = diffConfig(before, after)
  return keys.length ? { serviceId, before: before ?? {}, after: after ?? {}, keys } : null
}

/** The configuration with the given key changes applied; everything else in it stays as it is. */
export function applyChanges(base: ConfigMap | undefined, changes: KeyChange[]): ConfigMap {
  const result: ConfigMap = { ...(base ?? {}) }
  for (const change of changes) {
    if (change.kind === 'removed') delete result[change.key]
    else if (change.to !== undefined) result[change.key] = change.to
  }
  return result
}

/**
 * The body of the update of a service configuration: only the keys that differ between `before` and `after`. The update
 * merges into what the service has, so a key that is gone has to be sent as an explicit null. When `current` is given,
 * the configuration as the service has it right now, what it already has is left out; a key it stores as an empty
 * string counts as absent.
 */
export function serviceUpdate(
  before: ConfigMap | undefined,
  after: ConfigMap | undefined,
  current?: ConfigMap
): Record<string, ConfigValue> {
  const update: Record<string, ConfigValue> = {}
  for (const change of diffConfig(before, compactConfig(after ?? {}))) {
    update[change.key] = change.kind === 'removed' ? null : change.to
  }
  if (!current) return update
  for (const key of Object.keys(update)) {
    const value = update[key]
    const have = present(current, key)
    if (value === null ? !have : have && sameValue(current[key], value)) delete update[key]
  }
  return update
}
