import { RESERVED_KEYS, knownKeys, kindOf, profileOf, roleOf, LEVEL_VALUES, BELOW_MINIMUM } from '@/assets/definitions/metadata/energy.js'

// Client-side mirror of the checks EnergyMetadataParser makes on an `energy` declaration. Errors are what the
// parser rejects, warnings what it accepts but reports. Anything this mirror cannot judge, such as an unfamiliar
// unit, is left alone: the parser has the last word.

const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/
const QUANTITY = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*([^\d\s].*)$/

// Factors to the base unit (watt, ampere) of the dimension.
const POWER_UNITS = { W: 1, kW: 1e3, MW: 1e6, GW: 1e9, mW: 1e-3, VA: 1, kVA: 1e3, MVA: 1e6, var: 1, kvar: 1e3, Mvar: 1e6 }
const CURRENT_UNITS = { A: 1, mA: 1e-3, kA: 1e3 }
// Units of other dimensions that are easy to mistake for a power or a current.
const OTHER_UNITS = ['Wh', 'kWh', 'MWh', 'V', 'kV', 'mV', 'Hz', 'h', 'm', 's', 'min', '°C', '%']

const ISO_DURATION = /^[+-]?P(?!$)(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+([.,]\d{0,9})?S)?)?$/i
const FREE_DURATION = new RegExp(
  '^(?:(\\d+)\\s*(?:d|days?))?\\s*(?:(\\d+)\\s*(?:h|hrs?|hours?))?\\s*(?:(\\d+)\\s*(?:m|mins?|minutes?))?' +
    '\\s*(?:(\\d+)\\s*(?:s|secs?|seconds?))?\\s*(?:(\\d+)\\s*(?:ms|milliseconds?))?$',
  'i'
)
const DAY_MS = 86400000
const FACTORS_MS = [DAY_MS, 3600000, 60000, 1000, 1]

function text(config, key) {
  const raw = config[key]
  if (raw === undefined || raw === null) return null
  const trimmed = String(raw).trim()
  return trimmed === '' ? null : trimmed
}

function flag(config, key) {
  const raw = config[key]
  if (typeof raw === 'boolean') return raw
  const value = text(config, key)
  return value !== null && value.toLowerCase() === 'true'
}

/** Reads a number the way the parser does: a number, or text holding one. Returns undefined for text that is not. */
function numberOf(config, key) {
  const raw = config[key]
  if (typeof raw === 'number') return raw
  const value = text(config, key)
  if (value === null) return null
  return NUMBER.test(value) ? Number(value) : undefined
}

/** Reads a quantity: `{ dimension: 'power' | 'current' | 'other' | 'unknown', base }`, or undefined when unreadable. */
export function quantityOf(config, key) {
  const raw = config[key]
  if (typeof raw === 'number') return { dimension: 'power', base: raw }
  const value = text(config, key)
  if (value === null) return null
  if (NUMBER.test(value)) return { dimension: 'power', base: Number(value) }
  const match = QUANTITY.exec(value)
  if (!match) return undefined
  const amount = Number(match[1])
  const unit = match[2].trim()
  if (Object.hasOwn(POWER_UNITS, unit)) return { dimension: 'power', base: amount * POWER_UNITS[unit] }
  if (Object.hasOwn(CURRENT_UNITS, unit)) return { dimension: 'current', base: amount * CURRENT_UNITS[unit] }
  return { dimension: OTHER_UNITS.includes(unit) ? 'other' : 'unknown', base: amount }
}

/** Reads a duration in milliseconds: ISO-8601 or `1d 1h 15m 30s 500ms`. Returns undefined when unreadable. */
export function durationOf(config, key) {
  const value = text(config, key)
  if (value === null) return null
  const iso = ISO_DURATION.exec(value)
  if (iso) {
    const sign = value.startsWith('-') ? -1 : 1
    const seconds = iso[5] ? Number(iso[5].slice(0, -1).replace(',', '.')) : 0
    const days = iso[1] ? parseInt(iso[1], 10) : 0
    const hours = iso[3] ? parseInt(iso[3], 10) : 0
    const minutes = iso[4] ? parseInt(iso[4], 10) : 0
    return sign * (days * DAY_MS + hours * 3600000 + minutes * 60000 + seconds * 1000)
  }
  const match = FREE_DURATION.exec(value)
  if (!match || match.slice(1).every((group) => group === undefined)) return undefined
  return FACTORS_MS.reduce((total, factor, index) => total + (match[index + 1] ? parseInt(match[index + 1], 10) * factor : 0), 0)
}

