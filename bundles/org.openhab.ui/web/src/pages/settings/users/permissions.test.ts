import { describe, expect, it } from 'vitest'

import type { Permission } from '@/api'
import {
  describeAction,
  describeTarget,
  formatSelector,
  parseSelector,
  ROLE_NAME_PATTERN,
  selectorKinds,
  withPermission
} from './permissions'

const item = (selector: string, action = 'READ'): Permission => ({ resourceType: 'ITEM', selector, action })

describe('selectors', () => {
  it.each(['*', 'id:Lamp', 'group:gKids', 'location:Kitchen', 'tag:Light', 'tag:custom:tag'])('keeps %s the same', (expression) => {
    expect(formatSelector(parseSelector(expression)!)).toBe(expression)
  })

  it.each(['', 'Lamp', 'unknown:Lamp', ':Lamp', 'all:'])('does not know "%s"', (expression) => {
    expect(parseSelector(expression)).toBeNull()
  })

  it('offers groups, locations and tags for Items only', () => {
    expect(selectorKinds('ITEM').map((k) => k.kind)).toEqual(['all', 'id', 'group', 'location', 'tag'])
    expect(selectorKinds('PAGE').map((k) => k.kind)).toEqual(['all', 'id'])
    expect(selectorKinds('SITEMAP').map((k) => k.kind)).toEqual(['all', 'id'])
  })
})

describe('descriptions', () => {
  const labels: Record<string, string> = { 'ITEM gKids': "Kids' room", 'PAGE kids': 'Kids page' }
  const labelOf = (type: string, name: string) => labels[`${type} ${name}`]

  it('uses the label, or else the name', () => {
    expect(describeTarget(item('group:gKids'), labelOf)).toBe("Everything in Group Kids' room")
    expect(describeTarget(item('id:Lamp'), labelOf)).toBe('Item Lamp')
    expect(describeTarget({ resourceType: 'PAGE', selector: 'id:kids', action: 'READ' }, labelOf)).toBe('Page Kids page')
    expect(describeTarget({ resourceType: 'SITEMAP', selector: '*', action: 'READ' }, labelOf)).toBe('All Sitemaps')
  })

  it('shows what it does not know as it is', () => {
    expect(describeTarget(item('unknown:x'), labelOf)).toBe('ITEM unknown:x')
    expect(describeAction(item('*', 'EDIT'))).toBe('EDIT')
    expect(describeAction(item('*', 'COMMAND'))).toBe('See and control')
  })
})

describe('withPermission', () => {
  it('adds and replaces without changing the original', () => {
    const original = [item('id:a'), item('id:b')]
    expect(withPermission(original, item('id:c'))).toEqual([item('id:a'), item('id:b'), item('id:c')])
    expect(withPermission(original, item('id:c'), 0)).toEqual([item('id:c'), item('id:b')])
    expect(original).toEqual([item('id:a'), item('id:b')])
  })

  it('does not keep duplicates', () => {
    expect(withPermission([item('id:a')], item('id:a'))).toEqual([item('id:a')])
    expect(withPermission([item('id:a'), item('id:b')], item('id:a'), 1)).toEqual([item('id:a')])
    expect(withPermission([item('id:a')], item('id:a', 'COMMAND'))).toHaveLength(2)
  })
})

it('allows the same role names as the server, also in browsers that use the v flag for patterns', () => {
  const pattern = new RegExp(`^(?:${ROLE_NAME_PATTERN})$`, 'v')
  expect(pattern.test('Kids_2-a')).toBe(true)
  expect(pattern.test('two words')).toBe(false)
  expect(pattern.test('')).toBe(false)
})
