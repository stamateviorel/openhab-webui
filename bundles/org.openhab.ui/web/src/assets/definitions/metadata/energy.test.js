import { describe, it, expect } from 'vitest'
import { energyParameters, kindOf, knownKeys, parameterGroups, profileOf, roleOf, staleKeys, unknownKeys } from './energy.js'
import { validateEnergyMetadata, durationOf, quantityOf } from './energy-validation.js'

const names = (value, config) => energyParameters(value, config).map((parameter) => parameter.name)

describe('energy metadata definitions', () => {
  it('reads the kind, role and profile the way the parser does', () => {
    expect(kindOf(' Provider ')).toBe('provider')
    expect(kindOf('consumer')).toBe('consumer')
    expect(kindOf('load')).toBeNull()
    expect(roleOf({ role: 'Solar' })).toBe('pv')
    expect(roleOf({ role: 'storage' })).toBe('battery')
    expect(roleOf({ role: 'wind' })).toBeNull()
    expect(profileOf({ profile: 'ModeControllable' })).toBe('mode')
    expect(profileOf({ profile: 'toString' })).toBeNull()
  })

  it('offers nothing before a kind is chosen', () => {
    expect(names('', {})).toEqual([])
  })

  it('shows only the fields of the chosen consumer profile', () => {
    expect(names('consumer', {})).toContain('profile')
    expect(names('consumer', {})).not.toContain('onThreshold')
    expect(names('consumer', { profile: 'simple' })).toEqual(expect.arrayContaining(['level', 'onThreshold', 'minOn']))
    expect(names('consumer', { profile: 'simple' })).not.toContain('modes')
    expect(names('consumer', { profile: 'controllable' })).toEqual(expect.arrayContaining(['min', 'max', 'belowMinimum']))
    expect(names('consumer', { profile: 'simple' })).not.toContain('belowMinimum')
    expect(names('consumer', { profile: 'batch' })).toEqual(expect.arrayContaining(['ratedPower', 'runtimeHours', 'shape']))
    expect(names('consumer', { profile: 'mode' })).toEqual(expect.arrayContaining(['modes', 'modeDraws']))
    expect(names('consumer', { profile: 'mode' })).not.toContain('min')
  })

  it('shows the clamp and the state of charge of a provider only where they apply', () => {
    expect(names('provider', { role: 'grid' })).not.toContain('min')
    expect(names('provider', { role: 'grid' })).not.toContain('soc')
    expect(names('provider', { role: 'battery', control: 'Battery_Setpoint' })).toEqual(expect.arrayContaining(['min', 'max', 'soc']))
    expect(names('provider', { role: 'storage' })).toContain('soc')
  })

  it('never hides a key that is already declared', () => {
    expect(names('provider', { role: 'grid', soc: 'Grid_Soc', min: -100 })).toEqual(expect.arrayContaining(['soc', 'min', 'max']))
    expect(names('consumer', { profile: 'batch', ratedW: 900 })).toContain('ratedW')
  })

  it('puts every parameter in a known group', () => {
    const groups = parameterGroups.map((group) => group.name)
    const all = [
      ...energyParameters('provider', { role: 'battery', control: 'x', soc: 'y' }),
      ...['simple', 'controllable', 'batch', 'mode'].flatMap((profile) => energyParameters('consumer', { profile, ratedW: 1 }))
    ]
    all.forEach((parameter) => expect(groups).toContain(parameter.groupName))
  })

  it('offers the two below-minimum choices of a setpoint consumer and knows the key', () => {
    const parameter = energyParameters('consumer', { profile: 'controllable' }).find((p) => p.name === 'belowMinimum')
    expect(parameter.options.map((o) => o.value)).toEqual(['stop', 'hold'])
    expect(knownKeys('consumer', { profile: 'controllable' })).toContain('belowMinimum')
    expect(staleKeys('consumer', { profile: 'simple', belowMinimum: 'hold' })).toEqual(['belowMinimum'])
  })

  it('lists the keys that stop applying when the kind or the profile changes', () => {
    expect(staleKeys('provider', { role: 'pv', profile: 'simple', priority: 5 })).toEqual(['profile'])
    expect(staleKeys('consumer', { profile: 'controllable', min: 6, max: 16, onThreshold: 5 })).toEqual(['onThreshold'])
    expect(staleKeys('', { anything: 1 })).toEqual([])
    expect(staleKeys('provider', { role: 'pv', returnMeter: 'X', soc: 'Y', meter: 'Z' })).toEqual(['returnMeter', 'soc'])
    expect(staleKeys('provider', { role: 'battery', returnMeter: 'X', soc: 'Y' })).toEqual([])
    expect(knownKeys('provider', {})).toEqual(expect.arrayContaining(['price', 'schedule', 'phase3']))
  })

  it('keeps keys it does not know and reports them instead', () => {
    const config = { profile: 'simple', futureKey: 1, userNote: 'x' }
    expect(staleKeys('consumer', config)).toEqual([])
    expect(unknownKeys('consumer', config)).toEqual(['futureKey', 'userNote'])
    expect(unknownKeys('', config)).toEqual([])
  })
})

