import type { PeriodKind } from './history-types'

export interface DashboardCard {
  id: string
  /** The widget the card is. Cards without one belong to the tab only. */
  widget?: string
  /** The card is live data: it is left out when another period than today is shown. */
  todayOnly?: boolean
  /** Spans the full width of the grid on a wide screen. */
  wide?: boolean
}

export const DASHBOARD_CARDS: DashboardCard[] = [
  { id: 'usage', widget: 'oh-energy-usage-card', wide: true },
  { id: 'sources', widget: 'oh-energy-sources-card' },
  { id: 'solar', widget: 'oh-energy-solar-card' },
  { id: 'devices', widget: 'oh-energy-devices-card' },
  { id: 'decisions', todayOnly: true }
]

export const DEFAULT_CARD_IDS = DASHBOARD_CARDS.map((card) => card.id)

export interface CardSetting {
  id: string
  visible: boolean
}

/** The keys the home page keeps per tab in `slots.<tab>[0].config`, the ones of the model tabs. */
export interface CardConfig {
  cardOrder?: unknown
  excludedCards?: unknown
}

function ids(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []
}

/**
 * The cards of the dashboard in order, from the home page's `cardOrder` and `excludedCards`. A card the saved order
 * does not know (a newer version added it) follows the known ones in the default order and is visible.
 */
export function cardSettings(config?: CardConfig | null): CardSetting[] {
  const known = new Set(DEFAULT_CARD_IDS)
  const excluded = new Set(ids(config?.excludedCards))
  const order = [...new Set(ids(config?.cardOrder).filter((id) => known.has(id)))]
  const all = [...order, ...DEFAULT_CARD_IDS.filter((id) => !order.includes(id))]
  return all.map((id) => ({ id, visible: !excluded.has(id) }))
}

/** The home page config to store for the settings. */
export function cardConfig(settings: CardSetting[]): { cardOrder: string[]; excludedCards: string[] } {
  return { cardOrder: settings.map((s) => s.id), excludedCards: settings.filter((s) => !s.visible).map((s) => s.id) }
}

/** Moves the card at `index` by `delta` places; out of range changes nothing. */
export function moveCard(settings: CardSetting[], index: number, delta: number): CardSetting[] {
  const target = index + delta
  if (index < 0 || index >= settings.length || target < 0 || target >= settings.length) return settings
  const next = [...settings]
  const [card] = next.splice(index, 1)
  next.splice(target, 0, card)
  return next
}

/** The cards of the "More details" section for a period for a period: visible ones, without the live ones when the period is not today. */
export function visibleCards(config: CardConfig | null | undefined, kind: PeriodKind, isToday: boolean): DashboardCard[] {
  const live = kind === 'day' && isToday
  return cardSettings(config)
    .filter((s) => s.visible)
    .map((s) => DASHBOARD_CARDS.find((card) => card.id === s.id) as DashboardCard)
    .filter((card) => live || !card.todayOnly)
}
