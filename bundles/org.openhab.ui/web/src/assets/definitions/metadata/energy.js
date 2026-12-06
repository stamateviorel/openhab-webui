// Grammar of the `energy` item metadata, as read by the energy framework in openhab-core
// (EnergyMetadataParser). The metadata value is `provider` or `consumer`; everything else is configuration.

export const KINDS = [
  {
    value: 'provider',
    label: 'Energy source',
    description: 'Where energy comes from or goes to: the grid connection, solar panels or a home battery'
  },
  {
    value: 'consumer',
    label: 'Device',
    description: 'Something that uses energy and that the energy manager may switch on and off, adjust, start or put in a mode'
  }
]

export const ROLES = [
  { value: 'grid', label: 'Grid' },
  { value: 'pv', label: 'PV' },
  { value: 'battery', label: 'Battery' }
]

const ROLE_ALIASES = { solar: 'pv', storage: 'battery' }

/** Returns the canonical role (`grid`, `pv`, `battery`) of a configuration, resolving the aliases, or null. */
export function roleOf(config) {
  const role = String(config?.role ?? '')
    .trim()
    .toLowerCase()
  const canonical = ROLE_ALIASES[role] ?? role
  return ROLES.some((r) => r.value === canonical) ? canonical : null
}

export const PROFILES = [
  { value: 'simple', label: 'Switch on and off' },
  { value: 'controllable', label: 'Adjust its power' },
  { value: 'batch', label: 'Start a program' },
  { value: 'mode', label: 'Choose a mode (for example SG-ready)' }
]

/** What a setpoint consumer does while the solar surplus stays below its minimum. `stop` is the default. */
export const BELOW_MINIMUM = [
  { value: 'stop', label: 'Solar only: pause when there is not enough surplus' },
  { value: 'hold', label: 'Minimum + solar: never below the minimum, top up with surplus' }
]

export const LEVELS = [
  { value: 'always', label: 'Always' },
  { value: 'normal', label: 'Not when power is expensive or short' },
  { value: 'encouraged', label: 'When it is a good time to use power' },
  { value: 'overcapacity', label: 'Only with lots of spare power' }
]

/** Every level word the parser reads: the ones above, and `blocked`, the lowest level, which means the same as `always`. */
export const LEVEL_VALUES = [...LEVELS.map((l) => l.value), 'blocked']

// What the selectable cards of the metadata editor show: an icon (f7) and a few examples each.
export const ROLE_CARDS = [
  { value: 'grid', label: 'Grid', icon: 'bolt_fill', example: 'Meter where the power comes in' },
  { value: 'pv', label: 'Solar', icon: 'sun_max_fill', example: 'Solar inverter output' },
  { value: 'battery', label: 'Battery', icon: 'battery_100', example: 'Home battery' }
]

export const PROFILE_CARDS = [
  { value: 'simple', label: 'Switch on and off', icon: 'power', example: 'Boiler, immersion heater, pool pump' },
  { value: 'controllable', label: 'Adjust its power', icon: 'slider_horizontal_3', example: 'Car charger, heat pump' },
  { value: 'batch', label: 'Start a program', icon: 'timer', example: 'Dishwasher, washing machine' },
  { value: 'mode', label: 'Choose a mode', icon: 'gearshape_fill', example: 'SG-ready heat pump' }
]

export const DEFAULT_PRIORITY = 100

const COMMON_KEYS = ['id', 'priority', 'sink', 'ackWindow', 'ackTolerance', 'maxAge']
const PROVIDER_KEYS = [
  ...COMMON_KEYS,
  'meter',
  'returnMeter',
  'role',
  'control',
  'min',
  'max',
  'soc',
  'invert',
  'phase1',
  'phase2',
  'phase3'
]
const CONSUMER_KEYS = [
  ...COMMON_KEYS,
  'meter',
  'profile',
  'measure',
  'ready',
  'handsOff',
  'phases',
  'demandKwh',
  'deadlineHour',
  'consecutive'
]
const PROFILE_KEYS = {
  simple: ['level', 'onThreshold', 'ratedPower', 'minOn', 'maxOn', 'minOff', 'maxOff'],
  controllable: ['min', 'max', 'belowMinimum'],
  mode: ['modes', 'modeDraws'],
  batch: ['ratedW', 'ratedPower', 'runtimeHours', 'shape']
}
// Keys the parser recognizes but ignores.
export const RESERVED_KEYS = ['price', 'schedule']