function checkQuantity(config, key, accepted, errors) {
  const quantity = quantityOf(config, key)
  if (quantity === undefined) {
    errors.push(`'${key}' must be a number of watts or a quantity such as '6 A' but was '${text(config, key)}'`)
    return null
  }
  if (quantity && quantity.dimension === 'other') {
    errors.push(`'${key}' must be ${accepted} but was '${text(config, key)}'`)
    return null
  }
  return quantity
}

function checkDuration(config, key, errors, { positive = false } = {}) {
  const duration = durationOf(config, key)
  if (duration === undefined) {
    errors.push(`'${key}' must be a duration such as '45 m' or 'PT45M' but was '${text(config, key)}'`)
    return null
  }
  if (duration !== null && (positive ? duration <= 0 : duration < 0)) {
    errors.push(`'${key}' must be ${positive ? 'positive' : 'not negative'} but was '${text(config, key)}'`)
  }
  return duration
}

/** A power or a current bound: min, max and the acknowledgement tolerance. */
function checkBound(config, key, errors) {
  const quantity = checkQuantity(config, key, 'a power or a current', errors)
  if (quantity && quantity.dimension === 'unknown') return null
  return quantity
}

function checkPower(config, key, errors, { notNegative = true } = {}) {
  const quantity = checkQuantity(config, key, 'a power', errors)
  if (!quantity) return null
  if (quantity.dimension === 'current') {
    errors.push(`'${key}' must be a power but was '${text(config, key)}'`)
    return null
  }
  if (notNegative && quantity.base < 0) errors.push(`'${key}' must not be negative but was '${text(config, key)}'`)
  return quantity
}

/** Checks a pair of bounds for the same dimension and their order. */
function checkRange(minimum, maximum, minName, maxName, errors) {
  if (!minimum || !maximum || minimum.dimension === 'unknown' || maximum.dimension === 'unknown') return
  if (minimum.dimension !== maximum.dimension) {
    errors.push(`'${minName}' and '${maxName}' must both be powers or both be currents`)
  } else if (minimum.base > maximum.base) {
    errors.push(`'${minName}' must not exceed '${maxName}'`)
  }
}

function checkCommon(config, errors) {
  const priority = numberOf(config, 'priority')
  if (priority === undefined) errors.push(`'priority' must be a number but was '${text(config, 'priority')}'`)
  else if (priority !== null && !Number.isInteger(priority)) errors.push(`'priority' must be a whole number but was ${priority}`)
  checkDuration(config, 'ackWindow', errors, { positive: true })
  checkDuration(config, 'maxAge', errors, { positive: true })
  const tolerance = checkBound(config, 'ackTolerance', errors)
  if (tolerance && tolerance.base < 0) errors.push(`'ackTolerance' must not be negative but was '${text(config, 'ackTolerance')}'`)
}

function checkProvider(config, errors, warnings) {
  if (text(config, 'role') === null) {
    errors.push("a provider must declare a 'role', one of [grid, pv, battery]")
  } else if (!roleOf(config)) {
    errors.push(`'${text(config, 'role')}' is not a known role`)
  }
  for (const key of RESERVED_KEYS) {
    if (Object.hasOwn(config, key)) warnings.push(`key '${key}' is reserved and not supported yet; it is ignored`)
  }
  if (roleOf(config) === 'pv' && text(config, 'returnMeter') !== null) {
    warnings.push("'returnMeter' does nothing for a pv provider and is ignored")
  }
  const control = text(config, 'control')
  const minimum = checkBound(config, 'min', errors)
  const maximum = checkBound(config, 'max', errors)
  const declared = (key) => text(config, key) !== null
  if (control !== null && (!declared('min') || !declared('max'))) {
    errors.push("a controllable provider must declare both 'min' and 'max', as powers or as currents")
  }
  if (control === null && (declared('min') || declared('max'))) {
    warnings.push("'min'/'max' clamp a setpoint, but no 'control' item is declared, so nothing is clamped")
  }
  checkRange(minimum, maximum, 'min', 'max', errors)
  checkCommon(config, errors)
}

