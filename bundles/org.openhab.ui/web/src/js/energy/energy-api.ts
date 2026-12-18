import api from '@/js/openhab/api'

import { serviceUpdate } from './energy-diff'
import { ITEM_SINK } from './energy-live'
import type { ConfigValue } from './energy-files'
import type { EnergyFlows, EnergyParticipants, EnergyPlan, EnergyStatus } from './energy-types'

/**
 * Client of the energy REST API. A core without the energy framework answers 404 (or 503 while the engine is not
 * installed); every read therefore resolves to `null` instead of rejecting, so callers can hide their UI.
 */
async function readOrNull<T>(uri: string): Promise<T | null> {
  try {
    return (await api.get(uri)) as T
  } catch {
    return null
  }
}

export async function getEnergyParticipants(): Promise<EnergyParticipants | null> {
  const data = await readOrNull<EnergyParticipants>('/rest/energy/participants')
  if (!data || !Array.isArray(data.participants)) return null
  return { participants: data.participants, blocked: Array.isArray(data.blocked) ? data.blocked : [] }
}

export async function getEnergyStatus(): Promise<EnergyStatus | null> {
  const data = await readOrNull<EnergyStatus>('/rest/energy/status')
  if (!data) return null
  return { ...data, lastDecisions: data.lastDecisions ?? [], algorithms: data.algorithms ?? [] }
}

export async function getEnergyFlows(): Promise<EnergyFlows | null> {
  const data = await readOrNull<EnergyFlows>('/rest/energy/flows')
  if (!data) return null
  return { ...data, participants: data.participants ?? [] }
}

/** What the energy management plans for the coming hours, with every section a list; `null` on a core without a plan. */
export async function getEnergyPlan(hours: number = 36): Promise<EnergyPlan | null> {
  const data = await readOrNull<Partial<EnergyPlan>>(`/rest/energy/plan?hours=${hours}`)
  if (!data) return null
  const list = <T>(value: T[] | undefined): T[] => (Array.isArray(value) ? value : [])
  return {
    ...data,
    levels: list(data.levels),
    batteries: list(data.batteries).map((b) => ({ ...b, windows: list(b.windows) })),
    starts: list(data.starts),
    solar: list(data.solar)
  }
}

/** Asks the engine for an out-of-schedule cycle. Rejects when the engine refuses (stopped, too soon, not installed). */
export async function evaluateEnergy(): Promise<void> {
  await api.postPlain('/rest/energy/evaluate', '', 'text')
}

/** Whether the core serves the energy framework and the site declares at least one participant. */
export async function hasEnergyParticipants(): Promise<boolean> {
  const data = await getEnergyParticipants()
  return !!data && data.participants.length > 0
}

const ENGINE_SERVICE = '/rest/services/org.openhab.core.energy/config'

/** The keys the framework adds to a configuration of its own: they are not settings and must not be written back. */
export const isFrameworkKey = (key: string): boolean => /^(felix|service|component)\./.test(key)

const writes = new Map<string, Promise<unknown>>()

/**
 * Changes the settings of a service. The configuration is read right before the write and only the keys that differ are
 * sent, so a change made elsewhere meanwhile is not overwritten with a stale copy. Writes to one service run one after
 * the other. Resolves to the settings as written.
 */
export async function updateServiceSettings(
  uri: string,
  change: (current: Record<string, ConfigValue>) => Record<string, ConfigValue>
): Promise<Record<string, ConfigValue>> {
  const run = async () => {
    const config = (await api.get(uri)) as Record<string, ConfigValue>
    const current = Object.fromEntries(Object.entries(config ?? {}).filter(([key]) => !isFrameworkKey(key)))
    const next = change(current)
    const update = serviceUpdate(current, next)
    if (Object.keys(update).length) await api.put(uri, update)
    return next
  }
  const queued = (writes.get(uri) ?? Promise.resolve()).then(run, run)
  writes.set(
    uri,
    queued.catch(() => undefined)
  )
  return queued
}

/** The settings of an energy service without the framework's own keys, or `null` when they cannot be read (not an administrator, not installed). */
export async function getEnergyConfig(serviceId: string): Promise<Record<string, ConfigValue> | null> {
  const config = await readOrNull<Record<string, ConfigValue>>(`/rest/services/${serviceId}/config`)
  return config ? Object.fromEntries(Object.entries(config).filter(([key]) => !isFrameworkKey(key))) : null
}

/** Points the engine's command target at the Items, so that decisions switch devices. The other settings stay. */
export async function setItemSink(): Promise<void> {
  await updateServiceSettings(ENGINE_SERVICE, (current) => ({ ...current, actuationSink: ITEM_SINK }))
}

/** The unit symbol (`A`, `W`) of each Item that has one, read from the Items themselves; Items that cannot be read are left out. */
export async function getItemUnits(names: string[]): Promise<Record<string, string>> {
  const units: Record<string, string> = {}
  await Promise.all(
    names.map(async (name) => {
      const item = await readOrNull<{ unitSymbol?: string }>(`/rest/items/${encodeURIComponent(name)}?metadata=none`)
      if (item?.unitSymbol) units[name] = item.unitSymbol
    })
  )
  return units
}
