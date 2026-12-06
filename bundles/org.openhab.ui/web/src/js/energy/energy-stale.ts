import type { StaleReading } from './energy-types'

export type StaleKind = 'old' | 'noValue' | 'never'

export interface StaleLine {
  item: string
  /** What people call the reading, the Item name when nothing better is known. */
  name: string
  /** The phase of a per-phase reading. */
  phase?: number
  kind: StaleKind
  /** How long the reading has not changed, empty when it never did. */
  age: string
  /** How long it may go without changing, empty when no age applies. */
  allowed: string
}

/** `66 min` as `1 h 6 min`, a day as `1 d`; seconds only while the duration is short. */
export function ageText(seconds: number): string {
  const total = Math.max(0, Math.round(seconds))
  const days = Math.floor(total / 86400)
  const hours = Math.floor((total % 86400) / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  const parts: string[] = []
  if (days) parts.push(`${days} d`)
  if (hours) parts.push(`${hours} h`)
  if (minutes) parts.push(`${minutes} min`)
  if (secs && !days && !hours) parts.push(`${secs} s`)
  return parts.length ? parts.join(' ') : '0 s'
}

/**
 * One line per stale reading, in the order the engine named them. `names` holds the label of each participant, used
 * when the reading arrived without one, as it does in an event.
 */
export function staleLines(readings: StaleReading[] | null | undefined, now: number, names: Record<string, string> = {}): StaleLine[] {
  return (readings ?? []).map((reading) => {
    const last = reading.lastUpdate ? Date.parse(reading.lastUpdate) : NaN
    const never = reading.neverUpdated || !Number.isFinite(last)
    const kind: StaleKind = never ? 'never' : reading.noValue ? 'noValue' : 'old'
    const name = reading.label || names[reading.participantId] || reading.item
    return {
      item: reading.item,
      name,
      phase: reading.phase ?? undefined,
      kind,
      age: never ? '' : ageText((now - last) / 1000),
      allowed: typeof reading.allowedAgeSeconds === 'number' ? ageText(reading.allowedAgeSeconds) : ''
    }
  })
}
