import { isNumber } from './energy-format'
import type { Sentence } from './energy-reasons'
import type { EnergyPlan, PlanBattery, PlanStart } from './energy-types'

/** How far ahead the card looks. */
export const PLAN_HORIZON_MS = 24 * 3600 * 1000
/** The length of the cheapest and the dearest stretch it names. */
export const PRICE_STRETCH_MS = 2 * 3600 * 1000
/** Below this spread between the cheapest and the dearest stretch, prices are too flat to be worth a line. */
const FLAT_SPREAD = 0.02
/** A corrected forecast within this share of the provider's is not worth explaining. */
const SAME_FORECAST = 0.05
const MIN_SOLAR_KWH = 0.1

/** How the figures of the plan are written; the page builds it from its locale, currency and messages. */
export interface PlanFormat {
  /** A time of day, with the day when it is not today. */
  time: (ms: number) => string
  /** A moment with its preposition and day: "at 03:30", "tomorrow at 03:30". */
  when: (ms: number) => string
  /** A time of day alone, for a line that already says the day. */
  clock: (ms: number) => string
  /** A stretch of time: "02:00–05:00", or "until 23:00" when it has begun. */
  period: (from: number, to: number, now: number) => string
  price: (value: number) => string
  kwh: (kWh: number) => string
  percent: (value: number) => string
}

export type PlanLineKind = 'start' | 'battery' | 'price' | 'solar'

/** One line of the "Coming up" card: a sentence under `energy.plan.`, and facts that say more. */
export interface PlanLine {
  id: string
  kind: PlanLineKind
  /** When it happens, in ms; lines are in this order. */
  at: number
  icon: string
  key: string
  params: Record<string, string>
  facts: Sentence[]
}

const parse = (iso: string | null | undefined): number => (iso ? Date.parse(iso) : NaN)

function startKey(start: PlanStart, at: number, now: number): string {
  const code = start.reasonCode ?? ''
  const deadline = !!start.deadline
  if (at <= now + 60000 || code === 'DEMAND_FINISH_SLOT') return 'start.now'
  if (code === 'PROGRAM_SURPLUS') return 'start.surplus'
  if (start.latest || code === 'DEMAND_LATEST_START' || code === 'PROGRAM_MAX_WAIT') return 'start.latest'
  if (code === 'PROGRAM_BEST_WINDOW' && start.reasonParams?.source === 'solar forecast') return 'start.sunniest'
  if (deadline && ['DEMAND_BEST_SLOTS', 'DEMAND_NEARLY_AS_GOOD', 'PROGRAM_BEST_WINDOW'].includes(code)) return 'start.cheapest'
  if (deadline && ['DEMAND_DEADLINE', 'PROGRAM_DEADLINE'].includes(code)) return 'start.deadline'
  return 'start.at'
}

/** The slots a start runs in, with touching slots joined: "03:30–04:00, 04:15–07:00". */
function slotText(start: PlanStart, now: number, fmt: PlanFormat, day: number): string {
  const slots = (start.slots ?? [])
    .map((s) => ({ from: parse(s.start), to: parse(s.end) }))
    .filter((s) => Number.isFinite(s.from) && Number.isFinite(s.to) && s.to > now)
    .sort((a, b) => a.from - b.from)
  const joined: { from: number; to: number }[] = []
  for (const slot of slots) {
    const last = joined[joined.length - 1]
    if (last && slot.from <= last.to) last.to = Math.max(last.to, slot.to)
    else joined.push({ ...slot })
  }
  // the line already says the day: slots within it need only their times
  const sameDay = joined.every((s) => s.from > now && localDay(s.from) === day && localDay(s.to - 1) === day)
  return joined.map((s) => (sameDay ? `${fmt.clock(s.from)}–${fmt.clock(s.to)}` : fmt.period(s.from, s.to, now))).join(', ')
}

function startLines(plan: EnergyPlan, now: number, fmt: PlanFormat): PlanLine[] {
  const lines: PlanLine[] = []
  for (const start of plan.starts) {
    const at = parse(start.start)
    if (!Number.isFinite(at) || at > now + PLAN_HORIZON_MS) continue
    const deadline = parse(start.deadline)
    const from = Math.max(at, now)
    const params: Record<string, string> = {
      name: start.participantLabel || start.participantId,
      when: fmt.when(from),
      deadline: Number.isFinite(deadline) ? (localDay(deadline) === localDay(from) ? fmt.clock(deadline) : fmt.time(deadline)) : ''
    }
    const facts: Sentence[] = []
    const slots = slotText(start, now, fmt, localDay(from))
    if (slots) facts.push({ key: 'fact.slots', params: { slots } })
    const missing = start.reasonParams?.missingKWh
    if (isNumber(missing) && missing > 0) facts.push({ key: 'fact.missing', params: { energy: fmt.kwh(missing) } })
    const key = startKey(start, at, now)
    if (key === 'start.at' && start.reason && !start.reasonCode) facts.push({ key: 'fact.reason', params: { reason: start.reason } })
    lines.push({ id: `start:${start.participantId}`, kind: 'start', at: Math.max(at, now), icon: 'timer', key, params, facts })
  }
  return lines
}