describe('quantities and durations', () => {
  it('reads a bare number as watts and converts the units it knows', () => {
    expect(quantityOf({ a: 800 }, 'a')).toEqual({ dimension: 'power', base: 800 })
    expect(quantityOf({ a: '2.4 kW' }, 'a')).toEqual({ dimension: 'power', base: 2400 })
    expect(quantityOf({ a: '16 A' }, 'a')).toEqual({ dimension: 'current', base: 16 })
    expect(quantityOf({ a: '16A' }, 'a')).toEqual({ dimension: 'current', base: 16 })
    expect(quantityOf({ a: '5 kWh' }, 'a').dimension).toBe('other')
    expect(quantityOf({ a: '5 furlongs' }, 'a').dimension).toBe('unknown')
    expect(quantityOf({ a: 'lots' }, 'a')).toBeUndefined()
    expect(quantityOf({}, 'a')).toBeNull()
  })

  it('reads ISO and free-form durations', () => {
    expect(durationOf({ d: '45 m' }, 'd')).toBe(2700000)
    expect(durationOf({ d: '1h 30m' }, 'd')).toBe(5400000)
    expect(durationOf({ d: '1d1h15m30s500ms' }, 'd')).toBe(90930500)
    expect(durationOf({ d: 'PT45M' }, 'd')).toBe(2700000)
    expect(durationOf({ d: 'PT0.5S' }, 'd')).toBe(500)
    expect(durationOf({ d: 'soon' }, 'd')).toBeUndefined()
    expect(durationOf({ d: '45' }, 'd')).toBeUndefined()
  })
})

