export type ProviderRole = 'grid' | 'pv' | 'battery'

export interface EnergyParticipant {
  id: string
  type: 'provider' | 'consumer'
  itemName: string
  /** The Item label, or the Item name when it has none. */
  label: string
  role?: string
  profileType?: string
  priority: number
  handsOff?: boolean
  invert?: boolean
  phases?: number[]
  controlItemName?: string
  measureItemName?: string
  socItemName?: string
  meterItemName?: string
  returnMeterItemName?: string
  origin?: string
  sourceId?: string
}

export interface BlockedParticipant {
  id: string
  /** The Item with the unreadable metadata declaration, when the blocking source is the metadata one. */
  itemName?: string
  sourceIds: string[]
  reason?: string
}

export interface EnergyParticipants {
  participants: EnergyParticipant[]
  blocked: BlockedParticipant[]
}

/** An Item that made the measurements of a cycle stale. */
export interface StaleReading {
  item: string
  participantId: string
  /** The name of the participant; empty when the cycle came as an event. */
  label?: string
  role: string
  phase?: number
  /** When the Item last received a state; absent when it never has. */
  lastUpdate?: string
  allowedAgeSeconds?: number
  neverUpdated: boolean
  /** The Item holds no usable value, as against one that is merely old. */
  noValue: boolean
}

export interface EnergyCycle {
  timestamp: string
  level: string
  shadow: boolean
  stopped: boolean
  measurementsStale: boolean
  /** The Items behind `measurementsStale`; absent on a core that does not name them. */
  staleReadings?: StaleReading[]
  participants: number
  outcomes: Record<string, number>
  participantGaps: Record<string, string>
}

export interface EnergyDecision {
  participantId: string
  /** The label of the participant's Item; absent on a decision that arrived as an event. */
  participantLabel?: string
  algorithmId: string
  priority: number
  kind: string
  status: string
  action: string
  trimmedFrom?: string
  reason: string
  cycle: string
  shadow: boolean
}

export interface EnergyStatus {
  shadow: boolean
  stopped: boolean
  /** Whether decisions are really carried out; absent on a core that does not report it. */
  actuating?: boolean
  /** Why nothing is switched; empty while the engine actuates. */
  actuationNote?: string
  lastCycle?: EnergyCycle
  lastDecisions: EnergyDecision[]
  algorithms: { id: string; priority: number }[]
}

export interface ParticipantFlow {
  id: string
  type: 'provider' | 'consumer'
  label: string
  role?: string
  itemName?: string
  watts?: number | null
  /** Battery state of charge in percent, 0 to 100. */
  soc?: number | null
  stale: boolean
}

export interface EnergyFlows {
  timestamp: string
  grid?: number | null
  pv?: number | null
  battery?: number | null
  house?: number | null
  participants: ParticipantFlow[]
}