function batteryLines(battery: PlanBattery, single: boolean, now: number, fmt: PlanFormat): PlanLine[] {
  const name = single ? '' : battery.participantLabel || battery.participantId
  const prefix = single ? 'battery.' : 'battery.named.'
  const soc = isNumber(battery.soc) ? battery.soc : null
  const reserve = isNumber(battery.reserveSoc) ? battery.reserveSoc : null
  const base = { name }
  const stateFacts = (): Sentence[] => {
    const facts: Sentence[] = []
    if (soc !== null) facts.push({ key: 'fact.soc', params: { soc: fmt.percent(soc) } })
    if (reserve !== null && reserve > 0) facts.push({ key: 'fact.reserve', params: { reserve: fmt.percent(reserve) } })
    return facts
  }
  const windows = battery.windows
    .map((w) => ({ ...w, from: parse(w.start), to: parse(w.end) }))
    .filter((w) => Number.isFinite(w.from) && Number.isFinite(w.to) && w.to > now && w.from < now + PLAN_HORIZON_MS)
    .sort((a, b) => a.from - b.from)
  const id = `battery:${battery.participantId}`
  if (!windows.length) {
    // no plan to show: what the battery does anyway, and why there is no plan
    const facts = stateFacts()
    if (battery.note) facts.push({ key: 'fact.note', params: { note: battery.note } })
    return [{ id: `${id}:self`, kind: 'battery', at: now, icon: 'battery_100', key: prefix + 'noPlan', params: base, facts }]
  }
  return windows.map((w) => {
    const from = Math.max(w.from, now)
    const params = { ...base, period: fmt.period(from, w.to, now) }
    const facts: Sentence[] = []
    const current = w.from <= now
    const coveredFrom = w.coveredFrom ? parse(w.coveredFrom) : NaN
    const coveredUntil = w.coveredUntil ? parse(w.coveredUntil) : NaN
    const coveredFor = (): Sentence | null =>
      Number.isFinite(coveredFrom) && Number.isFinite(coveredUntil) && coveredUntil > coveredFrom
        ? { key: 'fact.coveredFor', params: { period: fmt.period(coveredFrom, coveredUntil, now) } }
        : null
    let key: string
    let icon = 'battery_100'
    if (w.mode === 'GRID_CHARGE') {
      key = 'charge'
      icon = 'bolt_fill'
      if (isNumber(w.pricePaid) && isNumber(w.priceCovered))
        facts.push({ key: 'fact.chargePrices', params: { paid: fmt.price(w.pricePaid), covered: fmt.price(w.priceCovered) } })
      const chargeFor = coveredFor()
      if (chargeFor) facts.push(chargeFor)
      if (isNumber(w.energyKWh)) facts.push({ key: 'fact.energy', params: { energy: fmt.kwh(w.energyKWh) } })
      if (isNumber(w.targetSoc)) facts.push({ key: 'fact.target', params: { soc: fmt.percent(w.targetSoc) } })
    } else if (w.mode === 'HOLD') {
      key = 'hold'
      icon = 'pause_circle'
      if (isNumber(w.pricePaid) && isNumber(w.priceCovered))
        facts.push({ key: 'fact.holdPrices', params: { paid: fmt.price(w.pricePaid), covered: fmt.price(w.priceCovered) } })
      const holdFor = coveredFor()
      if (holdFor) facts.push(holdFor)
      if (isNumber(w.energyKWh)) facts.push({ key: 'fact.held', params: { energy: fmt.kwh(w.energyKWh) } })
    } else {
      key = current && soc !== null && reserve !== null && soc <= reserve ? 'selfLow' : 'self'
      if (current) facts.push(...stateFacts())
      else if (isNumber(w.targetSoc)) facts.push({ key: 'fact.end', params: { soc: fmt.percent(w.targetSoc) } })
    }
    return { id: `${id}:${w.start}`, kind: 'battery' as const, at: from, icon, key: prefix + key, params, facts }
  })
}

/** The cheapest and the dearest stretch of `PRICE_STRETCH_MS` within the horizon, over slots that follow on one another. */
export function priceStretches(
  plan: EnergyPlan,
  now: number
): { cheapest: { from: number; to: number; price: number }; dearest: { from: number; to: number; price: number } } | null {
  const slots = plan.levels
    .map((l) => ({ from: parse(l.start), to: parse(l.end), price: l.price }))
    .filter((s): s is { from: number; to: number; price: number } => isNumber(s.price) && Number.isFinite(s.from) && s.to > s.from)
    .filter((s) => s.to > now && s.from < now + PLAN_HORIZON_MS)
    .sort((a, b) => a.from - b.from)
  let cheapest: { from: number; to: number; price: number } | null = null
  let dearest: { from: number; to: number; price: number } | null = null
  for (let i = 0; i < slots.length; i++) {
    let cost = 0
    let length = 0
    for (let j = i; j < slots.length && length < PRICE_STRETCH_MS; j++) {
      if (j > i && slots[j].from !== slots[j - 1].to) break
      const part = Math.min(slots[j].to - slots[j].from, PRICE_STRETCH_MS - length)
      cost += part * slots[j].price
      length += part
    }
    if (length < PRICE_STRETCH_MS) continue
    const stretch = { from: slots[i].from, to: slots[i].from + PRICE_STRETCH_MS, price: cost / length }
    if (!cheapest || stretch.price < cheapest.price) cheapest = stretch
    if (!dearest || stretch.price > dearest.price) dearest = stretch
  }
  return cheapest && dearest ? { cheapest, dearest } : null
}

