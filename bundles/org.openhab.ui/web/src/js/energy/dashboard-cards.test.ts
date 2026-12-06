import { describe, expect, it } from 'vitest'

import { DEFAULT_CARD_IDS, cardConfig, cardSettings, moveCard, visibleCards } from './dashboard-cards'

describe('cardSettings', () => {
  it('shows every card in the default order when nothing was saved', () => {
    expect(cardSettings(undefined).map((s) => s.id)).toEqual(DEFAULT_CARD_IDS)
    expect(cardSettings({}).every((s) => s.visible)).toBe(true)
  })

  it('keeps the saved order, hides the excluded and appends unknown new cards', () => {
    const settings = cardSettings({ cardOrder: ['sources', 'usage', 'bogus', 'sources'], excludedCards: ['usage'] })
    expect(settings.slice(0, 2)).toEqual([
      { id: 'sources', visible: true },
      { id: 'usage', visible: false }
    ])
    expect(settings).toHaveLength(DEFAULT_CARD_IDS.length)
    expect(settings.slice(2).every((s) => s.visible)).toBe(true)
  })

  it('survives a round trip through the stored config', () => {
    const moved = moveCard(cardSettings(undefined), 0, 2)
    const stored = cardConfig(moved)
    expect(stored.cardOrder[2]).toBe('usage')
    expect(cardSettings(stored)).toEqual(moved)
  })

  it('ignores a move out of range', () => {
    const settings = cardSettings(undefined)
    expect(moveCard(settings, 0, -1)).toBe(settings)
  })
})

describe('visibleCards', () => {
  it('leaves the live cards out of another period', () => {
    const today = visibleCards(undefined, 'day', true).map((c) => c.id)
    const week = visibleCards(undefined, 'week', true).map((c) => c.id)
    expect(today).toContain('decisions')
    expect(week).not.toContain('decisions')
    expect(week).toContain('usage')
  })

  it('treats a day other than today as history', () => {
    expect(visibleCards(undefined, 'day', false).map((c) => c.id)).not.toContain('decisions')
  })

  it('drops hidden cards', () => {
    expect(visibleCards({ excludedCards: ['usage'] }, 'week', true).map((c) => c.id)).not.toContain('usage')
  })
})
