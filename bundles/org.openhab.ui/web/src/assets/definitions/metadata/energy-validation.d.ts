export function validateEnergyMetadata(
  value: unknown,
  config: Record<string, unknown> | null | undefined
): { errors: string[]; warnings: string[] }
export function quantityOf(
  config: Record<string, unknown>,
  key: string
): { dimension: 'power' | 'current' | 'other' | 'unknown'; base: number } | null | undefined
export function durationOf(config: Record<string, unknown>, key: string): number | null | undefined
