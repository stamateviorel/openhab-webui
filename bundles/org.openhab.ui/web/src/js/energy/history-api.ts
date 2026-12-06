import api from '@/js/openhab/api'

import { historyQuery } from './history-period'
import type { EnergyHistory, HistoryResult, PeriodRange } from './history-types'

const CACHE_MS = 30000
/** A forced read still reuses an answer this young, so cards that refresh together do not each ask. */
const FRESH_MS = 5000
const REFRESH_MS = 60000
const MAX_ENTRIES = 24

interface CacheEntry {
  at: number
  promise: Promise<HistoryResult>
}

const cache = new Map<string, CacheEntry>()

/** The HTTP status of a failed request, or 0. */
function statusOf(error: unknown): number {
  return Number((error as { status?: number | string } | null)?.status) || 0
}

async function getJson<T>(url: string): Promise<T> {
  return (await api.getJson(url)) as T
}

function keyOf(range: PeriodRange, serviceId?: string): string {
  return [range.from.getTime(), range.to.getTime(), range.interval, serviceId ?? ''].join('|')
}

function prune(): void {
  const now = Date.now()
  for (const [key, entry] of cache) if (now - entry.at >= CACHE_MS) cache.delete(key)
  // oldest first: a map keeps the order of insertion
  for (const key of cache.keys()) {
    if (cache.size <= MAX_ENTRIES) break
    cache.delete(key)
  }
}

/** Fills in the fields a core may leave out, so a card never reads from `undefined`. */
export function normalizeHistory(data: Partial<EnergyHistory>): EnergyHistory {
  return {
    from: data.from ?? '',
    to: data.to ?? '',
    interval: data.interval ?? 'hour',
    serviceId: data.serviceId,
    unit: data.unit ?? 'kWh',
    buckets: Array.isArray(data.buckets) ? data.buckets : [],
    totals: data.totals ?? {},
    consumers: Array.isArray(data.consumers) ? data.consumers : [],
    solarForecast: Array.isArray(data.solarForecast) ? data.solarForecast : null,
    warnings: Array.isArray(data.warnings) ? data.warnings : []
  }
}

async function fetchHistory(range: PeriodRange, serviceId?: string): Promise<HistoryResult> {
  const read = async (id?: string) => normalizeHistory(await getJson<EnergyHistory>(`/rest/energy/history?${historyQuery(range, id)}`))
  try {
    return { data: await read(serviceId), error: null }
  } catch (error) {
    const status = statusOf(error)
    if (status === 503 && !serviceId) {
      // no default persistence service: use the one the site has, when there is exactly one
      try {
        const services = (await getJson<{ id: string }[]>('/rest/persistence')) ?? []
        if (services.length === 1) return { data: await read(services[0].id), error: null }
      } catch {
        // fall through to the answer below
      }
    }
    if (status === 503) return { data: null, error: 'no-persistence' }
    if (status === 400) return { data: null, error: 'bad-range' }
    if (status === 404) return { data: null, error: 'unavailable' }
    return { data: null, error: 'failed' }
  }
}

/**
 * Reads the history of a period. Cards of one page that ask for the same period share one request, and the answer is
 * reused for a short while; `fresh` only skips an answer older than a few seconds.
 */
export async function getEnergyHistory(range: PeriodRange, serviceId?: string, fresh: boolean = false): Promise<HistoryResult> {
  const key = keyOf(range, serviceId)
  const hit = cache.get(key)
  const age = hit ? Date.now() - hit.at : Infinity
  if (hit && age < (fresh ? FRESH_MS : CACHE_MS)) return hit.promise
  const promise = fetchHistory(range, serviceId)
  cache.delete(key)
  cache.set(key, { at: Date.now(), promise })
  prune()
  const result = await promise
  // a failure is not worth keeping
  if (result.error && cache.get(key)?.promise === promise) cache.delete(key)
  return result
}

export function clearHistoryCache(): void {
  cache.clear()
}

interface Subscription {
  listeners: Set<(result: HistoryResult) => void>
  timer: ReturnType<typeof setInterval>
}

const subscriptions = new Map<string, Subscription>()

/**
 * Keeps a period up to date: every minute the history is read again, once per period however many cards watch it, and
 * each listener gets the answer. Returns the function that stops watching.
 */
export function watchEnergyHistory(
  range: PeriodRange,
  serviceId: string | undefined,
  listener: (result: HistoryResult) => void
): () => void {
  const key = keyOf(range, serviceId)
  let subscription = subscriptions.get(key)
  if (!subscription) {
    const created: Subscription = {
      listeners: new Set(),
      timer: setInterval(() => {
        if (document.hidden) return
        void getEnergyHistory(range, serviceId, true).then((result) => created.listeners.forEach((l) => l(result)))
      }, REFRESH_MS)
    }
    subscriptions.set(key, created)
    subscription = created
  }
  const mine = subscription
  mine.listeners.add(listener)
  return () => {
    mine.listeners.delete(listener)
    if (mine.listeners.size === 0) {
      clearInterval(mine.timer)
      if (subscriptions.get(key) === mine) subscriptions.delete(key)
    }
  }
}
