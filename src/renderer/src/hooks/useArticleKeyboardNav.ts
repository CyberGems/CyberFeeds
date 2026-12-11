import { useEffect } from 'react'
import type { RefObject } from 'react'
import { useArticlesStore } from '../store/articles.store'
import { useUIStore } from '../store/ui.store'

interface ArticleKeyboardNavOptions {
  enabled: boolean
  isTrash: boolean
  confirmOpen: boolean
  searchAreaRef?: RefObject<HTMLElement | null>
  onDelete?: (id: string) => void
}

/**
 * The article navigation keys: ArrowUp/Down, J/K, Home/End, Enter and M.
 *
 * One implementation shared by ArticleList (all list layouts) and App
 * (one-panel, where the list is unmounted but the shortcuts announced by
 * the welcome lounge and onboarding must still work). The suite's
 * diagnostics flag a chord claimed by two handlers, so this lives in
 * exactly one place. Delete stays optional: its confirm-and-advance flow
 * belongs to the list and is not wired in one-panel.
 */
export function useArticleKeyboardNav({
  enabled,
  isTrash,
  confirmOpen,
  searchAreaRef,
  onDelete
}: ArticleKeyboardNavOptions): void {
  useEffect(() => {
    if (!enabled) return

    const isEditableTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false
      return Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))
    }

    const selectByIndex = (index: number): void => {
      const list = useArticlesStore.getState().articles
      const next = list[index]
      if (!next) return
      useUIStore.getState().selectArticle(next.id)
    }

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return
      if (useUIStore.getState().activePanel) return
      if (useUIStore.getState().topbarMenuOpen) return
      if (confirmOpen) return
      // Any dialog or transient layer (also the sidebar's) owns the keyboard
      // while it is open: swallowing Enter here would cancel the focused
      // button's activation.
      if (
        document.querySelector(
          '[data-dialog-open], .confirm-dialog-overlay, [data-text-context-menu], .selection-flyout, .article-tabs-dropdown'
        )
      )
        return

      if (isEditableTarget(e.target)) {
        if (e.key === 'ArrowDown') {
          ;(e.target as HTMLElement).blur()
          selectByIndex(0)
        }
        return
      }
      if (e.target instanceof Node && searchAreaRef?.current?.contains(e.target)) return

      if (e.key === 'Delete' && onDelete) {
        if (e.repeat) return
        const id = useUIStore.getState().selectedArticleId
        if (!id) return
        e.preventDefault()
        e.stopPropagation()
        onDelete(id)
        return
      }

      const keyLower = e.key.toLowerCase()

      // Toggle read / unread with M
      if (keyLower === 'm') {
        if (e.repeat) return
        const selected = useUIStore.getState().selectedArticleId
        const list = useArticlesStore.getState().articles
        if (list.length === 0) return
        const targetId = selected || list[0]?.id
        if (!targetId) return
        const article = list.find((a) => a.id === targetId)
        if (!article) return

        e.preventDefault()
        e.stopPropagation()
        void useArticlesStore.getState().markRead(targetId, !article.read)
        return
      }

      // Open / focus reading with Enter
      if (e.key === 'Enter') {
        if (e.repeat) return
        // A focused real button, link or tab activates natively on Enter;
        // swallowing it here (capture phase) would break every toolbar and
        // dropdown button in the app. Article rows are plain divs, so their
        // Enter path below is unaffected.
        if (e.target instanceof Element && e.target.closest('button, a[href], [role="tab"]')) return
        const list = useArticlesStore.getState().articles
        if (list.length === 0) return

        e.preventDefault()
        e.stopPropagation()

        const selected = useUIStore.getState().selectedArticleId
        if (!selected) {
          selectByIndex(0)
          return
        }

        const article = list.find((a) => a.id === selected)
        if (article && !article.read && !isTrash) {
          void useArticlesStore.getState().markRead(selected, true)
        }
        const reader = document.querySelector<HTMLElement>(
          '.viewer-content, .reader-pane, .article-viewer'
        )
        reader?.focus?.()
        return
      }

      const isNext = e.key === 'ArrowDown' || keyLower === 'j'
      const isPrev = e.key === 'ArrowUp' || keyLower === 'k'

      if (isNext || isPrev || e.key === 'Home' || e.key === 'End') {
        // The tab strip owns its arrow/Home/End focus movement.
        if (e.target instanceof Element && e.target.closest('[role="tablist"]')) return
        const list = useArticlesStore.getState().articles
        if (list.length === 0) return

        e.preventDefault()
        e.stopPropagation()

        // Home → first article, End → last preloaded article
        if (e.key === 'Home') {
          selectByIndex(0)
          return
        }
        if (e.key === 'End') {
          selectByIndex(list.length - 1)
          return
        }

        const selected = useUIStore.getState().selectedArticleId
        const idx = selected ? list.findIndex((a) => a.id === selected) : -1
        if (idx < 0) {
          selectByIndex(0)
          return
        }
        const nextIdx = isNext ? idx + 1 : idx - 1
        if (nextIdx < 0) return
        if (nextIdx >= list.length) {
          void useArticlesStore.getState().loadMore()
          return
        }
        selectByIndex(nextIdx)
      }
    }

    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [enabled, isTrash, confirmOpen, searchAreaRef, onDelete])
}
