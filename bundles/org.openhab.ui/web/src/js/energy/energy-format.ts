/** Power below this magnitude is shown as idle, so a meter's noise does not animate a flow line. */
export const IDLE_WATTS = 10

export function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

/** Formats watts as `W` below 1 kW and as `kW` above, with the precision a person reads at that magnitude. */
export function formatPower(watts: number | null | undefined, locale?: string): string {
  if (!isNumber(watts)) return '–'
  const abs = Math.abs(watts)
  if (abs < 1000) return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Math.round(watts))} W`
  const digits = abs < 10000 ? 2 : 1
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(watts / 1000)} kW`
}

/** Parses a state string such as `1250`, `1.2 kW` or `-3 MW` into watts, or null if it is not a power. */
export function parsePower(state: string | number | null | undefined): number | null {
  if (typeof state === 'number') return Number.isFinite(state) ? state : null
  if (typeof state !== 'string') return null
  const match = /^\s*([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s*(W|kW|MW|GW)?\s*$/.exec(state)
  if (!match) return null
  const value = Number(match[1])
  const factor = { W: 1, kW: 1000, MW: 1e6, GW: 1e9 }[match[2] ?? 'W'] ?? 1
  const watts = value * factor
  return Number.isFinite(watts) ? watts : null
}

export type GridDirection = 'import' | 'export' | 'idle'
export type BatteryDirection = 'charging' | 'discharging' | 'idle'

/** Grid on the energy sign convention: positive is export, negative is import. */
export function gridDirection(watts: number | null | undefined): GridDirection {
  if (!isNumber(watts) || Math.abs(watts) < IDLE_WATTS) return 'idle'
  return watts > 0 ? 'export' : 'import'
}

/** Battery on the energy sign convention: positive is charging, negative is discharging. */
export function batteryDirection(watts: number | null | undefined): BatteryDirection {
  if (!isNumber(watts) || Math.abs(watts) < IDLE_WATTS) return 'idle'
  return watts > 0 ? 'charging' : 'discharging'
}

export const LEVELS = ['BLOCKED', 'NORMAL', 'ENCOURAGED', 'OVERCAPACITY'] as const

/** Position of an energy level in its ladder, or -1 for an unknown level. */
export function levelIndex(level: string | null | undefined): number {
  return LEVELS.indexOf(String(level ?? '').toUpperCase() as (typeof LEVELS)[number])
}

/** Turns an engine identifier such as `SHADOWED` or `peak_shaving` into a readable label. */
export function humanize(value: string | null | undefined): string {
  const text = String(value ?? '')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase()
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : ''
}

const STATUS_COLORS: Record<string, string> = {
  APPLIED: 'green',
  SHADOWED: 'blue',
  SUPERSEDED: 'gray',
  DEFERRED: 'gray',
  SUPPRESSED: 'orange',
  WITHHELD: 'orange',
  STOPPED: 'red',
  REJECTED: 'red'
}

/** The f7 color name of a decision status. */
export function statusColor(status: string | null | undefined): string {
  return STATUS_COLORS[String(status ?? '').toUpperCase()] ?? 'gray'
}

export type Translate = (key: string) => string

/** The translated label of an engine identifier under `prefix` (`energy.status.applied`), or the humanized identifier when there is none. */
export function labelFor(t: Translate, prefix: string, id: string | null | undefined): string {
  const key = `${prefix}.${String(id ?? '').toLowerCase()}`
  const text = t(key)
  return text === key ? humanize(id) : text
}

export const statusLabel = (t: Translate, status: string | null | undefined): string => labelFor(t, 'energy.status', status)
export const levelLabel = (t: Translate, level: string | null | undefined): string => labelFor(t, 'energy.level', level)
/** The badge text of where a participant declaration comes from, by the core's `DeclarationOrigin`. */
export const originLabel = (t: Translate, origin: string | null | undefined): string => labelFor(t, 'energy.origin', origin)

/** The f7 color name of a declaration origin. */
export function originColor(origin: string | null | undefined): string {
  return { EXPLICIT: 'blue', CONTRIBUTED: 'purple', DISCOVERED: 'teal' }[String(origin ?? '').toUpperCase()] ?? 'gray'
}

const ISO_DURATION = /\bP(?=\d|T\d)(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?/g

function durationText(days: number, hours: number, minutes: number, seconds: number): string {
  const parts: string[] = []
  if (days) parts.push(`${days} d`)
  if (hours) parts.push(`${hours} h`)
  if (minutes) parts.push(`${minutes} min`)
  // seconds only matter while the whole duration is short
  if (seconds && !days && !hours) parts.push(`${seconds} s`)
  return parts.length ? parts.join(' ') : '0 s'
}

/** Renders an ISO-8601 duration such as `PT53.76S` or `PT1H30M` as `54 s` or `1 h 30 min`. Returns the input if it is none. */
export function humanDuration(iso: string): string {
  const match = new RegExp(ISO_DURATION.source).exec(iso)
  if (!match || match[0] !== iso) return iso
  let total = Math.round(Number(match[4] ?? 0)) + Number(match[3] ?? 0) * 60
  const days = Number(match[1] ?? 0)
  const hours = Number(match[2] ?? 0) + Math.floor(total / 3600)
  total %= 3600
  return durationText(days, hours, Math.floor(total / 60), total % 60)
}

/** Replaces every ISO-8601 duration inside a sentence with its readable form. */
export function humanizeDurations(text: string | null | undefined): string {
  return String(text ?? '').replace(ISO_DURATION, (found) => humanDuration(found))
}

export type ActionVerbId = 'on' | 'off' | 'current' | 'power' | 'mode' | 'hold' | 'stop' | 'other'

/** Splits the engine's action rendering (`ON`, `current=10 A`, `mode=boost`, `hold`, `stop`) into a verb id and its value. */
export function actionVerb(action: string | null | undefined): { id: ActionVerbId; value: string } {
  const text = String(action ?? '').trim()
  const lower = text.toLowerCase()
  if (lower === 'on') return { id: 'on', value: '' }
  if (lower === 'off') return { id: 'off', value: '' }
  if (lower === 'hold') return { id: 'hold', value: '' }
  if (lower === 'stop') return { id: 'stop', value: '' }
  const match = /^(current|power|mode)\s*=\s*(.+)$/i.exec(text)
  if (match) return { id: match[1].toLowerCase() as ActionVerbId, value: match[2].trim() }
  return { id: 'other', value: text }
}

/** A short relative time such as `2 min ago`, from an ISO timestamp. Empty when the timestamp is unusable. */
export function relativeTime(iso: string | null | undefined, now: number = Date.now(), locale?: string): string {
  const time = iso ? Date.parse(iso) : NaN
  if (!Number.isFinite(time)) return ''
  const seconds = Math.round((time - now) / 1000)
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' })
  const abs = Math.abs(seconds)
  if (abs < 45) return format.format(0, 'second')
  if (abs < 3600) return format.format(Math.round(seconds / 60), 'minute')
  if (abs < 86400) return format.format(Math.round(seconds / 3600), 'hour')
  return format.format(Math.round(seconds / 86400), 'day')
}

/** Share of the home load not taken from the grid, 0 to 100, or null when it cannot be told. Grid negative = import. */
export function selfSufficiency(house: number | null | undefined, grid: number | null | undefined): number | null {
  if (!isNumber(house) || house < IDLE_WATTS) return null
  const imported = isNumber(grid) && grid < 0 ? -grid : 0
  return Math.round(Math.max(0, Math.min(100, (1 - imported / house) * 100)))
}

/** Splits a parser message into its short first clause and the rest. */
export function splitReason(text: string | null | undefined): { message: string; detail: string } {
  const full = String(text ?? '').trim()
  const cut = full.search(/:\s|;\s|\s-\s/)
  if (cut <= 0) return { message: full.replace(/\.$/, ''), detail: '' }
  return { message: full.slice(0, cut).trim(), detail: full.slice(cut + 1).trim() }
}

/** The message key and value for a stop in the unit of the Item it is sent to: a current is paused at 0 A, a power stopped at 0 W. */
export function stopVerb(unit: string | null | undefined): { key: 'stop' | 'pause' | 'stopValue'; value: string } {
  const symbol = String(unit ?? '').trim()
  if (!symbol) return { key: 'stop', value: '' }
  return { key: symbol === 'A' ? 'pause' : 'stopValue', value: `0 ${symbol}` }
}

/** The Framework7 icon of a participant: by role for a source, by profile for a device. */
export function roleIcon(p: { type: string; role?: string; profileType?: string }): string {
  if (p.type === 'provider')
    return { grid: 'bolt_horizontal_fill', pv: 'sun_max_fill', battery: 'battery_100' }[String(p.role).toLowerCase()] || 'bolt_fill'
  return { simple: 'power', controllable: 'slider_horizontal_3', batch: 'timer', mode: 'gearshape_fill' }[String(p.profileType)] || 'power'
}

/** The page of the `energy` metadata of an Item. */
export function metadataLink(itemName: string): string {
  return '/settings/items/' + encodeURIComponent(itemName) + '/metadata/energy'
}
