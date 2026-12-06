import { describe, expect, it } from 'vitest'

import {
  canFixSink,
  deviceLive,
  engineState,
  idList,
  levelThresholdsSet,
  partlyLive,
  shadowOn,
  withDeviceLive,
  withShadow
} from './energy-live'

describe('engine state', () => {
  it('tells what the engine really does', () => {
    expect(engineState({ shadow: false, stopped: true, actuating: true })).toBe('stopped')
    expect(engineState({ shadow: true, stopped: false, actuating: false })).toBe('shadow')
    expect(engineState({ shadow: false, stopped: false, actuating: true })).toBe('live')
    expect(engineState({ shadow: false, stopped: false, actuating: false })).toBe('idle')
  })

  it('copes with a core that does not report it', () => {
    expect(engineState({ shadow: false, stopped: false })).toBe('active')
  })

  it('offers the fix only when the target is what is missing', () => {
    expect(canFixSink({ actuationNote: 'no command target is set; set actuationSink to item to switch devices' })).toBe(true)
    expect(canFixSink({ actuationNote: 'the item sink is not installed' })).toBe(false)
    expect(canFixSink({})).toBe(false)
  })
})

describe('shadow mode', () => {
  it('is on unless it is switched off', () => {
    expect(shadowOn({})).toBe(true)
    expect(shadowOn({ shadow: true })).toBe(true)
    expect(shadowOn({ shadow: false })).toBe(false)
    expect(shadowOn({ shadow: 'false' })).toBe(false)
  })

  it('sets the command target to the Items when going live without one', () => {
    expect(withShadow({ shadow: true }, false)).toEqual({ shadow: false, actuationSink: 'item' })
    expect(withShadow({ actuationSink: '  ' }, false)).toEqual({ shadow: false, actuationSink: 'item' })
  })

  it('keeps a command target that is already set', () => {
    expect(withShadow({ actuationSink: 'mqtt' }, false)).toEqual({ shadow: false, actuationSink: 'mqtt' })
  })

  it('leaves the target as it is when going back to shadow mode', () => {
    expect(withShadow({ shadow: false, actuationSink: 'item' }, true)).toEqual({ shadow: true, actuationSink: 'item' })
  })

  it('takes back a target the draft set, but not one the site had', () => {
    const live = withShadow({}, false)
    expect(withShadow(live, true, {})).toEqual({ shadow: true })
    expect(withShadow({ shadow: false, actuationSink: 'item' }, true, { actuationSink: 'item' })).toEqual({
      shadow: true,
      actuationSink: 'item'
    })
  })

  it('does not change the configuration it is given', () => {
    const config = { shadow: true }
    withShadow(config, false)
    expect(config).toEqual({ shadow: true })
  })
})

describe('devices kept in shadow mode', () => {
  it('reads a list or comma separated text', () => {
    expect(idList(['A', ' B ', 'A'])).toEqual(['A', 'B'])
    expect(idList('A, B,,C')).toEqual(['A', 'B', 'C'])
    expect(idList(undefined)).toEqual([])
    expect(idList('')).toEqual([])
  })

  it('knows which devices are live', () => {
    const config = { shadow: false, shadowedParticipants: ['Boiler'] }
    expect(deviceLive(config, 'Ev')).toBe(true)
    expect(deviceLive(config, 'Boiler')).toBe(false)
    expect(deviceLive({ shadowedParticipants: [] }, 'Ev')).toBe(false)
  })

  const ids = ['Ev', 'Boiler', 'Dishwasher']

  it('hands over the first device while shadow mode is on, and keeps the others in it', () => {
    expect(withDeviceLive({ shadow: true }, ids, 'Ev', true)).toEqual({
      shadow: false,
      actuationSink: 'item',
      shadowedParticipants: ['Boiler', 'Dishwasher']
    })
  })

  it('hands over a further device by removing it from the list', () => {
    const config = { shadow: false, actuationSink: 'item', shadowedParticipants: ['Boiler', 'Dishwasher'] }
    expect(withDeviceLive(config, ids, 'Boiler', true).shadowedParticipants).toEqual(['Dishwasher'])
  })

  it('drops the setting once every device is live', () => {
    const config = { shadow: false, actuationSink: 'item', shadowedParticipants: ['Boiler'] }
    expect(withDeviceLive(config, ids, 'Boiler', true)).toEqual({ shadow: false, actuationSink: 'item' })
  })

  it('takes a device back to a dry run', () => {
    const config = { shadow: false, actuationSink: 'item' }
    expect(withDeviceLive(config, ids, 'Ev', false)).toEqual({ ...config, shadowedParticipants: ['Ev'] })
    expect(withDeviceLive({ ...config, shadowedParticipants: ['Ev'] }, ids, 'Ev', false).shadowedParticipants).toEqual(['Ev'])
  })
})

describe('partly live site', () => {
  const ids = ['Boiler', 'Ev', 'Heat', 'Dishwasher']

  it('counts the devices handed over', () => {
    expect(partlyLive({ shadow: false, shadowedParticipants: ['Boiler', 'Heat', 'Dishwasher'] }, ids)).toEqual({ live: 1, total: 4 })
    expect(partlyLive({ shadow: false, shadowedParticipants: 'Boiler,Heat' }, ids)).toEqual({ live: 2, total: 4 })
  })

  it('is not partly live while shadow mode is on, or when all or none are handed over', () => {
    expect(partlyLive({ shadowedParticipants: ids }, ids)).toBeNull()
    expect(partlyLive({ shadow: false }, ids)).toBeNull()
    expect(partlyLive({ shadow: false, shadowedParticipants: ids }, ids)).toBeNull()
  })

  it('ignores shadowed devices that are not steerable', () => {
    expect(partlyLive({ shadow: false, shadowedParticipants: ['Gone'] }, ids)).toBeNull()
  })
})

describe('level thresholds', () => {
  it('are set when either surplus threshold has a value', () => {
    expect(levelThresholdsSet({})).toBe(false)
    expect(levelThresholdsSet({ encouragedFrom: '' })).toBe(false)
    expect(levelThresholdsSet({ encouragedFrom: 500 })).toBe(true)
    expect(levelThresholdsSet({ overcapacityFrom: 0 })).toBe(true)
  })
})
