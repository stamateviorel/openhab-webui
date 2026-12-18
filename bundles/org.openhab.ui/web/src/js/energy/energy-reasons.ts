import { isNumber } from './energy-format'

/** How the figures of a reason are written; the page builds it from its locale, currency and messages. */
export interface ReasonFormat {
  power: (watts: number) => string
  amps: (amps: number) => string
  kwh: (kWh: number) => string
  /** A duration given in seconds. */
  duration: (seconds: number) => string
  /** An instant, as a time of day. */
  time: (ms: number) => string
  /** A price per kWh. */
  price: (value: number) => string
  /** A state of charge, 0 to 100. */
  percent: (value: number) => string
  /** An energy level such as `BLOCKED`. */
  level: (level: string) => string
}

/** A message key with its values, written out. */
export interface Sentence {
  key: string
  params: Record<string, string>
}

/** The reason codes the built-in algorithms give, each worded under `energy.why.`. */
export const REASON_CODES = [
  'SURPLUS_SETPOINT',
  'SURPLUS_BELOW_MINIMUM_STOP',
  'SURPLUS_SWITCH_ON',
  'SURPLUS_SWITCH_OFF',
  'MODE_OFF',
  'MODE_FAST',
  'MODE_MINSURPLUS',
  'LEVEL_GATE',
  'DEMAND_DEADLINE',
  'DEMAND_FINISH_SLOT',
  'DEMAND_BEST_SLOTS',
  'DEMAND_NEARLY_AS_GOOD',
  'DEMAND_LATEST_START',
  'DEMAND_MET',
  'PROGRAM_SURPLUS',
  'PROGRAM_MAX_WAIT',
  'PROGRAM_DEADLINE',
  'PROGRAM_BEST_WINDOW',
  'BATTERY_SELF_CONSUMPTION',
  'BATTERY_GRID_CHARGE',
  'BATTERY_HOLD',
  'BATTERY_PEAK_SHAVE',
  'BATTERY_NEUTRAL',
  'SAFE_STATE',
  'ELECTRICAL_LIMIT_FLOOR',
  'PHASE_OVERLOAD_REDUCE',
  'PHASE_OVERLOAD_SHED'
] as const

const INSTANTS = new Set(['deadline', 'slotEnd'])

function formatParam(name: string, value: unknown, fmt: ReasonFormat): string {
  if (Array.isArray(value)) return value.map(String).join(', ')
  if (typeof value === 'string') {
    if (INSTANTS.has(name)) {
      const at = Date.parse(value)
      return Number.isFinite(at) ? fmt.time(at) : value
    }
    return name === 'level' ? fmt.level(value) : value
  }
  if (typeof value === 'boolean') return String(value)
  if (!isNumber(value)) return value == null ? '' : JSON.stringify(value)
  if (name === 'soc') return fmt.percent(value)
  if (/^price|^ranking/.test(name)) return fmt.price(value)
  if (name.endsWith('KWh')) return fmt.kwh(value)
  if (name.endsWith('W')) return fmt.power(value)
  if (name.endsWith('A')) return fmt.amps(value)
  if (name.endsWith('S')) return fmt.duration(value)
  return String(value)
}

/** Which wording of a code fits the figures it came with: a figure that is only there sometimes has its own sentence. */
function variantOf(code: string, params: Record<string, unknown>): string {
  const has = (name: string) => params[name] !== undefined && params[name] !== null
  switch (code) {
    case 'SURPLUS_SETPOINT':
    case 'MODE_MINSURPLUS':
      return has('belowForS') ? '.held' : ''
    case 'SURPLUS_SWITCH_OFF':
      return has('shortForS') ? '.for' : ''
    case 'PROGRAM_BEST_WINDOW':
      return params.source === 'solar forecast' ? '.solar' : ''
    case 'BATTERY_SELF_CONSUMPTION':
      return params.limitedBySoc === true ? '.limited' : ''
    case 'ELECTRICAL_LIMIT_FLOOR':
      return has('limitW') ? '.site' : has('phaseBudgetW') ? '.phase' : ''
    case 'PROGRAM_MAX_WAIT':
      return has('maxWaitS') ? '' : '.plain'
    case 'PROGRAM_DEADLINE':
    case 'DEMAND_DEADLINE':
    case 'DEMAND_BEST_SLOTS':
    case 'DEMAND_NEARLY_AS_GOOD':
    case 'DEMAND_LATEST_START':
      return has('deadline') ? '' : '.plain'
    case 'DEMAND_MET':
      return has('surplusW') ? '.surplus' : ''
    case 'MODE_FAST':
      return has('targetA') || has('targetW') ? '.setpoint' : ''
    default:
      return ''
  }
}

/**
 * The reason of a decision or a planned start as a clause of the `energy.why.` messages, with its figures written out:
 * "5.0 kW spare solar". `null` without a code or for a code the page has no words for: the engine's own text is shown then.
 */
export function reasonSentence(
  code: string | null | undefined,
  params: Record<string, unknown> | null | undefined,
  fmt: ReasonFormat
): Sentence | null {
  if (!code || !(REASON_CODES as readonly string[]).includes(code)) return null
  const values = params ?? {}
  const written: Record<string, string> = {}
  for (const [name, value] of Object.entries(values)) written[name] = formatParam(name, value, fmt)
  if (!written.targetA && written.targetW) written.targetA = written.targetW
  return { key: `energy.why.${code}${variantOf(code, values)}`, params: written }
}

/** The sentence with its first letter capitalised, for a reason that stands on its own line. */
export function capitalized(text: string): string {
  return text ? text.charAt(0).toLocaleUpperCase() + text.slice(1) : text
}
