import { describe, expect, it } from 'vitest'

import messagesJson from '@/assets/i18n/common/en.json'
import { PROFILE_CARDS, ROLE_CARDS } from '@/assets/definitions/metadata/energy.js'

import { IMPORT_ROLES } from './energy-prices'

const messages: Record<string, string> = messagesJson

const sources = import.meta.glob<string>(['/src/components/**/*.vue', '/src/pages/**/*.vue', '/src/js/energy/*.ts'], {
  query: '?raw',
  import: 'default',
  eager: true
})
const files = Object.entries(sources).filter(([file]) => /energy/.test(file) && !/\.test\./.test(file))

/** Every `$t('energy...')` / `t('energy...')` key of the code, split into complete keys and prefixes built at run time. */
function keysOf(): { complete: Map<string, string>; prefixes: Map<string, string> } {
  const complete = new Map<string, string>()
  const prefixes = new Map<string, string>()
  for (const [file, text] of files) {
    for (const match of text.matchAll(/\bt\(\s*'(energy\.[\w.]+)'(\s*\+)?/g)) {
      ;(match[2] || match[1].endsWith('.') ? prefixes : complete).set(match[1], file)
    }
  }
  return { complete, prefixes }
}

describe('energy messages', () => {
  const { complete, prefixes } = keysOf()

  it('finds the code that uses them', () => {
    expect(files.length).toBeGreaterThan(20)
    expect(complete.size).toBeGreaterThan(100)
  })

  it('has every key the code uses in en.json', () => {
    const missing = [...complete].filter(([key]) => !(key in messages)).map(([key, file]) => `${key} (${file})`)
    expect(missing).toEqual([])
  })

  it('has messages under every prefix the code builds a key from', () => {
    const missing = [...prefixes].filter(([prefix]) => !Object.keys(messages).some((key) => key.startsWith(prefix)))
    expect(missing.map(([prefix]) => prefix)).toEqual([])
  })

  it('has the messages whose keys are built from identifiers', () => {
    const wanted = [
      ...IMPORT_ROLES.map((role) => `energy.setup.price.role.${role}`),
      ...['fixed', 'daynight', 'item'].flatMap((mode) => [`energy.setup.price.import.${mode}`, `energy.setup.price.import.${mode}.hint`]),
      ...['none', 'fixed', 'item'].map((mode) => `energy.setup.price.feedin.${mode}`),
      ...[
        'powerMeasurement',
        'powerQuantity',
        'switchable',
        'equipment',
        'energy',
        'power',
        'percent',
        'measurement',
        'setpoint',
        'name'
      ].map((reason) => `energy.reason.${reason}`),
      ...['applied', 'shadowed', 'superseded', 'deferred', 'suppressed', 'withheld', 'stopped', 'rejected'].map(
        (s) => `energy.status.${s}`
      ),
      ...['explicit', 'contributed', 'discovered'].map((origin) => `energy.origin.${origin}`)
    ]
    expect(wanted.filter((key) => !(key in messages))).toEqual([])
    // the cards of the metadata editor keep the definitions' own labels
    expect(ROLE_CARDS.length + PROFILE_CARDS.length).toBeGreaterThan(0)
  })
})
