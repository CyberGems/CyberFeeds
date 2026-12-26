export interface NumericInputRules {
  min?: number
  max?: number
  integer?: boolean
  /** When true, values equal to `min` are rejected (e.g. strictly positive). */
  exclusiveMin?: boolean
}

/**
 * Parses an in-progress numeric input string. Returns the numeric value only
 * when the draft is complete and inside range; otherwise returns `null` so the
 * caller can keep showing what the user typed alongside an inline error rather
 * than silently clamping or overwriting the draft.
 */
export function parseNumericInput(raw: string, rules: NumericInputRules): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const value = Number(trimmed)
  if (!Number.isFinite(value)) return null
  if (rules.integer && !Number.isInteger(value)) return null
  if (rules.min !== undefined && (rules.exclusiveMin ? value <= rules.min : value < rules.min)) {
    return null
  }
  if (rules.max !== undefined && value > rules.max) return null
  return value
}