/** Returns the canonical kind (`provider`, `consumer`) of a metadata value, or null when it is neither. */
export function kindOf(value) {
  const kind = String(value ?? '')
    .trim()
    .toLowerCase()
  return kind === 'provider' || kind === 'consumer' ? kind : null
}

/** Returns the canonical profile class of a configuration (`simple`, `controllable`, `mode`, `batch`), or null. */
export function profileOf(config) {
  const profile = String(config?.profile ?? '')
    .trim()
    .toLowerCase()
  if (profile === 'modecontrollable') return 'mode'
  return Object.hasOwn(PROFILE_KEYS, profile) ? profile : null
}

/** Returns the configuration keys the parser reads for a declaration; everything else is ignored with a warning. */
export function knownKeys(value, config) {
  switch (kindOf(value)) {
    case 'provider':
      return [...PROVIDER_KEYS, ...RESERVED_KEYS]
    case 'consumer': {
      const profile = profileOf(config)
      return profile ? [...CONSUMER_KEYS, ...PROFILE_KEYS[profile]] : CONSUMER_KEYS
    }
    default:
      return []
  }
}

const ALL_KEYS = [...new Set([...PROVIDER_KEYS, ...CONSUMER_KEYS, ...Object.values(PROFILE_KEYS).flat(), ...RESERVED_KEYS])]

/** What the parser ignores for a role: a pv provider has no energy coming back, and only a battery has a charge. */
function roleIgnoredKeys(value, config) {
  if (kindOf(value) !== 'provider') return []
  switch (roleOf(config)) {
    case 'pv':
      return ['returnMeter', 'soc']
    case 'grid':
      return ['soc']
    default:
      return []
  }
}

/**
 * Returns the keys of a configuration that the energy metadata knows, but that no longer apply once the kind, the role
 * or the profile changed: the parser would only report them as unused. A key the definitions have never heard of is not
 * listed (see `unknownKeys`): it may come from a newer core or from the person, and is not ours to delete.
 */
export function staleKeys(value, config) {
  if (!kindOf(value)) return []
  const known = knownKeys(value, config)
  const ignored = roleIgnoredKeys(value, config)
  return Object.keys(config ?? {}).filter((key) => ALL_KEYS.includes(key) && (!known.includes(key) || ignored.includes(key)))
}

/** Returns the keys of a configuration that the definitions of the energy metadata do not know at all. */
export function unknownKeys(value, config) {
  if (!kindOf(value)) return []
  return Object.keys(config ?? {}).filter((key) => !ALL_KEYS.includes(key))
}

const p = (name, type, label, description, extra) => ({ name, type, label, description, ...extra })

const text = (name, label, description, extra) => p(name, 'TEXT', label, description, extra)
const item = (name, label, description, extra) => p(name, 'TEXT', label, description, { context: 'item', ...extra })
const choice = (name, label, description, options, extra) =>
  p(name, 'TEXT', label, description, { options, limitToOptions: true, ...extra })

const METER_HINT = 'More accurate history: a kWh counter.'

/** The labels of the cumulative energy meters (`meter`, `returnMeter`) of a provider role or of a consumer. */
export function meterLabels(kind, role) {
  if (kind === 'consumer') return { meter: 'Consumption Meter', returnMeter: null }
  switch (role) {
    case 'grid':
      return { meter: 'Imported Energy Meter', returnMeter: 'Exported Energy Meter' }
    case 'pv':
      return { meter: 'Production Meter', returnMeter: null }
    case 'battery':
      return { meter: 'Charged Energy Meter', returnMeter: 'Discharged Energy Meter' }
    default:
      return { meter: 'Energy Meter', returnMeter: 'Returned Energy Meter' }
  }
}

