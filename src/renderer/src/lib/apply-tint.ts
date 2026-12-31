/**
 * Applies a tint to the main window, on the face currently set.
 *
 * The theme blocks in global.css still carry the cyan values, so the app has a
 * default before this runs. Reading them back from the CSS would only repeat
 * the default, so the values come from shared/tints.ts, which is the same
 * source `scripts/check-accent.mjs` measures.
 */
import { DEFAULT_COLOR_INTENSITY, applyTintVars } from '@shared/tints'

export function applyTint(
  root: HTMLElement,
  tintId: unknown,
  theme: string,
  intensity: number = DEFAULT_COLOR_INTENSITY
): void {
  applyTintVars(root, tintId, theme, '', intensity)
}
