import api from '@/js/openhab/api'

import { applyChanges, diffConfig, diffService, type ServiceChange } from './energy-diff'
import { updateServiceSettings, isFrameworkKey } from './energy-api'
import type { ConfigMap } from './energy-files'
import type { SetupItem } from './energy-setup'

/** The settings of one energy service as a wizard edits them: `desired` is changed, `original` is what was read. */
export interface ServiceState {
  id: string
  label: string
  parameters: { name: string; [key: string]: unknown }[]
  fileManaged: boolean
  original: ConfigMap
  desired: ConfigMap
}

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

/** Reads the settings of the given energy services; one that cannot be read is left out. */
export async function loadServiceStates(ids: string[]): Promise<Record<string, ServiceState>> {
  const services = (
    (await api.get('/rest/services').catch(() => [])) as { id: string; label: string; configDescriptionURI?: string }[]
  ).filter((s) => ids.includes(s.id))
  const states: Record<string, ServiceState> = {}
  await Promise.all(
    services.map(async (service) => {
      try {
        const [config, description] = await Promise.all([
          api.get(`/rest/services/${service.id}/config`) as Promise<ConfigMap>,
          service.configDescriptionURI
            ? (api.get(`/rest/config-descriptions/${service.configDescriptionURI}`) as Promise<{ parameters?: ServiceState['parameters'] }>)
            : Promise.resolve(null)
        ])
        const settings = Object.fromEntries(Object.entries(config ?? {}).filter(([key]) => !isFrameworkKey(key)))
        states[service.id] = {
          id: service.id,
          label: service.label,
          parameters: description?.parameters ?? [],
          fileManaged: Object.keys(config ?? {}).some((key) => key.startsWith('felix.fileinstall')),
          original: copy(settings),
          desired: copy(settings)
        }
      } catch (e) {
        console.error(`Failed to load the configuration of ${service.id}`, e)
      }
    })
  )
  return states
}

export function serviceChanges(states: Record<string, ServiceState>): ServiceChange[] {
  return Object.values(states)
    .map((s) => diffService(s.id, s.original, s.desired))
    .filter((c): c is ServiceChange => c !== null)
}

/** Writes what changed in the services that are not kept in a file; the key changes are applied to the settings as they are now. */
export async function saveServiceStates(states: Record<string, ServiceState>): Promise<void> {
  for (const change of serviceChanges(states)) {
    const state = states[change.serviceId]
    if (state.fileManaged) continue
    await updateServiceSettings(`/rest/services/${state.id}/config`, (current) =>
      applyChanges(current, diffConfig(state.original, state.desired))
    )
    state.original = copy(state.desired)
  }
}

const ITEM_FIELDS = 'name,label,type,tags,groupNames,metadata,editable'

/** The Items without their states, with the energy and semantic metadata. */
export async function loadSetupItems(): Promise<SetupItem[]> {
  return ((await api.get(`/rest/items?staticDataOnly=true&metadata=semantics,energy&fields=${ITEM_FIELDS}`).catch(() => [])) ??
    []) as SetupItem[]
}
