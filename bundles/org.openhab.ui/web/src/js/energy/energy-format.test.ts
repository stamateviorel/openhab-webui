import { describe, it, expect } from 'vitest'
import {
  actionVerb,
  stopVerb,
  batteryDirection,
  humanDuration,
  humanizeDurations,
  relativeTime,
  selfSufficiency,
  splitReason,
  formatPower,
  gridDirection,
  humanize,
  levelIndex,
  originColor,
  originLabel,
  parsePower,
  statusColor
} from './energy-format'

describe('energy formatting', () => {
  it('formats power as W below 1 kW and kW above', () => {
    expect(formatPower(850, 'en')).toBe('850 W')
    expect(formatPower(-850.4, 'en')).toBe('-850 W')
    expect(formatPower(1234, 'en')).toBe('1.23 kW')
    expect(formatPower(-12345, 'en')).toBe('-12.3 kW')
    expect(formatPower(null)).toBe('–')
    expect(formatPower(Number.NaN)).toBe('–')
  })

  it('parses states with units into watts', () => {
    expect(parsePower('1250')).toBe(1250)
    expect(parsePower('1.2 kW')).toBe(1200)
    expect(parsePower('-3 MW')).toBe(-3e6)
    expect(parsePower('NULL')).toBeNull()
    expect(parsePower('12 °C')).toBeNull()
    expect(parsePower(undefined)).toBeNull()
  })

  it('reads the sign convention', () => {
    expect(gridDirection(500)).toBe('export')
    expect(gridDirection(-500)).toBe('import')
    expect(gridDirection(3)).toBe('idle')
    expect(gridDirection(null)).toBe('idle')
    expect(batteryDirection(500)).toBe('charging')
    expect(batteryDirection(-500)).toBe('discharging')
    expect(batteryDirection(0)).toBe('idle')
  })

  it('orders levels and humanizes identifiers', () => {
    expect(levelIndex('normal')).toBe(1)
    expect(levelIndex('OVERCAPACITY')).toBe(3)
    expect(levelIndex('x')).toBe(-1)
    expect(humanize('PEAK_SHAVING')).toBe('Peak shaving')
    expect(statusColor('shadowed')).toBe('blue')
    expect(statusColor('unknown')).toBe('gray')
  })

  it('names every declaration origin the core has', () => {
    const messages: Record<string, string> = { 'energy.origin.explicit': 'Metadata', 'energy.origin.contributed': 'Add-on' }
    const t = (key: string) => messages[key] ?? key
    expect(['EXPLICIT', 'CONTRIBUTED', 'DISCOVERED'].map((o) => originLabel(t, o))).toEqual(['Metadata', 'Add-on', 'Discovered'])
    expect(['EXPLICIT', 'CONTRIBUTED', 'DISCOVERED'].map((o) => originColor(o))).toEqual(['blue', 'purple', 'teal'])
    expect(originLabel(t, 'something_new')).toBe('Something new')
    expect(originColor(undefined)).toBe('gray')
  })

  it('covers every decision status and energy level the core has', () => {
    const statuses = ['APPLIED', 'SHADOWED', 'SUPERSEDED', 'DEFERRED', 'SUPPRESSED', 'WITHHELD', 'STOPPED', 'REJECTED']
    expect(statuses.filter((s) => statusColor(s) === 'gray' && !['SUPERSEDED', 'DEFERRED'].includes(s))).toEqual([])
    expect(['BLOCKED', 'NORMAL', 'ENCOURAGED', 'OVERCAPACITY'].map((l) => levelIndex(l))).toEqual([0, 1, 2, 3])
    expect(humanize('OVERCAPACITY')).toBe('Overcapacity')
  })
})

describe('durations, actions and times', () => {
  it('humanizes ISO durations', () => {
    expect(humanDuration('PT53.76S')).toBe('54 s')
    expect(humanDuration('PT15M')).toBe('15 min')
    expect(humanDuration('PT1H30M')).toBe('1 h 30 min')
    expect(humanDuration('PT1M30S')).toBe('1 min 30 s')
    expect(humanDuration('P1DT2H')).toBe('1 d 2 h')
    expect(humanDuration('soon')).toBe('soon')
  })
  it('humanizes durations inside a sentence', () => {
    expect(humanizeDurations('it has run for only PT51.56S of its declared minOn of PT15M')).toBe(
      'it has run for only 52 s of its declared minOn of 15 min'
    )
    expect(humanizeDurations('PTSD')).toBe('PTSD')
  })
  it('splits actions into verbs', () => {
    expect(actionVerb('ON')).toEqual({ id: 'on', value: '' })
    expect(actionVerb('hold')).toEqual({ id: 'hold', value: '' })
    expect(actionVerb('current=10 A')).toEqual({ id: 'current', value: '10 A' })
    expect(actionVerb('mode=boost')).toEqual({ id: 'mode', value: 'boost' })
    expect(actionVerb('power=800 W')).toEqual({ id: 'power', value: '800 W' })
    expect(actionVerb('stop')).toEqual({ id: 'stop', value: '' })
    expect(actionVerb('weird')).toEqual({ id: 'other', value: 'weird' })
  })
  it('words a stop in the unit of the Item', () => {
    expect(stopVerb('A')).toEqual({ key: 'pause', value: '0 A' })
    expect(stopVerb('W')).toEqual({ key: 'stopValue', value: '0 W' })
    expect(stopVerb(undefined)).toEqual({ key: 'stop', value: '' })
  })
  it('tells relative time', () => {
    const now = Date.parse('2026-12-04T12:00:00Z')
    expect(relativeTime('2026-12-04T11:58:00Z', now, 'en')).toBe('2 min. ago')
    expect(relativeTime('nonsense', now, 'en')).toBe('')
  })
  it('computes self-sufficiency', () => {
    expect(selfSufficiency(8000, -2000)).toBe(75)
    expect(selfSufficiency(8000, 500)).toBe(100)
    expect(selfSufficiency(0, 0)).toBeNull()
    expect(selfSufficiency(1000, -5000)).toBe(0)
  })
  it('splits parser messages', () => {
    expect(splitReason('could not be read: a consumer must declare a profile; more')).toEqual({
      message: 'could not be read',
      detail: 'a consumer must declare a profile; more'
    })
    expect(splitReason('short.')).toEqual({ message: 'short', detail: '' })
  })
})
