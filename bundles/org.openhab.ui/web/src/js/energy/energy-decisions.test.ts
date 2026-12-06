import { describe, expect, it } from 'vitest'

import { MAX_DECISIONS, mergeLatestDecisions, sortDecisions } from './energy-decisions'
import type { EnergyDecision } from './energy-types'

function decision(participantId: string, cycle: string, extra: Partial<EnergyDecision> = {}): EnergyDecision {
  return {
    participantId,
    algorithmId: 'controllable-surplus',
    priority: 100,
    kind: 'CURRENT',
    status: 'APPLIED',
    action: 'current:8',
    reason: '',
    cycle,
    shadow: false,
    ...extra
  }
}

describe('decision history', () => {
  it('keeps the latest decision of each device', () => {
    let held = mergeLatestDecisions({}, [decision('Ev', '2026-12-05T10:00:00Z'), decision('Boiler', '2026-12-05T10:00:00Z')])
    held = mergeLatestDecisions(held, [decision('Ev', '2026-12-05T10:05:00Z', { action: 'current:10' })])
    expect(Object.keys(held).sort()).toEqual(['Boiler', 'Ev'])
    expect(held.Ev.action).toBe('current:10')
  })

  it('keeps a device across cycles that decide nothing for it', () => {
    const held = mergeLatestDecisions({}, [decision('Ev', '2026-12-05T10:00:00Z')])
    expect(mergeLatestDecisions(held, [])).toEqual(held)
  })

  it('ignores a decision older than the one held', () => {
    const held = mergeLatestDecisions({}, [decision('Ev', '2026-12-05T10:05:00Z', { action: 'current:10' })])
    expect(mergeLatestDecisions(held, [decision('Ev', '2026-12-05T10:00:00Z')]).Ev.action).toBe('current:10')
  })

  it('does not change the held decisions', () => {
    const held = {}
    mergeLatestDecisions(held, [decision('Ev', '2026-12-05T10:00:00Z')])
    expect(held).toEqual({})
  })

  it('lists the newest first and caps the list', () => {
    const list = Array.from({ length: MAX_DECISIONS + 5 }, (_, i) => decision(`D${i}`, `2026-12-05T10:${String(i).padStart(2, '0')}:00Z`))
    const sorted = sortDecisions(mergeLatestDecisions({}, list))
    expect(sorted).toHaveLength(MAX_DECISIONS)
    expect(sorted[0].participantId).toBe(`D${MAX_DECISIONS + 4}`)
  })
})
