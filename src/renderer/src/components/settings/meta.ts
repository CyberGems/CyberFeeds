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

/* Settings sections keep their own hue as a restrained icon accent. */
export const TAB_META: Record<ActiveTab, { accent: string }> = {
  general: { accent: '#58a6ff' },
  appearance: { accent: '#a371f7' },
  filters: { accent: '#f778ba' },
  notifications: { accent: '#3fb950' },
  keyboard: { accent: '#39c5cf' },
  backupMaintenance: { accent: '#d29922' }
}
