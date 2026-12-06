import { describe, expect, it } from 'vitest'

import { fitChips, isFresh, stripChips } from './energy-strip'
import type { EnergyFlows, EnergyParticipant } from './energy-types'

const words = { import: 'Buying', export: 'Selling' }
const provider = (id: string, role: string) => ({ id, type: 'provider', role }) as unknown as EnergyParticipant
const all = [provider('g', 'grid'), provider('s', 'pv'), provider('b', 'battery')]
const flows = (extra: Partial<EnergyFlows> = {}): EnergyFlows => ({
  timestamp: '2026-12-05T10:00:00Z',
  grid: -300,
  pv: 2400,
  battery: 400,
  house: 1900,
  participants: [{ id: 'b', soc: 62 } as never],
  ...extra
})

describe('stripChips', () => {
  it('builds the four chips in importance order', () => {
    const chips = stripChips(flows(), all, words, 'en')
    expect(chips.map((c) => c.id)).toEqual(['grid', 'pv', 'battery', 'home'])
    expect(chips[0]).toMatchObject({ tone: 'import', label: 'Buying', value: '300 W' })
    expect(chips[1].value).toBe('2.40 kW')
    expect(chips[2]).toMatchObject({ value: '62 %', arrow: 'up' })
  })

  it('says selling for a positive grid and discharging with a down arrow', () => {
    const chips = stripChips(flows({ grid: 500, battery: -400 }), all, words, 'en')
    expect(chips[0]).toMatchObject({ tone: 'export', label: 'Selling' })
    expect(chips[2].arrow).toBe('down')
  })

  it('leaves out what the site does not have', () => {
    const chips = stripChips(flows(), [provider('g', 'grid')], words, 'en')
    expect(chips.map((c) => c.id)).toEqual(['grid', 'home'])
  })

  it('shows the battery power when there is no charge level', () => {
    const chips = stripChips(flows({ participants: [] }), all, words, 'en')
    expect(chips[2].value).toBe('400 W')
  })

  it('has no word for an idle grid and nothing without flows', () => {
    expect(stripChips(flows({ grid: 2 }), all, words, 'en')[0].label).toBe('')
    expect(stripChips(null, all, words)).toEqual([])
  })
})

describe('fitChips', () => {
  const chips = stripChips(flows(), all, words, 'en')

  it('keeps everything with words when wide', () => {
    expect(fitChips(chips, 900)).toEqual({ chips, words: true })
  })

  it('drops the words, then home, then the battery as it narrows', () => {
    const compact = fitChips(chips, 330)
    expect(compact.words).toBe(false)
    expect(compact.chips.map((c) => c.id)).toEqual(['grid', 'pv', 'battery', 'home'])
    expect(fitChips(chips, 270).chips.map((c) => c.id)).toEqual(['grid', 'pv', 'battery'])
    expect(fitChips(chips, 190).chips.map((c) => c.id)).toEqual(['grid', 'pv'])
  })

  it('shows nothing when not even one chip fits', () => {
    expect(fitChips(chips, 20).chips).toEqual([])
  })
})

describe('isFresh', () => {
  const now = Date.parse('2026-12-05T10:10:00Z')
  it('rejects old flows and accepts recent or unreadable stamps', () => {
    expect(isFresh(flows(), now)).toBe(false)
    expect(isFresh(flows({ timestamp: '2026-12-05T10:08:00Z' }), now)).toBe(true)
    expect(isFresh(flows({ timestamp: 'x' }), now)).toBe(true)
    expect(isFresh(null, now)).toBe(false)
  })
})