const meterItem = (name, label, description) =>
  item(name, label, `${description} ${METER_HINT}`, { groupName: 'items', filterCriteria: [{ name: 'type', value: 'Number' }] })

const POWER_OR_CURRENT = 'A bare number is watts; or give a unit, e.g. "2400", "2.4 kW" or "16 A".'
const POWER = 'A bare number is watts; or give a unit, e.g. "800" or "0.8 kW".'
const DURATION = 'e.g. "45 s", "10 m", "1h 30m" or "PT45M".'

const priority = p(
  'priority',
  'INTEGER',
  'Order number (priority)',
  `Lower numbers get spare power first when there is not enough for everyone, and win when two decisions conflict. Default ${DEFAULT_PRIORITY}. The energy settings page changes it with the up and down arrows.`,
  { default: String(DEFAULT_PRIORITY), groupName: 'advanced', advanced: true }
)

const advanced = (name, label, description, extra) => text(name, label, description, { advanced: true, groupName: 'advanced', ...extra })

const advancedParameters = [
  advanced(
    'id',
    'Device ID',
    'Stable identifier of this participant, used in logs, the REST API and the list of devices kept in shadow mode. Defaults to the name of this Item.'
  ),
  advanced(
    'sink',
    'Command Target',
    'The sink this participant is commanded through, e.g. item. Leave empty for the site-wide one. A sink that is not installed is not replaced: the energy manager only logs.'
  ),
  advanced(
    'ackWindow',
    'Confirmation Wait Time',
    `How long a command may go unacknowledged before it lapses and the engine takes control again; ${DURATION} Leave empty for the engine default.`
  ),
  advanced(
    'ackTolerance',
    'Confirmation Tolerance',
    `How far the reported value may differ from the commanded one and still count as acknowledged. Not negative. ${POWER_OR_CURRENT} Leave empty to require an exact match.`
  ),
  advanced(
    'maxAge',
    'Maximum Reading Age',
    `How old a reading may be before it counts as stale; ${DURATION} UNDEF and NULL always count as stale.`
  )
]

const providerParameters = (config) => {
  const role = roleOf(config)
  const controlled = !!String(config.control ?? '').trim()
  const parameters = [
    choice(
      'role',
      'What it is',
      'Required. What this energy source is. Readings of this Item are signed: grid positive = export (negative = import), PV positive = producing, battery positive = charging (negative = discharging).',
      ROLES,
      { groupName: 'role' }
    ),
    item(
      'control',
      'Control Item',
      'The Item that takes a setpoint, in the same sign as the reading. Leave empty if the engine may only read this provider.',
      {
        groupName: 'items'
      }
    )
  ]
  if (controlled || config.min != null || config.max != null) {
    parameters.push(
      text(
        'min',
        'Minimum Setpoint',
        `Required with a control Item, and not above the maximum. ${POWER_OR_CURRENT} Powers and currents cannot be mixed. Negative for a battery that may discharge.`,
        { groupName: 'items' }
      ),
      text('max', 'Maximum Setpoint', `Required with a control Item. ${POWER_OR_CURRENT} Positive for a battery that may charge.`, {
        groupName: 'items'
      })
    )
  }
  const labels = meterLabels('provider', role)
  parameters.push(
    meterItem(
      'meter',
      labels.meter,
      role === 'grid'
        ? 'A cumulative counter (kWh) of the energy taken from the grid.'
        : role === 'pv'
          ? 'A cumulative counter (kWh) of the energy produced.'
          : role === 'battery'
            ? 'A cumulative counter (kWh) of the energy charged into the battery.'
            : 'A cumulative energy counter (kWh) that only goes up.'
    )
  )
  // a pv provider has no energy coming back, so the parser ignores the key there
  if (role !== 'pv' || config.returnMeter != null) {
    parameters.push(
      meterItem(
        'returnMeter',
        labels.returnMeter,
        role === 'grid'
          ? 'A cumulative counter (kWh) of the energy fed into the grid.'
          : role === 'battery'
            ? 'A cumulative counter (kWh) of the energy drawn from the battery.'
            : 'A cumulative counter (kWh) of the energy that went the other way.'
      )
    )
  }
  if (role === 'battery' || config.soc != null) {
    parameters.push(item('soc', 'State of Charge Item', 'The Item holding the battery state of charge.', { groupName: 'items' }))
  }
  parameters.push(
    item('phase1', 'Phase 1 Reading Item', 'Per-phase power reading, if the provider reports one. Same sign as the total.', {
      groupName: 'items',
      advanced: true
    }),
    item('phase2', 'Phase 2 Reading Item', 'Per-phase power reading, if the provider reports one.', { groupName: 'items', advanced: true }),
    item('phase3', 'Phase 3 Reading Item', 'Per-phase power reading, if the provider reports one.', { groupName: 'items', advanced: true }),
    priority,
    p(
      'invert',
      'BOOLEAN',
      'Device Counts the Other Way Round',
      'Turn on if the device reports and accepts the opposite sign, so its readings and setpoints are flipped to the site convention.',
      { groupName: 'behaviour', advanced: true }
    ),
    ...advancedParameters
  )
  return parameters
}

