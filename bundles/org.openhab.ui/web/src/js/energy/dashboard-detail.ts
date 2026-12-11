import type { InjectionKey } from 'vue'

import type { FlowNode, FlowOther } from './energy-flow'
import type { EnergyParticipant } from './energy-types'
import type { DetailTarget } from './history-participant'

/** Handed down by the page that hosts the detail sheet; the pictures and tables that find it open the sheet on a tap. */
export const INSPECT: InjectionKey<(target: DetailTarget) => void> = Symbol('energy-inspect')

type Named = Pick<FlowNode | FlowOther, 'label' | 'participantId' | 'controlItemName' | 'itemName'> & { id?: string }

/** The target of a bubble in the flow picture, or null for the one that folds devices together. */
export function targetOfNode(node: Pick<FlowNode, 'kind'> & Partial<Named>): DetailTarget | null {
  switch (node.kind) {
    case 'pv':
      return { kind: 'solar' }
    case 'grid':
      return { kind: 'grid' }
    case 'battery':
      return { kind: 'battery' }
    case 'house':
      return { kind: 'home' }
    case 'consumer':
      return targetOfDevice(node)
    default:
      return null
  }
}

/** A device of the picture, or of the list of folded ones. */
export function targetOfDevice(device: Partial<Named>): DetailTarget | null {
  const id = device.participantId ?? device.id
  if (!id) return null
  return { kind: 'device', id, label: device.label, itemName: device.itemName, controlItemName: device.controlItemName }
}

/** A row of the sources table: the id of a figure of the totals. */
export function targetOfSource(id: string): DetailTarget | null {
  if (id === 'solar') return { kind: 'solar' }
  if (id === 'gridImport' || id === 'gridExport') return { kind: 'grid' }
  if (id === 'batteryCharge' || id === 'batteryDischarge') return { kind: 'battery' }
  return null
}

/** The participant a target stands for, among the live ones. */
export function participantOf(target: DetailTarget, participants: EnergyParticipant[]): EnergyParticipant | null {
  if (target.kind === 'device') return participants.find((p) => p.type === 'consumer' && p.id === target.id) ?? null
  const role = { solar: 'pv', grid: 'grid', battery: 'battery' }[target.kind as string]
  return role ? (participants.find((p) => p.type === 'provider' && String(p.role).toLowerCase() === role) ?? null) : null
}
