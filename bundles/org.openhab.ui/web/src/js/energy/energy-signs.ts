import { isNumber } from './energy-format'

/** What the person sees right now, asked in plain words. The expected sign follows from the site convention. */
export type SignAnswer = 'import' | 'export' | 'producing' | 'idle' | 'charging' | 'discharging'

export type SignRole = 'grid' | 'pv' | 'battery'

export const SIGN_ANSWERS: Record<SignRole, SignAnswer[]> = {
  grid: ['import', 'export'],
  pv: ['producing', 'idle'],
  battery: ['charging', 'discharging', 'idle']
}

/** A reading closer to zero than this says nothing about the direction. */
export const MIN_SIGN_WATTS = 25

export type SignResult = { invert: boolean } | { invert: null; reason: 'no-reading' | 'too-small' | 'no-direction' }

/**
 * The sign the reading has under the site convention for what the person sees: grid positive = export (so import is
 * negative), PV positive = producing, battery positive = charging.
 */
export function expectedSign(answer: SignAnswer): 1 | -1 | 0 {
  switch (answer) {
    case 'export':
    case 'producing':
    case 'charging':
      return 1
    case 'import':
    case 'discharging':
      return -1
    default:
      return 0
  }
}

/** Whether the Item counts the other way round, given its current reading in watts and what the person sees. */
export function invertFor(answer: SignAnswer | null | undefined, watts: number | null | undefined): SignResult {
  if (!answer || expectedSign(answer) === 0) return { invert: null, reason: 'no-direction' }
  if (!isNumber(watts)) return { invert: null, reason: 'no-reading' }
  if (Math.abs(watts) < MIN_SIGN_WATTS) return { invert: null, reason: 'too-small' }
  return { invert: Math.sign(watts) !== expectedSign(answer) }
}

/**
 * The answer a reading points to, for the sign the Item is counted with now (`invert` flips it): a positive reading
 * under the site convention is export, producing or charging, a negative one import or discharging. A reading close to
 * zero, or a PV reading below zero, points to nothing.
 */
export function suggestedAnswer(role: SignRole, watts: number | null | undefined, invert: boolean = false): SignAnswer | null {
  if (!isNumber(watts) || Math.abs(watts) < MIN_SIGN_WATTS) return null
  const sign = Math.sign(invert ? -watts : watts)
  if (sign > 0) return role === 'grid' ? 'export' : role === 'pv' ? 'producing' : 'charging'
  if (sign < 0) return role === 'grid' ? 'import' : role === 'battery' ? 'discharging' : null
  return null
}
