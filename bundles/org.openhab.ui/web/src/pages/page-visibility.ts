import type { DeepReadonly } from 'vue'

import type { EnrichedRootUiComponent } from '@/api'

type Page = DeepReadonly<EnrichedRootUiComponent>

interface Viewer {
  user: { name: string; roles?: string[] } | null
  noAuth: boolean
}

/**
 * Tells whether the "visible to" setting of a page includes the current user.
 * This only decides what is offered, it does not protect the page.
 */
export function isPageVisible(page: Page, { user, noAuth }: Viewer): boolean {
  const visibleTo = page.config?.visibleTo as readonly string[] | undefined
  if (!visibleTo || noAuth) return true
  if (!user) return false
  return visibleTo.includes('user:' + user.name) || (user.roles ?? []).some((role) => visibleTo.includes('role:' + role))
}

function inOrder(pages: Page[]): Page[] {
  const order = (page: Page) => Number(page.config?.order) || 1000
  return [...pages].sort((a, b) => order(a) - order(b))
}

/**
 * Returns the pages to show in the sidebar, in the configured order.
 */
export function sidebarPages(pages: readonly Page[], viewer: Viewer): Page[] {
  return inOrder(pages.filter((page) => page.config?.sidebar && isPageVisible(page, viewer)))
}

/**
 * Returns the pages to offer to a user who has no overview page: those of the sidebar, or else all others they can open.
 */
export function startPages(pages: readonly Page[], viewer: Viewer): Page[] {
  const isContent = (page: Page) => page.uid !== 'overview' && page.component !== 'oh-home-page'
  const inSidebar = sidebarPages(pages, viewer).filter(isContent)
  return inSidebar.length ? inSidebar : inOrder(pages.filter((page) => isContent(page) && isPageVisible(page, viewer)))
}
