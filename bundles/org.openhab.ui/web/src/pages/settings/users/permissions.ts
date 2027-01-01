import type { Permission } from '@/api'

export type ResourceType = Permission['resourceType']
export type SelectorKind = 'all' | 'id' | 'group' | 'location' | 'tag'

export interface Selector {
  kind: SelectorKind
  value: string
}

export const ROLE_NAME_PATTERN = '[A-Za-z0-9_\\-]+'

export const RESOURCE_TYPES: { type: ResourceType; label: string; plural: string }[] = [
  { type: 'ITEM', label: 'Item', plural: 'Items' },
  { type: 'PAGE', label: 'Page', plural: 'Pages' },
  { type: 'SITEMAP', label: 'Sitemap', plural: 'Sitemaps' }
]

/**
 * The actions offered for each resource type. Permissions with other actions can exist, they are kept as they are.
 */
export const ACTIONS: Record<ResourceType, { action: string; label: string }[]> = {
  ITEM: [
    { action: 'READ', label: 'See' },
    { action: 'COMMAND', label: 'See and control' }
  ],
  PAGE: [{ action: 'READ', label: 'See' }],
  SITEMAP: [{ action: 'READ', label: 'See' }]
}

export function selectorKinds(type: ResourceType): { kind: SelectorKind; label: string }[] {
  const { label, plural } = RESOURCE_TYPES.find((r) => r.type === type)!
  const kinds: { kind: SelectorKind; label: string }[] = [
    { kind: 'all', label: `All ${plural}` },
    { kind: 'id', label: `One ${label}` }
  ]
  if (type === 'ITEM') {
    kinds.push(
      { kind: 'group', label: 'Everything in a Group' },
      { kind: 'location', label: 'Everything in a Location' },
      { kind: 'tag', label: 'All Items with a tag' }
    )
  }
  return kinds
}

/**
 * Parses a selector expression.
 *
 * @param expression `*` or `<kind>:<value>`
 * @returns the selector, or `null` if this UI does not know the kind of selector
 */
export function parseSelector(expression: string): Selector | null {
  if (expression === '*') return { kind: 'all', value: '' }
  const colon = expression.indexOf(':')
  const kind = expression.substring(0, colon)
  if (kind !== 'id' && kind !== 'group' && kind !== 'location' && kind !== 'tag') return null
  return { kind, value: expression.substring(colon + 1) }
}

export function formatSelector(selector: Selector): string {
  return selector.kind === 'all' ? '*' : `${selector.kind}:${selector.value}`
}

/**
 * Describes what a permission applies to, e.g. `Everything in Group gKids`.
 *
 * @param permission the permission
 * @param labelOf provides the label of an Item, page or sitemap, if there is one
 */
export function describeTarget(permission: Permission, labelOf: (type: ResourceType, name: string) => string | undefined): string {
  const selector = parseSelector(permission.selector)
  const type = RESOURCE_TYPES.find((r) => r.type === permission.resourceType)
  if (!selector || !type) return `${permission.resourceType} ${permission.selector}`
  const name = labelOf(permission.resourceType, selector.value) || selector.value
  switch (selector.kind) {
    case 'all':
      return `All ${type.plural}`
    case 'id':
      return `${type.label} ${name}`
    case 'group':
      return `Everything in Group ${name}`
    case 'location':
      return `Everything in Location ${name}`
    case 'tag':
      return `All Items with tag ${selector.value}`
  }
}

export function describeAction(permission: Permission): string {
  return ACTIONS[permission.resourceType]?.find((a) => a.action === permission.action)?.label ?? permission.action
}

/**
 * Returns the permissions with one added or replaced, without duplicates.
 *
 * @param permissions the current permissions
 * @param permission the permission to put in
 * @param index the index of the permission to replace, or `-1` to add
 */
export function withPermission(permissions: Permission[], permission: Permission, index: number = -1): Permission[] {
  const result = index < 0 ? [...permissions, permission] : permissions.map((p, i) => (i === index ? permission : p))
  const key = (p: Permission) => JSON.stringify([p.resourceType, p.selector, p.action])
  return result.filter((p, i) => result.findIndex((other) => key(other) === key(p)) === i)
}
