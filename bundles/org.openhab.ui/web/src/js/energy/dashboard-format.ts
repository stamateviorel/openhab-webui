import { formatPower, humanDuration, levelLabel } from './energy-format'
import type { PlanFormat } from './energy-plan'
import type { ReasonFormat } from './energy-reasons'
import { formatKwh, formatMoney } from './history-transform'

type Translate = (key: string, params?: Record<string, string>) => string

function localDay(ms: number): number {
  const day = new Date(ms)
  day.setHours(0, 0, 0, 0)
  return day.getTime()
}

const clock = (ms: number, locale?: string): string => new Date(ms).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })

/** A time of day as the page writes it: "03:30" today, "tomorrow 03:30", "Sat 03:30" later. */
export function dayTime(ms: number, now: number, locale: string | undefined, t: Translate): string {
  const days = Math.round((localDay(ms) - localDay(now)) / 86400000)
  if (days === 0) return clock(ms, locale)
  if (days === 1) return t('energy.plan.tomorrow', { time: clock(ms, locale) })
  return new Date(ms).toLocaleString(locale, { weekday: 'short', hour: '2-digit', minute: '2-digit' })
}

/** A moment with its preposition: "at 03:30", "tomorrow at 03:30", "Sat at 03:30". */
export function dayWhen(ms: number, now: number, locale: string | undefined, t: Translate): string {
  const days = Math.round((localDay(ms) - localDay(now)) / 86400000)
  const time = clock(ms, locale)
  if (days === 0) return t('energy.plan.at', { time })
  if (days === 1) return t('energy.plan.tomorrowAt', { time })
  return t('energy.plan.dayAt', { day: new Date(ms).toLocaleDateString(locale, { weekday: 'short' }), time })
}

/** A price per kWh in the currency of the prices. */
export function pricePerKwh(value: number, currency: string | null | undefined, locale?: string): string {
  return `${formatMoney(value, currency, locale)}/kWh`
}

export function reasonFormat(locale: string | undefined, currency: string | null | undefined, t: Translate, now: number): ReasonFormat {
  const number = (value: number, digits: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value)
  return {
    power: (watts) => formatPower(watts, locale),
    amps: (amps) => `${number(amps, 1)} A`,
    kwh: (kWh) => formatKwh(kWh, locale),
    duration: (seconds) => humanDuration(`PT${Math.round(seconds)}S`),
    time: (ms) => dayTime(ms, now, locale, t),
    price: (value) => pricePerKwh(value, currency, locale),
    percent: (value) => `${number(value, 0)} %`,
    level: (level) => levelLabel((key) => t(key), level)
  }
}

export function planFormat(locale: string | undefined, currency: string | null | undefined, t: Translate, now: number): PlanFormat {
  const time = (ms: number) => dayTime(ms, now, locale, t)
  return {
    time,
    when: (ms) => dayWhen(ms, now, locale, t),
    clock: (ms) => clock(ms, locale),
    period: (from, to, at) =>
      from <= at
        ? t('energy.plan.until', { time: time(to) })
        : `${time(from)}–${localDay(from) === localDay(to) ? clock(to, locale) : time(to)}`,
    price: (value) => pricePerKwh(value, currency, locale),
    kwh: (kWh) => formatKwh(kWh, locale),
    percent: (value) => `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value)} %`
  }
}