function checkSimple(config, errors) {
  checkPower(config, 'onThreshold', errors)
  checkPower(config, 'ratedPower', errors)
  const minOn = checkDuration(config, 'minOn', errors)
  const maxOn = checkDuration(config, 'maxOn', errors)
  const minOff = checkDuration(config, 'minOff', errors)
  const maxOff = checkDuration(config, 'maxOff', errors)
  if (minOn !== null && maxOn !== null && minOn > maxOn) errors.push("'minOn' must not exceed 'maxOn'")
  if (minOff !== null && maxOff !== null && minOff > maxOff) errors.push("'minOff' must not exceed 'maxOff'")
  const level = text(config, 'level')
  if (level !== null && level.toLowerCase() !== 'never') {
    const known = LEVEL_VALUES
    if (/^\d$/.test(level) ? Number(level) > 3 : !known.includes(level.toLowerCase())) {
      errors.push(`'${level}' is not a known energy level, expected one of [${known.join(', ')}]`)
    }
  }
}

function checkControllable(config, errors) {
  const minimum = checkBound(config, 'min', errors)
  const maximum = checkBound(config, 'max', errors)
  if (text(config, 'min') === null || text(config, 'max') === null) {
    errors.push("a controllable consumer must declare both 'min' and 'max', as powers or as currents")
  }
  checkRange(minimum, maximum, 'min', 'max', errors)
  const below = text(config, 'belowMinimum')
  if (below !== null && !BELOW_MINIMUM.some((option) => option.value === below.toLowerCase())) {
    errors.push(`'belowMinimum' must be 'stop' or 'hold' but was '${below}'`)
  }
}

function checkMode(config, errors) {
  const declared = text(config, 'modes')
  if (declared === null) {
    errors.push("a mode-controllable consumer must declare its 'modes' as a comma-separated list, most restricted first")
    return
  }
  const modes = declared
    .split(',')
    .map((mode) => mode.trim())
    .filter((mode) => mode !== '')
  if (modes.length < 2) errors.push(`'modes' must hold at least two entries but held ${modes.length}`)
  if (new Set(modes).size !== modes.length) errors.push(`'modes' must not repeat but were [${modes.join(', ')}]`)
  const draws = text(config, 'modeDraws')
  if (draws === null) return
  for (const entry of draws.split(',')) {
    const trimmed = entry.trim()
    if (trimmed === '') continue
    const equals = trimmed.indexOf('=')
    if (equals <= 0 || equals === trimmed.length - 1) {
      errors.push(`'modeDraws' entries read 'mode=power', as in 'forced=2400', but held '${trimmed}'`)
      continue
    }
    const mode = trimmed.slice(0, equals).trim()
    const draw = checkPower({ modeDraws: trimmed.slice(equals + 1).trim() }, 'modeDraws', errors)
    if (draw === null) continue
    if (!modes.includes(mode)) errors.push(`a declared draw names mode '${mode}' which is not one of [${modes.join(', ')}]`)
  }
}

function checkBatch(config, errors) {
  const key = text(config, 'ratedPower') !== null ? 'ratedPower' : 'ratedW'
  const rated = checkPower(config, key, errors, { notNegative: false })
  if (rated && rated.base <= 0) errors.push(`'${key}' must be positive but was '${text(config, key)}'`)
  const hours = numberOf(config, 'runtimeHours')
  if (hours === undefined) {
    errors.push(`'runtimeHours' must be a number but was '${text(config, 'runtimeHours')}'`)
  } else if (hours !== null && Math.round(hours * 3600000) <= 0) {
    errors.push('runtime must be positive')
  }
  const hasRating = text(config, 'ratedPower') !== null || text(config, 'ratedW') !== null
  if (!hasRating || hours === null) {
    errors.push("a batch consumer must declare both 'ratedPower' and 'runtimeHours'")
  }
  const shape = text(config, 'shape')
  if (shape === null) return
  const samples = []
  for (const sample of shape.split(',')) {
    const trimmed = sample.trim()
    if (trimmed === '') continue
    if (!NUMBER.test(trimmed)) {
      errors.push(`'shape' must be a number but was '${trimmed}'`)
      return
    }
    samples.push(Number(trimmed))
  }
  if (!samples.length) errors.push('samples must not be empty')
  else if (samples.some((sample) => sample < 0)) errors.push('samples must be finite and not negative')
  else if (samples.every((sample) => sample === 0)) errors.push('samples must not be all zero')
}

