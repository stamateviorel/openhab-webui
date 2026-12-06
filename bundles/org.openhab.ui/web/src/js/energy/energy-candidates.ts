import type { EnergyParticipant } from './energy-types'

export interface CandidateItem {
  name: string
  label?: string
  type?: string
  tags?: string[]
  groupNames?: string[]
  metadata?: Record<string, { value: string; config?: Record<string, unknown> }>
}

export interface Candidate {
  item: CandidateItem
  score: number
  /** Why the item looks like an energy device, as short phrases. */
  reasons: string[]
  /** `provider` for meters and inverters, `consumer` for something that can be switched. */
  suggestedKind: 'provider' | 'consumer'
}

const POWER_TAGS = ['Power', 'Energy', 'Current', 'Voltage']

function hasTag(item: CandidateItem, tag: string): boolean {
  return (item.tags ?? []).includes(tag)
}

/** The names of every Item the participants already reference, so a candidate that is one already is not offered again. */
export function usedItemNames(participants: EnergyParticipant[]): Set<string> {
  const names = new Set<string>()
  for (const p of participants) {
    for (const name of [p.itemName, p.controlItemName, p.measureItemName, p.socItemName, p.meterItemName, p.returnMeterItemName]) {
      if (name) names.add(name)
    }
  }
  return names
}

/**
 * Scores an Item as a candidate for an energy declaration, or returns null when it is not one. Equipment with a
 * switch or a power measurement is what the energy framework steers; a power or energy measurement is what it reads.
 */
export function scoreCandidate(item: CandidateItem, used: Set<string>): Candidate | null {
  if (used.has(item.name) || item.metadata?.energy) return null
  const type = item.type ?? ''
  // a cumulative energy counter is a meter for a declaration, not a device
  if (/^Number:Energy/.test(type)) return null
  const semantic = item.metadata?.semantics?.value ?? ''
  const isPoint = hasTag(item, 'Point') || semantic.startsWith('Point')
  const isMeasurement = hasTag(item, 'Measurement') || semantic.includes('Measurement')
  const isControl = hasTag(item, 'Switch') || hasTag(item, 'Control') || semantic.includes('Control') || semantic.includes('Switch')
  const isPower = POWER_TAGS.some((tag) => hasTag(item, tag)) || /^Number:Power/.test(type)
  const isEquipment = hasTag(item, 'Equipment') || semantic.startsWith('Equipment')

  const reasons: string[] = []
  let score = 0
  let suggestedKind: 'provider' | 'consumer' = 'consumer'

  if (isMeasurement && isPower) {
    score += 3
    reasons.push('powerMeasurement')
    suggestedKind = 'provider'
  } else if (/^Number:Power/.test(type)) {
    score += 2
    reasons.push('powerQuantity')
    suggestedKind = 'provider'
  }
  if (isControl && (type === 'Switch' || type === 'Dimmer' || isPoint)) {
    score += 2
    reasons.push('switchable')
    suggestedKind = 'consumer'
  }
  if (isEquipment && type !== 'Group') {
    score += 1
    reasons.push('equipment')
  }
  if (!score) return null
  return { item, score, reasons, suggestedKind }
}

/** Candidates best first, then by label. */
export function suggestCandidates(items: CandidateItem[], participants: EnergyParticipant[], limit: number = 50): Candidate[] {
  const used = usedItemNames(participants)
  return items
    .map((item) => scoreCandidate(item, used))
    .filter((c): c is Candidate => c !== null)
    .sort((a, b) => b.score - a.score || (a.item.label ?? a.item.name).localeCompare(b.item.label ?? b.item.name))
    .slice(0, limit)
}

export type ItemRole = 'grid' | 'pv' | 'battery' | 'soc' | 'setpoint' | 'measure' | 'meter' | 'price' | 'any'

export interface RankedItem {
  item: CandidateItem
  score: number
  reasons: string[]
}

const ROLE_WORDS: Partial<Record<ItemRole, RegExp>> = {
  grid: /grid|mains|net(?!work)|meter|import|export|netz|reseau|elektriciteit/i,
  pv: /pv|solar|sun|photovolt|inverter|zon|generat|produc/i,
  battery: /batter|accu|storage|akku/i,
  soc: /soc|state.?of.?charge|charge|level|laadtoestand|percent|%/i,
  setpoint: /setpoint|target|limit|charge|power|command/i,
  measure: /power|watt|consum|usage|load/i,
  meter: /total|energy|kwh|counter|meter|import|export|yield|produc|consum|charged|discharged/i,
  price: /price|tariff|prijs|spot|cost/i
}

/**
 * Ranks the Items that can serve a role in the setup, best first: a power quantity with a fitting name and tags first,
 * every other Number after it. An Item that cannot hold a number is left out, so the picker only offers sensible
 * choices. Items in `exclude` are left out too.
 */
export function rankItemsForRole(items: CandidateItem[], role: ItemRole, exclude: Iterable<string> = []): RankedItem[] {
  const skip = new Set(exclude)
  const words = ROLE_WORDS[role]
  const ranked: RankedItem[] = []
  for (const item of items) {
    if (skip.has(item.name)) continue
    const type = item.type ?? ''
    const isNumber = type === 'Number' || type.startsWith('Number:')
    const text = `${item.label ?? ''} ${item.name}`
    const reasons: string[] = []
    let score = 0
    if (role !== 'any' && !isNumber) continue
    if (role === 'any' && type === 'Group') continue
    if (role === 'meter' && /^Number:Energy/.test(type)) {
      score += 4
      reasons.push('energy')
    } else if (/^Number:Power/.test(type) && role !== 'soc' && role !== 'price' && role !== 'meter') {
      score += 4
      reasons.push('power')
    } else if (/^Number:Dimensionless/.test(type) && role === 'soc') {
      score += 4
      reasons.push('percent')
    } else if (/^Number:Dimensionless/.test(type) && role === 'price') {
      score += 2
    } else if (isNumber) {
      score += 1
    }
    if (hasTag(item, 'Measurement') && role !== 'setpoint' && role !== 'price') {
      score += 2
      reasons.push('measurement')
    }
    if (hasTag(item, 'Setpoint') && role === 'setpoint') {
      score += 2
      reasons.push('setpoint')
    }
    if (POWER_TAGS.some((tag) => hasTag(item, tag)) && (role === 'grid' || role === 'pv' || role === 'battery' || role === 'measure'))
      score += 1
    if (words?.test(text)) {
      score += 3
      reasons.push('name')
    }
    if (item.metadata?.energy) score -= 1
    if (score > 0 || role === 'any') ranked.push({ item, score, reasons })
  }
  return ranked.sort((a, b) => b.score - a.score || (a.item.label ?? a.item.name).localeCompare(b.item.label ?? b.item.name))
}
