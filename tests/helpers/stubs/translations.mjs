// Minimal catalog for renderer store tests. The real module imports the six
// JSON catalogs, which Node cannot load without an import attribute.
const catalog = {
  common: { close: 'Close', updateFailed: 'Could not save the change' }
}

export function getTranslations() {
  return catalog
}

export const translations = { en: catalog }
