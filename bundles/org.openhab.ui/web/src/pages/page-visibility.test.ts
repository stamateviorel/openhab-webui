import { describe, expect, it } from 'vitest'

import type { EnrichedRootUiComponent } from '@/api'
import { isPageVisible, sidebarPages, startPages } from './page-visibility'

const page = (uid: string, config: Record<string, unknown> = {}, component = 'oh-layout-page') =>
  ({ uid, component, config }) as unknown as EnrichedRootUiComponent
const uids = (pages: readonly { uid: string }[]) => pages.map((p) => p.uid)

const kim = { user: { name: 'kim', roles: ['kid'] }, noAuth: false }
const visitor = { user: null, noAuth: false }

describe('isPageVisible', () => {
  it('is visible to everyone without the setting', () => {
    expect(isPageVisible(page('a'), visitor)).toBe(true)
    expect(isPageVisible({ uid: 'a', component: 'x' } as unknown as EnrichedRootUiComponent, visitor)).toBe(true)
  })

  it('looks at the name and the roles', () => {
    expect(isPageVisible(page('a', { visibleTo: ['user:kim'] }), kim)).toBe(true)
    expect(isPageVisible(page('a', { visibleTo: ['role:kid'] }), kim)).toBe(true)
    expect(isPageVisible(page('a', { visibleTo: ['role:administrator'] }), kim)).toBe(false)
    expect(isPageVisible(page('a', { visibleTo: ['role:kid'] }), visitor)).toBe(false)
    expect(isPageVisible(page('a', { visibleTo: ['user:kim'] }), { user: { name: 'kim' }, noAuth: false })).toBe(true)
    expect(isPageVisible(page('a', { visibleTo: ['role:kid'] }), { user: null, noAuth: true })).toBe(true)
  })
})

describe('sidebarPages', () => {
  it('sorts by order, and keeps pages without one last', () => {
    const pages = [page('none', { sidebar: true }), page('two', { sidebar: true, order: '2' }), page('ten', { sidebar: true, order: '10' })]
    expect(uids(sidebarPages(pages, kim))).toEqual(['two', 'ten', 'none'])
    expect(uids(pages)).toEqual(['none', 'two', 'ten'])
  })
})

describe('startPages', () => {
  it('offers the pages of the sidebar', () => {
    const pages = [
      page('overview', { sidebar: true }),
      page('home', {}, 'oh-home-page'),
      page('b', { sidebar: true, order: '2' }),
      page('a', { sidebar: true, order: '1' }),
      page('sub'),
      page('secret', { sidebar: true, visibleTo: ['role:administrator'] })
    ]
    expect(uids(startPages(pages, kim))).toEqual(['a', 'b'])
  })

  it('offers all others if none is in the sidebar', () => {
    const pages = [page('home', {}, 'oh-home-page'), page('sub'), page('secret', { visibleTo: ['user:bob'] })]
    expect(uids(startPages(pages, kim))).toEqual(['sub'])
    expect(startPages([page('home', {}, 'oh-home-page')], kim)).toEqual([])
  })
})