function priceLines(plan: EnergyPlan, now: number, fmt: PlanFormat): PlanLine[] {
  const stretches = priceStretches(plan, now)
  if (!stretches || stretches.dearest.price - stretches.cheapest.price < FLAT_SPREAD) return []
  const nowSlot = plan.levels.find((l) => parse(l.start) <= now && parse(l.end) > now && isNumber(l.price))
  const facts: Sentence[] =
    nowSlot && isNumber(nowSlot.price) ? [{ key: 'fact.priceNow', params: { price: fmt.price(nowSlot.price) } }] : []
  return (['cheapest', 'dearest'] as const).map((which) => {
    const s = stretches[which]
    return {
      id: `price:${which}`,
      kind: 'price' as const,
      at: Math.max(s.from, now),
      icon: which === 'cheapest' ? 'arrow_down_circle' : 'arrow_up_circle',
      key: `price.${which}`,
      params: { period: fmt.period(s.from, s.to, now), price: fmt.price(s.price) },
      facts
    }
  })
}

function localDay(ms: number): number {
  const day = new Date(ms)
  day.setHours(0, 0, 0, 0)
  return day.getTime()
}

function solarLines(plan: EnergyPlan, now: number, fmt: PlanFormat, learnedDays: number | null): PlanLine[] {
  const days = new Map<number, { raw: number; corrected: number; first: number; peak: { at: number; kWh: number } | null }>()
  for (const slot of plan.solar) {
    const from = parse(slot.start)
    const to = parse(slot.end)
    if (!Number.isFinite(from) || !(to > now)) continue
    const raw = isNumber(slot.rawKWh) ? slot.rawKWh : 0
    const corrected = isNumber(slot.correctedKWh) ? slot.correctedKWh : raw
    const day = localDay(from)
    const entry = days.get(day) ?? { raw: 0, corrected: 0, first: Infinity, peak: null }
    entry.raw += raw
    entry.corrected += corrected
    if (corrected > 0 || raw > 0) entry.first = Math.min(entry.first, Math.max(from, now))
    if (corrected > 0 && (!entry.peak || corrected > entry.peak.kWh)) entry.peak = { at: from, kWh: corrected }
    days.set(day, entry)
  }
  const today = localDay(now)
  const lines: PlanLine[] = []
  for (const [day, entry] of days) {
    if (entry.first > now + PLAN_HORIZON_MS || Math.max(entry.raw, entry.corrected) < MIN_SOLAR_KWH) continue
    const which = day === today ? 'today' : 'tomorrow'
    const facts: Sentence[] = []
    if (entry.raw > 0 && Math.abs(entry.corrected - entry.raw) > entry.raw * SAME_FORECAST) {
      if (learnedDays && learnedDays > 0)
        facts.push({ key: 'fact.solarLearned', params: { raw: fmt.kwh(entry.raw), days: String(learnedDays) } })
      else facts.push({ key: 'fact.solarRaw', params: { raw: fmt.kwh(entry.raw) } })
    }
    if (entry.peak) facts.push({ key: 'fact.solarPeak', params: { time: fmt.clock(entry.peak.at) } })
    lines.push({
      id: `solar:${which}`,
      kind: 'solar',
      at: entry.first,
      icon: 'sun_max_fill',
      key: `solar.${which}`,
      params: { energy: fmt.kwh(entry.corrected) },
      facts
    })
  }
  return lines
}

/**
 * What the energy management plans for the next 24 hours, as lines in time order: the devices it will start, what the
 * battery will do, the cheapest and the dearest hours and the sun to expect. A section the plan has nothing in gives no
 * line. A battery without a price plan still says what it does, with the engine's note on why there is no plan.
 */
export function planLines(
  plan: EnergyPlan | null | undefined,
  now: number,
  fmt: PlanFormat,
  learnedDays: number | null = null
): PlanLine[] {
  if (!plan) return []
  const lines = [
    ...startLines(plan, now, fmt),
    ...plan.batteries.flatMap((b) => batteryLines(b, plan.batteries.length === 1, now, fmt)),
    ...priceLines(plan, now, fmt),
    ...solarLines(plan, now, fmt, learnedDays)
  ]
  // a stable sort: at the same moment a start comes before the battery, the battery before prices and the sun
  return lines.sort((a, b) => a.at - b.at)
}
