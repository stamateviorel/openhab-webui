import { DEFAULT_PRIORITY } from '@/assets/definitions/metadata/energy.js'

/** Gap between two neighbours, so a device can be slipped in by hand later without renumbering the rest. */
export const PRIORITY_STEP = 10

/** Priorities for a list in served-first order: the first gets 10, the next 20 and so on. Lower is served first. */
export function prioritiesForOrder(names: string[]): Record<string, number> {
  const result: Record<string, number> = {}
  names.forEach((name, index) => {
    result[name] = (index + 1) * PRIORITY_STEP
  })
  return result
}

/** The names ordered by priority, served first; equal or missing priorities keep their given order. */
export function orderByPriority<T extends { name: string; priority?: number | string | null }>(entries: T[]): T[] {
  const rank = (entry: T): number => {
    const n = Number(entry.priority)
    return entry.priority == null || entry.priority === '' || !Number.isFinite(n) ? DEFAULT_PRIORITY : n
  }
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => rank(a.entry) - rank(b.entry) || a.index - b.index)
    .map(({ entry }) => entry)
}

/** Returns a copy of the list with the element at `from` moved to `to`. */
export function moveElement<T>(list: T[], from: number, to: number): T[] {
  const copy = [...list]
  if (from < 0 || from >= copy.length || to < 0 || to >= copy.length) return copy
  copy.splice(to, 0, copy.splice(from, 1)[0])
  return copy
}