describe('validateEnergyMetadata', () => {
  const errorsOf = (value, config) => validateEnergyMetadata(value, config).errors
  const warningsOf = (value, config) => validateEnergyMetadata(value, config).warnings

  it('accepts a complete declaration of each kind', () => {
    expect(validateEnergyMetadata('provider', { role: 'grid' })).toEqual({ errors: [], warnings: [] })
    expect(
      validateEnergyMetadata('provider', { role: 'battery', control: 'Setpoint', min: -5000, max: '5 kW', soc: 'Soc', invert: true })
    ).toEqual({ errors: [], warnings: [] })
    expect(validateEnergyMetadata('consumer', { profile: 'simple' })).toEqual({ errors: [], warnings: [] })
    expect(validateEnergyMetadata('consumer', { profile: 'controllable', min: '6 A', max: '16 A', priority: 10 })).toEqual({
      errors: [],
      warnings: []
    })
    expect(validateEnergyMetadata('consumer', { profile: 'batch', ratedPower: 2000, runtimeHours: 1.5, shape: '1, 0.5' })).toEqual({
      errors: [],
      warnings: []
    })
    expect(
      validateEnergyMetadata('consumer', { profile: 'mode', modes: 'blocked, normal, forced', modeDraws: 'normal=800, forced=2400 W' })
    ).toEqual({ errors: [], warnings: [] })
  })

  it('rejects a declaration that is neither provider nor consumer', () => {
    expect(errorsOf('', {})).toHaveLength(1)
    expect(errorsOf('load', {})).toHaveLength(1)
  })

  it('requires a provider role and knows the aliases', () => {
    expect(errorsOf('provider', {})[0]).toContain("'role'")
    expect(errorsOf('provider', { role: 'wind' })[0]).toContain('not a known role')
    expect(errorsOf('provider', { role: 'solar' })).toEqual([])
  })

  it('requires both clamp bounds with a control item, and warns about a clamp without one', () => {
    expect(errorsOf('provider', { role: 'battery', control: 'Setpoint', min: -100 })[0]).toContain('both')
    expect(errorsOf('consumer', { profile: 'controllable', min: '6 A', max: '16 A', belowMinimum: 'hold' })).toEqual([])
    expect(errorsOf('consumer', { profile: 'controllable', min: '6 A', max: '16 A', belowMinimum: 'stop' })).toEqual([])
    expect(errorsOf('consumer', { profile: 'controllable', min: '6 A', max: '16 A', belowMinimum: 'never' })[0]).toContain('belowMinimum')
    expect(errorsOf('provider', { role: 'battery', control: 'Setpoint' })[0]).toContain('both')
    expect(errorsOf('provider', { role: 'battery', min: -100, max: 100 })).toEqual([])
    expect(warningsOf('provider', { role: 'battery', min: -100, max: 100 })[0]).toContain('nothing is clamped')
  })

  it('checks the order and the dimension of a clamp', () => {
    expect(errorsOf('provider', { role: 'pv', control: 'c', min: '5 kW', max: 3000 })[0]).toContain('must not exceed')
    expect(errorsOf('provider', { role: 'pv', control: 'c', min: '6 A', max: 3000 })[0]).toContain('both be currents')
    expect(errorsOf('provider', { role: 'pv', control: 'c', min: '1 kW', max: 3000 })).toEqual([])
  })

  it('reports unreadable quantities, durations and priorities', () => {
    expect(errorsOf('provider', { role: 'grid', ackTolerance: 'a bit' })[0]).toContain("'ackTolerance'")
    expect(errorsOf('provider', { role: 'grid', ackTolerance: -5 })[0]).toContain('not be negative')
    expect(errorsOf('provider', { role: 'grid', ackWindow: 'soon' })[0]).toContain("'ackWindow'")
    expect(errorsOf('provider', { role: 'grid', maxAge: 'PT0S' })[0]).toContain('positive')
    expect(errorsOf('provider', { role: 'grid', priority: 1.5 })[0]).toContain('whole number')
    expect(errorsOf('provider', { role: 'grid', priority: '10' })).toEqual([])
  })

  it('does not judge units it does not know', () => {
    expect(errorsOf('provider', { role: 'pv', control: 'c', min: '1 furlong', max: 3000 })).toEqual([])
  })

  it('warns about reserved and unknown keys', () => {
    expect(warningsOf('provider', { role: 'grid', price: 'Price' })).toEqual([
      "key 'price' is reserved and not supported yet; it is ignored"
    ])
    expect(warningsOf('provider', { role: 'grid', profile: 'simple' })).toEqual(["key 'profile' is unknown here and is ignored"])
    expect(warningsOf('consumer', { profile: 'simple', modes: 'a,b' })).toEqual(["key 'modes' is unknown here and is ignored"])
  })

  it('requires a known consumer profile', () => {
    expect(errorsOf('consumer', {})[0]).toContain("'profile'")
    expect(errorsOf('consumer', { profile: 'magic' })[0]).toContain('not a known profile')
  })

  it('checks the simple profile', () => {
    expect(errorsOf('consumer', { profile: 'simple', onThreshold: '6 A' })[0]).toContain('must be a power')
    expect(errorsOf('consumer', { profile: 'simple', ratedPower: -1 })[0]).toContain('not be negative')
    expect(errorsOf('consumer', { profile: 'simple', minOn: '2h', maxOn: '1h' })[0]).toContain("'minOn' must not exceed 'maxOn'")
    expect(errorsOf('consumer', { profile: 'simple', minOff: '1h', maxOff: '2h' })).toEqual([])
    expect(errorsOf('consumer', { profile: 'simple', level: 'encouraged' })).toEqual([])
    expect(errorsOf('consumer', { profile: 'simple', level: '2' })).toEqual([])
    expect(errorsOf('consumer', { profile: 'simple', level: '7' })[0]).toContain('not a known energy level')
    expect(errorsOf('consumer', { profile: 'simple', level: 'sometimes' })[0]).toContain('not a known energy level')
  })

  it('reports the legacy level "never" as hands off, and a level on a non-simple profile', () => {
    expect(warningsOf('consumer', { profile: 'simple', level: 'never' })[0]).toContain('handsOff')
    expect(warningsOf('consumer', { profile: 'simple', level: 'never', handsOff: true })).toEqual([])
    expect(warningsOf('consumer', { profile: 'controllable', min: 1, max: 2, level: 'normal' })).toEqual(
      expect.arrayContaining(["'level' is only carried by Simple consumers and is ignored for a controllable one"])
    )
  })

  it('requires both bounds of a controllable consumer', () => {
    expect(errorsOf('consumer', { profile: 'controllable' })[0]).toContain('both')
    expect(errorsOf('consumer', { profile: 'controllable', min: '6 A' })[0]).toContain('both')
    expect(errorsOf('consumer', { profile: 'controllable', min: '16 A', max: '6 A' })[0]).toContain('must not exceed')
  })

  it('checks the mode profile', () => {
    expect(errorsOf('consumer', { profile: 'mode' })[0]).toContain("'modes'")
    expect(errorsOf('consumer', { profile: 'mode', modes: 'only' })[0]).toContain('at least two')
    expect(errorsOf('consumer', { profile: 'mode', modes: 'a, b, a' })[0]).toContain('must not repeat')
    expect(errorsOf('consumer', { profile: 'mode', modes: 'a, b', modeDraws: 'a' })[0]).toContain('mode=power')
    expect(errorsOf('consumer', { profile: 'mode', modes: 'a, b', modeDraws: 'c=100' })[0]).toContain("names mode 'c'")
    expect(errorsOf('consumer', { profile: 'mode', modes: 'a, b', modeDraws: 'a=-100' })[0]).toContain('not be negative')
    expect(errorsOf('consumer', { profile: 'mode', modes: 'a, b', modeDraws: 'a=6 A' })[0]).toContain('must be a power')
  })

  it('checks the batch profile and accepts the legacy rated key', () => {
    expect(errorsOf('consumer', { profile: 'batch' })[0]).toContain('both')
    expect(errorsOf('consumer', { profile: 'batch', ratedPower: 2000 })[0]).toContain('both')
    expect(errorsOf('consumer', { profile: 'batch', ratedW: 2000, runtimeHours: 2 })).toEqual([])
    expect(errorsOf('consumer', { profile: 'batch', ratedPower: 0, runtimeHours: 2 })[0]).toContain('positive')
    expect(errorsOf('consumer', { profile: 'batch', ratedPower: 2000, runtimeHours: 0 })[0]).toContain('positive')
    expect(errorsOf('consumer', { profile: 'batch', ratedPower: 2000, runtimeHours: 1, shape: '1, x' })[0]).toContain("'shape'")
    expect(errorsOf('consumer', { profile: 'batch', ratedPower: 2000, runtimeHours: 1, shape: '0, 0' })[0]).toContain('all zero')
    expect(errorsOf('consumer', { profile: 'batch', ratedPower: 2000, runtimeHours: 1, shape: '1, -1' })[0]).toContain('not negative')
  })

  it('checks the demand, the phases and the common fields of a consumer', () => {
    const base = { profile: 'simple' }
    expect(errorsOf('consumer', { ...base, demandKwh: 10 })[0]).toContain('together')
    expect(errorsOf('consumer', { ...base, deadlineHour: 7 })[0]).toContain('together')
    expect(errorsOf('consumer', { ...base, demandKwh: 10, deadlineHour: 24 })[0]).toContain('0-23')
    expect(errorsOf('consumer', { ...base, demandKwh: 10, deadlineHour: 6.5 })[0]).toContain('whole number')
    expect(errorsOf('consumer', { ...base, demandKwh: 10, deadlineHour: '7' })).toEqual([])
    expect(errorsOf('consumer', { ...base, phases: '1,2,3' })).toEqual([])
    expect(errorsOf('consumer', { ...base, phases: '1, 4' })[0]).toContain('1..3')
    expect(errorsOf('consumer', { ...base, phases: '1.5' })[0]).toContain('whole numbers')
    expect(errorsOf('consumer', { ...base, phases: 'L1' })[0]).toContain('must be a number')
    expect(errorsOf('consumer', { ...base, ackWindow: '10 m', ackTolerance: '0.5 A', maxAge: 'PT5M' })).toEqual([])
  })

  it('offers the cumulative energy meters where the parser reads them', () => {
    expect(names('provider', { role: 'grid' })).toEqual(expect.arrayContaining(['meter', 'returnMeter']))
    expect(names('provider', { role: 'battery' })).toEqual(expect.arrayContaining(['meter', 'returnMeter']))
    expect(names('provider', { role: 'pv' })).toContain('meter')
    expect(names('provider', { role: 'pv' })).not.toContain('returnMeter')
    expect(names('provider', { role: 'pv', returnMeter: 'Pv_Total' })).toContain('returnMeter')
    expect(names('consumer', { profile: 'simple' })).toContain('meter')
    expect(names('consumer', { profile: 'simple' })).not.toContain('returnMeter')
    expect(knownKeys('consumer', {})).toContain('meter')
    expect(energyParameters('consumer', { profile: 'simple' }).find((x) => x.name === 'meter').filterCriteria).toEqual([
      { name: 'type', value: 'Number' }
    ])
  })

  it('warns that a return meter on a pv provider is ignored', () => {
    const { errors, warnings } = validateEnergyMetadata('provider', { role: 'pv', returnMeter: 'Pv_Total' })
    expect(errors).toEqual([])
    expect(warnings.join(' ')).toContain("'returnMeter'")
    expect(validateEnergyMetadata('provider', { role: 'grid', meter: 'A', returnMeter: 'B' })).toEqual({ errors: [], warnings: [] })
  })
})
