export function normalizeSearchText(text: string | null | undefined): string {
  // Decompose accented characters and drop the combining marks, so "café" and
  // "cafe" match in every search surface and SQLite search_text call.
  return (text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}
