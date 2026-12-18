import { describe, expect, it } from 'vitest'

import messagesJson from '@/assets/i18n/common/en.json'
import nlJson from '@/assets/i18n/common/nl.json'

import { capitalized, REASON_CODES, reasonSentence, type ReasonFormat } from './energy-reasons'

const en: Record<string, string> = messagesJson
const nl: Record<string, string> = nlJson

const fmt: ReasonFormat = {
  power: (w) => `${(w / 1000).toFixed(1)} kW`,
  amps: (a) => `${a} A`,
  kwh: (v) => `${v.toFixed(1)} kWh`,
  duration: (s) => `${Math.round(s / 60)} min`,
  time: (ms) => new Date(ms).toISOString().slice(11, 16),
  price: (v) => `€${v.toFixed(2)}/kWh`,
  percent: (v) => `${v} %`,
  level: (l) => l.toLowerCase()
}

function fill(key: string, params: Record<string, string>): string {
  return en[key].replace(/\{(\w+)\}/g, (_, name: string) => params[name] ?? `<${name}?>`)
}

describe('reasonSentence', () => {
  it('words spare solar with its figure', () => {
    const why = reasonSentence('SURPLUS_SETPOINT', { surplusW: 5000, level: 'NORMAL', minA: 6, maxA: 16, targetA: 7 }, fmt)
    expect(why?.key).toBe('energy.why.SURPLUS_SETPOINT')
    expect(fill(why!.key, why!.params)).toBe('5.0 kW spare solar')
  })

  it('names the stale Items of the safe state', () => {
    const why = reasonSentence('SAFE_STATE', { staleItems: ['Amps_main_L1', 'Amps_main_L2'] }, fmt)
    expect(fill(why!.key, why!.params)).toBe('safe mode: no fresh reading from Amps_main_L1, Amps_main_L2, held at its minimum')
  })

  it('picks the wording that fits the figures', () => {
    expect(reasonSentence('SURPLUS_SETPOINT', { surplusW: 100, belowForS: 120 }, fmt)?.key).toBe('energy.why.SURPLUS_SETPOINT.held')
    expect(reasonSentence('ELECTRICAL_LIMIT_FLOOR', { neededW: 1380, headroomW: 400, limitW: 17250 }, fmt)?.key).toBe(
      'energy.why.ELECTRICAL_LIMIT_FLOOR.site'
    )
    expect(reasonSentence('ELECTRICAL_LIMIT_FLOOR', { neededW: 1380, headroomW: 400, phaseBudgetW: 5750 }, fmt)?.key).toBe(
      'energy.why.ELECTRICAL_LIMIT_FLOOR.phase'
    )
    expect(reasonSentence('PROGRAM_BEST_WINDOW', { source: 'solar forecast' }, fmt)?.key).toBe('energy.why.PROGRAM_BEST_WINDOW.solar')
    expect(reasonSentence('DEMAND_BEST_SLOTS', { missingKWh: 4 }, fmt)?.key).toBe('energy.why.DEMAND_BEST_SLOTS.plain')
  })

  it('writes every kind of figure in its unit', () => {
    const why = reasonSentence(
      'DEMAND_BEST_SLOTS',
      { missingKWh: 4, deadline: '2026-12-19T06:00:00Z', neededS: 7200, rankingNow: 0.4123 },
      fmt
    )
    expect(why?.params).toEqual({ missingKWh: '4.0 kWh', deadline: '06:00', neededS: '120 min', rankingNow: '€0.41/kWh' })
    const battery = reasonSentence('BATTERY_GRID_CHARGE', { soc: 34, priceNow: 0.2, priceCovered: 0.4, chargeW: 3000 }, fmt)
    expect(fill(battery!.key, battery!.params)).toBe('charging from the grid at €0.20/kWh for hours that cost €0.40/kWh')
    const phase = reasonSentence('PHASE_OVERLOAD_REDUCE', { phase: 2, excessW: 600, phaseBudgetA: 25 }, fmt)
    expect(fill(phase!.key, phase!.params)).toBe('phase 2 is 0.6 kW over its 25 A')
  })

  it('leaves a reason without a code, or with an unknown one, to the engine text', () => {
    expect(reasonSentence(undefined, {}, fmt)).toBeNull()
    expect(reasonSentence('SOMETHING_NEW', {}, fmt)).toBeNull()
  })

  it('has every wording in English and Dutch with the same placeholders', () => {
    const keys = Object.keys(en).filter((key) => key.startsWith('energy.why.'))
    for (const code of REASON_CODES) expect(keys).toContain(`energy.why.${code}`)
    const holes = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    for (const key of keys) expect([key, holes(nl[key] ?? '')]).toEqual([key, holes(en[key])])
  })

  it('capitalises a reason that stands alone', () => {
    expect(capitalized('spare solar')).toBe('Spare solar')
    expect(capitalized('')).toBe('')
  })
})
