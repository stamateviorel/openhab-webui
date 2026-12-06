import type { EnergyDecision } from './energy-types'

/** How many devices the decisions card lists. */
export const MAX_DECISIONS = 20

/**
 * Folds decisions into the latest one of each device. The engine reports only the decisions of its latest cycle, which
 * are few on most cycles, so the card keeps what it has seen. A decision older than the one held for its device (an event
 * that arrives after the status that already carries a later cycle) is dropped.
 */
export function mergeLatestDecisions(held: Record<string, EnergyDecision>, incoming: EnergyDecision[]): Record<string, EnergyDecision> {
  const next = { ...held }
  for (const decision of incoming) {
    const current = next[decision.participantId]
    if (current && decision.cycle < current.cycle) continue
    next[decision.participantId] = decision
  }
  return next
}

/** The held decisions, newest first and in priority order within one cycle, at most `MAX_DECISIONS`. */
export function sortDecisions(held: Record<string, EnergyDecision>): EnergyDecision[] {
  return Object.values(held)
    .sort((a, b) => b.cycle.localeCompare(a.cycle) || a.priority - b.priority)
    .slice(0, MAX_DECISIONS)
}
