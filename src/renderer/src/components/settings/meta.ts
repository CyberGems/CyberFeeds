export interface DisplayInfo {
  id: number
  index: number
  bounds: { x: number; y: number; width: number; height: number }
  isPrimary?: boolean
}

/* Display names come from the catalog so they follow the interface language. */
export function displayName(
  display: DisplayInfo,
  labels: { displayLabel: string; displayLabelPrimary: string }
): string {
  const template = display.isPrimary ? labels.displayLabelPrimary : labels.displayLabel
  return template
    .replace('{index}', String(display.index))
    .replace('{width}', String(display.bounds.width))
    .replace('{height}', String(display.bounds.height))
}

export type ActiveTab =
  'general' | 'appearance' | 'filters' | 'notifications' | 'keyboard' | 'backupMaintenance'

/* Settings icons follow the active interface tint across every theme. */
export const TAB_META: Record<ActiveTab, { accent: string }> = {
  general: { accent: 'var(--accent)' },
  appearance: { accent: 'var(--accent)' },
  filters: { accent: 'var(--accent)' },
  notifications: { accent: 'var(--accent)' },
  keyboard: { accent: 'var(--accent)' },
  backupMaintenance: { accent: 'var(--accent)' }
}
