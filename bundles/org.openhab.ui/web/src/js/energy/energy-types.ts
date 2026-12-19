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
  /** How the solar forecast of today compares with what the panels made; absent without a forecast. */
  solarForecast?: SolarForecastStatus | null
}

export interface SolarForecastStatus {
  /** The correction of today so far: what was made against what the provider forecast up to now. */
  factor?: number | null
  /** The correction learned over the last `learnedDays` days. */
  learnedFactor?: number | null
  learnedDays?: number | null
  todayActualKwh?: number | null
  /** The provider's forecast for the whole of today. */
  todayForecastKwh?: number | null
  /** The forecast for the whole of today as this site has learned to correct it. */
  todayCorrectedKwh?: number | null
  peakWatts?: number | null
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
  /** A stable name for the reason, so the page can word it itself; absent when the algorithm gives none. */
  reasonCode?: string
  /** The figures behind the reason; names end in their unit (`W`, `A`, `KWh`, `S`). */
  reasonParams?: Record<string, unknown>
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

export type BatteryMode = 'GRID_CHARGE' | 'HOLD' | 'SELF_CONSUMPTION'

export interface PlanBatteryWindow {
  /** One of `BatteryMode`; a later core may add others. */
  mode: string
  start: string
  end: string
  energyKWh?: number | null
  pricePaid?: number | null
  priceCovered?: number | null
  /** The later hours the energy is kept for. */
  coveredFrom?: string | null
  coveredUntil?: string | null
  targetSoc?: number | null
}

export interface PlanBattery {
  participantId: string
  participantLabel?: string
  plannedAt?: string
  soc?: number | null
  capacityKWh?: number | null
  reserveSoc?: number | null
  maxSoc?: number | null
  /** Why there is no price plan, when there is none. */
  note?: string | null
  windows: PlanBatteryWindow[]
}

export interface PlanStart {
  participantId: string
  participantLabel?: string
  algorithmId?: string
  start: string
  /** `start` is only the latest moment; it starts earlier on spare solar or cheaper prices. */
  latest?: boolean
  deadline?: string | null
  reason?: string
  reasonCode?: string
  reasonParams?: Record<string, unknown>
  slots?: { start: string; end: string }[]
}

export interface PlanSolarSlot {
  start: string
  end: string
  rawKWh?: number | null
  correctedKWh?: number | null
}

export interface EnergyPlan {
  generatedAt?: string
  from?: string
  to?: string
  currency?: string | null
  levels: { start: string; end: string; level: string; price?: number | null }[]
  batteries: PlanBattery[]
  starts: PlanStart[]
  solar: PlanSolarSlot[]
}
