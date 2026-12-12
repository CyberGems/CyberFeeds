import { useEffect, useState, useMemo, useCallback, useRef } from 'react'
import { X, Inbox, Star, Check } from 'lucide-react'
import { useUIStore } from '../store/ui.store'
import { useTabsStore } from '../store/tabs.store'
import { useArticlesStore } from '../store/articles.store'
import { useToastsStore } from '../store/toasts.store'
import type { Article } from '../types'
import { useTranslation } from '../hooks/useTranslation'
import { useModalFocus } from '../hooks/useModalFocus'
import Tooltip from './Tooltip'
import { FeedFavicon } from './ArticleList'

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

// ── Batch size for incremental rendering ────────────────────────────────────
const RENDER_BATCH = 80

export default function InboxPanel(): JSX.Element {
  const { closePanel } = useUIStore()
  const { markRead, starArticle } = useArticlesStore()
  const [articles, setArticles] = useState<Article[]>([])
  const [loading, setLoading] = useState(true)
  const { t } = useTranslation()
  const modalRef = useModalFocus<HTMLDivElement>()

  // ── Incremental rendering ─────────────────────────────────────────────────
  const [visibleCount, setVisibleCount] = useState(RENDER_BATCH)
  const sentinelRef = useRef<HTMLDivElement>(null)
  const hasArticles = articles.length > 0

  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => prev + RENDER_BATCH)
        }
      },
      { rootMargin: '200px' }
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [hasArticles])

  useEffect(() => {
    window.api.getTodayArticles().then((data: Article[]) => {
      setArticles(data)
      setLoading(false)
    })
  }, [])

  const handleStar = useCallback(
    async (id: string, starred: boolean): Promise<void> => {
      setArticles((prev) => prev.map((a) => (a.id === id ? { ...a, starred: starred ? 1 : 0 } : a)))
      try {
        await starArticle(id, starred)
      } catch (err) {
        // Roll the optimistic update back instead of leaving a false state.
        setArticles((prev) =>
          prev.map((a) => (a.id === id ? { ...a, starred: starred ? 0 : 1 } : a))
        )
        console.error('Failed to update starred state:', err)
        useToastsStore.getState().show({ title: t.common.updateFailed, variant: 'error' })
      }
    },
    [starArticle, t]
  )

  const handleMarkRead = useCallback(
    async (id: string, read: boolean): Promise<void> => {
      setArticles((prev) => prev.map((a) => (a.id === id ? { ...a, read: read ? 1 : 0 } : a)))
      try {
        await markRead(id, read)
      } catch (err) {
        setArticles((prev) => prev.map((a) => (a.id === id ? { ...a, read: read ? 0 : 1 } : a)))
        console.error('Failed to update read state:', err)
        useToastsStore.getState().show({ title: t.common.updateFailed, variant: 'error' })
      }
    },
    [markRead, t]
  )

  // Shared by the row click (mouse) and the title button (keyboard): Ctrl or
  // Cmd opens in the background, a plain click activates and closes the panel.
  const openDigestItem = (a: Article, background: boolean): void => {
    useTabsStore
      .getState()
      .openTab({ id: a.id, title: a.title, feedId: a.feedId, url: a.link }, !background)
    if (!background) closePanel()
  }

  // Group by feed, memoized
  const grouped = useMemo(
    () =>
      articles.reduce(
        (acc, a) => {
          const key = a.feedTitle || a.feedId
          if (!acc[key]) acc[key] = []
          acc[key].push(a)
          return acc
        },
        {} as Record<string, Article[]>
      ),
    [articles]
  )

  // Build a flat list of entries for incremental slicing, preserving group order
  const groupEntries = useMemo(() => Object.entries(grouped), [grouped])

  // Compute which groups/items are visible given visibleCount
  const visibleGroups = useMemo(() => {
    let remaining = visibleCount
    const result: [string, Article[]][] = []
    for (const [feedName, items] of groupEntries) {
      if (remaining <= 0) break
      const slice = items.slice(0, remaining)
      result.push([feedName, slice])
      remaining -= slice.length
    }
    return result
  }, [groupEntries, visibleCount])

  const hasMore = visibleCount < articles.length

  return (
    <div
      className="panel"
      ref={modalRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="inbox-title"
    >
      <div className="panel-header">
        <Inbox size={16} style={{ color: 'var(--accent)' }} />
        <h2 id="inbox-title">{t.inbox.title}</h2>
        <span className="text-muted text-sm">
          {articles.length} {t.inbox.articlesSuffix}
        </span>
        <button className="btn btn-ghost btn-icon" onClick={closePanel} aria-label={t.common.close}>
          <X size={15} />
        </button>
      </div>
      <div className="panel-body">
        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}>
            <div className="spinner" />
          </div>
        ) : groupEntries.length === 0 ? (
          <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 32 }}>
            {t.inbox.empty}
          </div>
        ) : (
          <>
            {visibleGroups.map(([feedName, items]) => {
              const feedIcon = items[0]?.feedIcon
              return (
                <div key={feedName} className="digest-card">
                  <div className="digest-card-header">
                    <FeedFavicon icon={feedIcon} title={feedName} size={14} />
                    <span className="digest-card-title">{feedName}</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {items.map((a) => {
                      const isNew = !a.read
                      const formattedTime = formatTime(a.pubDate)
                      return (
                        <div
                          key={a.id}
                          className="digest-item"
                          onClick={(e) => {
                            if (e.ctrlKey || e.metaKey) e.stopPropagation()
                            openDigestItem(a, e.ctrlKey || e.metaKey)
                          }}
                          onAuxClick={(e) => {
                            if (e.button === 1) {
                              e.preventDefault()
                              e.stopPropagation()
                              openDigestItem(a, true)
                            }
                          }}
                        >
                          {/* Unread indicator dot */}
                          {isNew ? (
                            <Tooltip label={t.articleList.unread} placement="bottom">
                              <div className="unread-dot" style={{ marginTop: 6, flexShrink: 0 }} />
                            </Tooltip>
                          ) : (
                            <div style={{ width: 6, height: 6, marginTop: 6, flexShrink: 0 }} />
                          )}

                          <div className="digest-item-content">
                            <button
                              type="button"
                              className="digest-item-title digest-item-title-btn"
                              style={{
                                fontWeight: isNew ? 600 : 400,
                                color: isNew ? 'var(--text-primary)' : 'var(--text-secondary)'
                              }}
                              onClick={(e) => {
                                e.stopPropagation()
                                openDigestItem(a, e.ctrlKey || e.metaKey)
                              }}
                            >
                              {a.title}
                            </button>

                            <div className="digest-item-meta">
                              <span>{formattedTime}</span>
                              {a.author && (
                                <>
                                  <span>·</span>
                                  <span
                                    title={a.author}
                                    style={{
                                      maxWidth: 100,
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap'
                                    }}
                                  >
                                    {a.author}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          {/* Hover actions */}
                          <div className="digest-item-actions" onClick={(e) => e.stopPropagation()}>
                            <Tooltip
                              label={a.starred ? t.articleViewer.unstar : t.articleViewer.star}
                              placement="bottom"
                            >
                              <button
                                className={`digest-action-btn ${a.starred ? 'active' : ''}`}
                                onClick={() => handleStar(a.id, !a.starred)}
                                aria-label={
                                  a.starred ? t.articleViewer.unstar : t.articleViewer.star
                                }
                                aria-pressed={Boolean(a.starred)}
                              >
                                <Star
                                  size={12}
                                  fill={a.starred ? 'var(--star)' : 'none'}
                                  color={a.starred ? 'var(--star)' : 'var(--text-muted)'}
                                />
                              </button>
                            </Tooltip>

                            {isNew && (
                              <Tooltip label={t.notifier.markReadTooltip} placement="bottom">
                                <button
                                  className="digest-action-btn"
                                  onClick={() => handleMarkRead(a.id, true)}
                                  aria-label={t.notifier.markReadTooltip}
                                >
                                  <Check size={12} />
                                </button>
                              </Tooltip>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}
            {/* Sentinel for progressive loading */}
            {hasMore && (
              <div
                ref={sentinelRef}
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  padding: 16,
                  color: 'var(--text-muted)',
                  fontSize: 11
                }}
              >
                <div className="spinner" style={{ width: 16, height: 16 }} />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
