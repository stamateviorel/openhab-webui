import { computed, getCurrentInstance, onBeforeUnmount, onMounted, reactive, type ComputedRef } from 'vue'

import { containsNow, firstDayOfWeek, isFuture, isPeriodKind, periodRange, shiftAnchor } from './history-period'
import type { PeriodKind, PeriodRange } from './history-types'

/**
 * The period the cards of a page follow when they are not given one of their own. While `following` the period is the
 * current one and rolls over with the clock; navigating away from it keeps the chosen `anchor`.
 */
export const sharedPeriod = reactive<{ kind: PeriodKind; anchor: number; following: boolean }>({
  kind: 'day',
  anchor: Date.now(),
  following: true
})

const TICK_MS = 60000

function startOfDay(time: number): number {
  const d = new Date(time)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

/** The day of today, as the clock last saw it. It only changes at midnight, so cards reload once, not every tick. */
const clock = reactive({ day: startOfDay(Date.now()) })
let clockUsers = 0
let clockTimer: ReturnType<typeof setInterval> | null = null

/** Moves the clock to the current day. */
export function tickClock(now: number = Date.now()): void {
  const day = startOfDay(now)
  if (day !== clock.day) clock.day = day
}

function onVisible(): void {
  if (!document.hidden) tickClock()
}

/** Starts the one shared minute ticker for the first energy view that needs it. Pair with `releaseClock`. */
export function acquireClock(): void {
  clockUsers++
  if (clockUsers > 1) return
  tickClock()
  clockTimer = setInterval(() => tickClock(), TICK_MS)
  document.addEventListener('visibilitychange', onVisible)
}

export function releaseClock(): void {
  clockUsers = Math.max(0, clockUsers - 1)
  if (clockUsers > 0) return
  if (clockTimer) clearInterval(clockTimer)
  clockTimer = null
  document.removeEventListener('visibilitychange', onVisible)
}

export function setSharedKind(kind: PeriodKind): void {
  sharedPeriod.kind = kind
}

/** The moment the shared period is anchored at. */
export function sharedAnchor(): number {
  return sharedPeriod.following ? clock.day : sharedPeriod.anchor
}

export function shiftShared(steps: number, weekStart: number = 1): void {
  const anchor = shiftAnchor(sharedPeriod.kind, new Date(sharedAnchor()), steps).getTime()
  sharedPeriod.anchor = anchor
  // arriving back at the current period resumes following it
  sharedPeriod.following = containsNow(periodRange(sharedPeriod.kind, new Date(anchor), weekStart))
}

/** Shows the period of `kind` that contains `anchor`, such as the day of a bar that was tapped. */
export function setSharedPeriod(kind: PeriodKind, anchor: Date, weekStart: number = 1): void {
  sharedPeriod.kind = kind
  sharedPeriod.anchor = anchor.getTime()
  sharedPeriod.following = containsNow(periodRange(kind, anchor, weekStart))
}

export function resetShared(): void {
  tickClock()
  sharedPeriod.anchor = Date.now()
  sharedPeriod.following = true
}

export interface PeriodView {
  range: ComputedRef<PeriodRange>
  /** The period contains the current moment. */
  isCurrent: ComputedRef<boolean>
  /** The period has not started yet. */
  isFuture: ComputedRef<boolean>
  /** The period is the day of today. */
  isToday: ComputedRef<boolean>
}

/**
 * The period a card shows. A card with a fixed `period` setting shows the current period of that kind; otherwise it
 * follows the shared one that the period card changes.
 */
export function usePeriod(fixed: () => unknown, locale: () => string | undefined): PeriodView {
  if (getCurrentInstance()) {
    onMounted(acquireClock)
    onBeforeUnmount(releaseClock)
  }
  const range = computed(() => {
    const value = fixed()
    const weekStart = firstDayOfWeek(locale())
    if (isPeriodKind(value)) return periodRange(value, new Date(clock.day), weekStart)
    return periodRange(sharedPeriod.kind, new Date(sharedAnchor()), weekStart)
  })
  const isCurrent = computed(() => containsNow(range.value))
  return {
    range,
    isCurrent,
    isFuture: computed(() => isFuture(range.value)),
    isToday: computed(() => range.value.kind === 'day' && isCurrent.value)
  }
}