const simpleParameters = [
  choice(
    'level',
    'Run only when',
    'The lowest site energy level at which the energy manager may run this device; when the level drops below it, a running device is switched off. Default: always.',
    LEVELS,
    { groupName: 'profile' }
  ),
  text('ratedPower', 'Rated Power', `The power the device is counted at while it is on. ${POWER} The switch-on surplus when empty.`, {
    groupName: 'profile'
  }),
  text(
    'onThreshold',
    'Switch on from spare power of',
    `The solar surplus from which the energy manager may switch this device on. Without it the surplus never switches it on. ${POWER}`,
    { groupName: 'profile' }
  ),
  text('minOn', 'Stays on at least', `Once on, stay on at least this long; ${DURATION}`, { groupName: 'profile', advanced: true }),
  text('maxOn', 'Stays on at most', `Once on, switch off after this long; ${DURATION} Not below the minimum.`, {
    groupName: 'profile',
    advanced: true
  }),
  text('minOff', 'Stays off at least', `Once off, stay off at least this long; ${DURATION}`, { groupName: 'profile', advanced: true }),
  text('maxOff', 'Stays off at most', `Once off, switch on after this long, whatever the surplus; ${DURATION} Not below the minimum.`, {
    groupName: 'profile',
    advanced: true
  })
]

const controllableParameters = [
  text(
    'min',
    'Minimum',
    `Required. The lowest setpoint the energy manager sends; the device follows the solar surplus between the minimum and the maximum. Not above the maximum. ${POWER_OR_CURRENT} Powers and currents cannot be mixed.`,
    {
      groupName: 'profile'
    }
  ),
  text('max', 'Maximum', `Required. The highest setpoint the energy manager sends. ${POWER_OR_CURRENT}`, { groupName: 'profile' }),
  choice(
    'belowMinimum',
    'When There Is Not Enough Surplus',
    'Solar only (default): the device is stopped (set to 0) once the surplus stays below the minimum for a while, and started again when it returns. Minimum + solar: the minimum is a floor that is never stopped, so the grid may supply what the surplus lacks.',
    BELOW_MINIMUM,
    { groupName: 'profile' }
  )
]

const batchParameters = [
  text('ratedPower', 'Rated Power', `Required, above zero. The power the program draws at full load. ${POWER}`, { groupName: 'profile' }),
  p(
    'runtimeHours',
    'DECIMAL',
    'Runtime (hours)',
    'Required, above zero. How long the program runs, in hours, e.g. 1.5. A program that has started is never interrupted.',
    {
      groupName: 'profile',
      min: 0
    }
  ),
  text(
    'shape',
    'Load Curve',
    'Optional comma-separated draw over the runtime, as fractions of rated power, evenly spaced, e.g. "1, 0.4, 0.4, 0.8". Not negative, not all zero.',
    { groupName: 'profile', advanced: true }
  )
]

