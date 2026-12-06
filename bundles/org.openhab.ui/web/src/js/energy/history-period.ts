import type { HistoryInterval, PeriodKind, PeriodRange } from './history-types'

export const PERIOD_KINDS: PeriodKind[] = ['day', 'week', 'month', 'year']

const INTERVALS: Record<PeriodKind, HistoryInterval> = { day: 'hour', week: 'day', month: 'day', year: 'month' }

export function isPeriodKind(value: unknown): value is PeriodKind {
  return typeof value === 'string' && (PERIOD_KINDS as string[]).includes(value)
}

/**
 * First day of the week as a JS weekday (0 = Sunday ... 6 = Saturday). Monday unless the locale says otherwise.
 */
export function firstDayOfWeek(locale?: string): number {
  try {
    const l = new Intl.Locale(locale || 'en') as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } }
    const info = l.getWeekInfo ? l.getWeekInfo() : l.weekInfo
    if (info && typeof info.firstDay === 'number') return info.firstDay % 7
  } catch {
    // an unknown locale falls through to ISO
  }
  return 1
}

/** Local midnight of the day `date` falls in. Built from the calendar fields, so a DST change cannot shift it. */
export function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

export function startOfWeek(date: Date, weekStart: number = 1): Date {
  const day = startOfLocalDay(date)
  const back = (day.getDay() - weekStart + 7) % 7
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() - back)
}

/** The range of the period of `kind` that contains `anchor`. `to` is exclusive. */
export function periodRange(kind: PeriodKind, anchor: Date, weekStart: number = 1): PeriodRange {
  let from: Date
  let to: Date
  const y = anchor.getFullYear()
  const m = anchor.getMonth()
  const d = anchor.getDate()
  switch (kind) {
    case 'day':
      from = new Date(y, m, d)
      to = new Date(y, m, d + 1)
      break
    case 'week':
      from = startOfWeek(anchor, weekStart)
      to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 7)
      break
    case 'month':
      from = new Date(y, m, 1)
      to = new Date(y, m + 1, 1)
      break
    default:
      from = new Date(y, 0, 1)
      to = new Date(y + 1, 0, 1)
  }
  return { kind, from, to, interval: INTERVALS[kind] }
}

/** The anchor moved by `steps` periods; a month or year step lands on the 1st, so a 31st never overflows. */
export function shiftAnchor(kind: PeriodKind, anchor: Date, steps: number): Date {
  const y = anchor.getFullYear()
  const m = anchor.getMonth()
  const d = anchor.getDate()
  switch (kind) {
    case 'day':
      return new Date(y, m, d + steps)
    case 'week':
      return new Date(y, m, d + 7 * steps)
    case 'month':
      return new Date(y, m + steps, 1)
    default:
      return new Date(y + steps, 0, 1)
  }
}

/** Whether `now` lies in the period. */
export function containsNow(range: PeriodRange, now: Date = new Date()): boolean {
  return now.getTime() >= range.from.getTime() && now.getTime() < range.to.getTime()
}

/** Whether the period starts after `now`: nothing to show there. */
export function isFuture(range: PeriodRange, now: Date = new Date()): boolean {
  return range.from.getTime() > now.getTime()
}

function pad(n: number): string {
  return String(Math.trunc(Math.abs(n))).padStart(2, '0')
}

/** ISO-8601 local time with its UTC offset, such as `2026-12-04T00:00:00+01:00`. */
export function toIsoOffset(date: Date): string {
  const offset = -date.getTimezoneOffset()
  const sign = offset >= 0 ? '+' : '-'
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
    `${sign}${pad(offset / 60)}:${pad(offset % 60)}`
  )
}

/** The query of `GET /rest/energy/history`; the offsets are URL-encoded (a plain `+` would read as a space). */
export function historyQuery(range: PeriodRange, serviceId?: string): string {
  const parts = [
    `from=${encodeURIComponent(toIsoOffset(range.from))}`,
    `to=${encodeURIComponent(toIsoOffset(range.to))}`,
    `interval=${range.interval}`
  ]
  if (serviceId) parts.push(`serviceId=${encodeURIComponent(serviceId)}`)
  return parts.join('&')
}

/** ISO 8601 week number and the year it belongs to. */
export function isoWeek(date: Date): { year: number; week: number } {
  const day = startOfLocalDay(date)
  const thursday = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 3 - ((day.getDay() + 6) % 7))
  const jan4 = new Date(thursday.getFullYear(), 0, 4)
  const week = 1 + Math.round(((thursday.getTime() - jan4.getTime()) / 86400000 - 3 + ((jan4.getDay() + 6) % 7)) / 7)
  return { year: thursday.getFullYear(), week }
}

/** The heading of a period, such as `Friday, 4 December 2026` or `7 – 13 Dec 2026`. */
export function periodLabel(range: PeriodRange, locale?: string): string {
  const fmt = (options: Intl.DateTimeFormatOptions, date: Date) => new Intl.DateTimeFormat(locale, options).format(date)
  switch (range.kind) {
    case 'day':
      return fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }, range.from)
    case 'week': {
      const last = new Date(range.to.getFullYear(), range.to.getMonth(), range.to.getDate() - 1)
      const sameMonth = range.from.getMonth() === last.getMonth()
      const start = fmt(sameMonth ? { day: 'numeric' } : { day: 'numeric', month: 'short' }, range.from)
      return `${start} – ${fmt({ day: 'numeric', month: 'short', year: 'numeric' }, last)}`
    }
    case 'month':
      return fmt({ month: 'long', year: 'numeric' }, range.from)
    default:
      return fmt({ year: 'numeric' }, range.from)
  }
}

/** The axis label of a bucket that starts at `start`. */
export function bucketLabel(kind: PeriodKind, start: Date, locale?: string): string {
  const fmt = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, options).format(start)
  switch (kind) {
    case 'day':
      return fmt({ hour: 'numeric' })
    case 'week':
      return fmt({ weekday: 'short', day: 'numeric' })
    case 'month':
      return fmt({ day: 'numeric' })
    default:
      return fmt({ month: 'short' })
  }
}
