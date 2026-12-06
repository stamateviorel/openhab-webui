export interface EnergyCard {
  value: string
  label: string
  icon: string
  example: string
}

export const DEFAULT_PRIORITY: number
export const RESERVED_KEYS: string[]
export const ROLES: { value: string; label: string }[]
export const PROFILES: { value: string; label: string }[]
export const LEVELS: { value: string; label: string }[]
export const BELOW_MINIMUM: { value: string; label: string }[]
export const LEVEL_VALUES: string[]
export const KINDS: { value: string; label: string; description: string }[]
export const ROLE_CARDS: EnergyCard[]
export const PROFILE_CARDS: EnergyCard[]
export const parameterGroups: { name: string; label: string; description?: string; advanced?: boolean }[]

export function kindOf(value: unknown): 'provider' | 'consumer' | null
export function roleOf(config: Record<string, unknown> | null | undefined): 'grid' | 'pv' | 'battery' | null
export function profileOf(config: Record<string, unknown> | null | undefined): 'simple' | 'controllable' | 'mode' | 'batch' | null
export function knownKeys(value: unknown, config: Record<string, unknown> | null | undefined): string[]
export function staleKeys(value: unknown, config: Record<string, unknown> | null | undefined): string[]
export function unknownKeys(value: unknown, config: Record<string, unknown> | null | undefined): string[]
export function energyParameters(value: unknown, config: Record<string, unknown> | null | undefined): Record<string, unknown>[]