const modeParameters = [
  text(
    'modes',
    'Modes',
    'Required. At least two distinct modes as a comma-separated list, most restricted first, e.g. "blocked, normal, encouraged, forced". The energy manager picks the mode that goes with the energy level.',
    { groupName: 'profile' }
  ),
  text(
    'modeDraws',
    'Draw per Mode',
    'Optional power each mode draws, as mode=power pairs, e.g. "normal=800, forced=2400 W". A bare number is watts. Not negative.',
    { groupName: 'profile', advanced: true }
  )
]

const consumerParameters = (config) => {
  const profile = profileOf(config)
  return [
    choice('profile', 'How it is controlled', 'Required. What the energy manager may do with this device.', PROFILES, {
      groupName: 'profile'
    }),
    ...(profile === 'simple' ? simpleParameters : []),
    ...(profile === 'controllable' ? controllableParameters : []),
    ...(profile === 'batch' ? batchParameters : []),
    ...(profile === 'batch' && config.ratedW != null
      ? [
          text('ratedW', 'Rated Power (legacy key)', 'Older name of the rated power; used when no rated power is given.', {
            groupName: 'profile'
          })
        ]
      : []),
    ...(profile === 'mode' ? modeParameters : []),
    item('measure', 'Power meter Item', 'The Item reporting how much power this device uses right now (positive = using power).', {
      groupName: 'items'
    }),
    meterItem('meter', meterLabels('consumer').meter, 'A cumulative counter (kWh) of the energy this consumer used.'),
    item(
      'ready',
      'Readiness Item',
      'The device is only started while this Item is ON, e.g. a car being plugged in. An Item that cannot be read counts as not ready.',
      {
        groupName: 'items'
      }
    ),
    priority,
    p(
      'handsOff',
      'BOOLEAN',
      'Only watch, never switch',
      'The energy manager reads this device and counts what it uses, but never switches or adjusts it.',
      { groupName: 'behaviour' }
    ),
    text(
      'phases',
      'Phases',
      'The phases the consumer draws on, as numbers from 1 to 3, e.g. "1,2,3". Empty exempts it from per-phase limits.',
      {
        groupName: 'behaviour'
      }
    ),
    p(
      'demandKwh',
      'DECIMAL',
      'Energy Needed (kWh)',
      'Energy the consumer needs by the deadline, in kWh. Set together with the deadline hour.',
      {
        groupName: 'demand',
        min: 0
      }
    ),
    p(
      'deadlineHour',
      'INTEGER',
      'Deadline Hour',
      'The hour of the day (0 to 23) by which the energy is needed, every day. A program is started in the best time window before it.',
      {
        groupName: 'demand',
        min: 0,
        max: 23
      }
    ),
    p('consecutive', 'BOOLEAN', 'Run Consecutively', 'The energy has to be delivered in one run, not spread over several.', {
      groupName: 'demand'
    }),
    ...advancedParameters
  ]
}

/** Returns the parameter groups of the energy namespace, which the config sheet only shows when they hold a parameter. */
export const parameterGroups = [
  { name: 'role', label: 'Energy source' },
  { name: 'profile', label: 'How it is controlled' },
  { name: 'items', label: 'Items' },
  { name: 'behaviour', label: 'Behaviour' },
  { name: 'demand', label: 'Energy Demand', description: 'Optional. Both the energy and the deadline hour are needed.' },
  { name: 'advanced', label: 'Advanced', advanced: true }
]

/**
 * Returns the parameter definitions that apply to a declaration. Fields appear only when they can matter for the
 * chosen provider role or consumer profile, but a key already present in the configuration is never hidden.
 */
export function energyParameters(value, config) {
  const configuration = config ?? {}
  switch (kindOf(value)) {
    case 'provider':
      return providerParameters(configuration)
    case 'consumer':
      return consumerParameters(configuration)
    default:
      return []
  }
}
