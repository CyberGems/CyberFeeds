/**
 * Column whitelist for `feeds:update`.
 *
 * The renderer sends a plain object and the main process turns it into an
 * UPDATE statement, so the keys must never reach the SQL as-is: an unknown key
 * like `title = 'x' WHERE 1=1 --` would rewrite the statement. Only the
 * columns below are accepted; everything else is dropped and reported.
 */
export const FEED_UPDATE_COLUMNS = [
  'title',
  'url',
  'link',
  'folderId',
  'icon',
  'lastFetched',
  'errorCount',
  'disabled'
] as const

export type FeedUpdateColumn = (typeof FEED_UPDATE_COLUMNS)[number]

export interface NormalizedFeedUpdate {
  columns: FeedUpdateColumn[]
  values: (string | number | null)[]
  rejected: string[]
}

const COLUMN_SET = new Set<string>(FEED_UPDATE_COLUMNS)

export function normalizeFeedUpdate(changes: Record<string, unknown>): NormalizedFeedUpdate {
  const columns: FeedUpdateColumn[] = []
  const values: (string | number | null)[] = []
  const rejected: string[] = []

  for (const [key, value] of Object.entries(changes)) {
    // The row id is part of the WHERE clause, never a column to write.
    if (key === 'id') continue
    if (!COLUMN_SET.has(key)) {
      rejected.push(key)
      continue
    }
    columns.push(key as FeedUpdateColumn)
    if (key === 'disabled') {
      values.push(value ? 1 : 0)
    } else if (typeof value === 'string' || typeof value === 'number') {
      values.push(value)
    } else {
      values.push(null)
    }
  }

  return { columns, values, rejected }
}