function checkDemand(config, errors) {
  const kilowattHours = numberOf(config, 'demandKwh')
  const hour = numberOf(config, 'deadlineHour')
  if (kilowattHours === undefined) errors.push(`'demandKwh' must be a number but was '${text(config, 'demandKwh')}'`)
  if (hour === undefined) errors.push(`'deadlineHour' must be a number but was '${text(config, 'deadlineHour')}'`)
  if (kilowattHours === undefined || hour === undefined) return
  if (kilowattHours === null && hour === null) return
  if (kilowattHours === null || hour === null) {
    errors.push("'demandKwh' and 'deadlineHour' must be declared together")
    return
  }
  if (!Number.isInteger(hour)) errors.push(`'deadlineHour' must be a whole number but was ${hour}`)
  else if (hour < 0 || hour > 23) errors.push("'deadlineHour' must be an hour of the day (0-23)")
  if (kilowattHours < 0) errors.push(`'demandKwh' must not be negative but was ${kilowattHours}`)
}

function checkPhases(config, errors) {
  const declared = text(config, 'phases')
  if (declared === null) return
  for (const phase of declared.split(',')) {
    const trimmed = phase.trim()
    if (trimmed === '') continue
    if (!NUMBER.test(trimmed)) errors.push(`'phases' must be a number but was '${trimmed}'`)
    else if (!Number.isInteger(Number(trimmed))) errors.push(`'phases' must be whole numbers but held '${trimmed}'`)
    else if (Number(trimmed) < 1 || Number(trimmed) > 3) errors.push(`'phases' are the integer indices 1..3 but was ${trimmed}`)
  }
}

function checkConsumer(config, errors, warnings) {
  const profile = profileOf(config)
  if (text(config, 'profile') === null) {
    errors.push("a consumer must declare a 'profile', one of simple, controllable, mode, batch")
  } else if (!profile) {
    errors.push(`'${text(config, 'profile')}' is not a known profile, which must be one of simple, controllable, mode, batch`)
  }
  const never = (text(config, 'level') ?? '').toLowerCase() === 'never'
  if (!flag(config, 'handsOff') && never) {
    warnings.push("'level=\"never\"' now reads as 'handsOff=true', which every profile class carries, not as a level gate")
  }
  if (profile && profile !== 'simple' && Object.hasOwn(config, 'level') && !never) {
    warnings.push(`'level' is only carried by Simple consumers and is ignored for a ${profile} one`)
  }
  switch (profile) {
    case 'simple':
      checkSimple(config, errors)
      break
    case 'controllable':
      checkControllable(config, errors)
      break
    case 'mode':
      checkMode(config, errors)
      break
    case 'batch':
      checkBatch(config, errors)
      break
  }
  checkDemand(config, errors)
  checkPhases(config, errors)
  checkCommon(config, errors)
}

/**
 * Checks an `energy` declaration the way the parser does.
 * @param {string} value the metadata value
 * @param {object} config the metadata configuration
 * @returns {{ errors: string[], warnings: string[] }}
 */
export function validateEnergyMetadata(value, config) {
  const errors = []
  const warnings = []
  const configuration = config ?? {}
  const kind = kindOf(value)
  if (!kind) {
    errors.push(`'${value ?? ''}' is not a valid energy declaration, expected 'provider' or 'consumer'`)
    return { errors, warnings }
  }
  const known = knownKeys(value, configuration)
  for (const key of Object.keys(configuration)) {
    if (!known.includes(key)) warnings.push(`key '${key}' is unknown here and is ignored`)
  }
  if (kind === 'provider') checkProvider(configuration, errors, warnings)
  else checkConsumer(configuration, errors, warnings)
  return { errors, warnings }
}
