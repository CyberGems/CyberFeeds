import React, { memo, useRef, useState, useEffect, useCallback, useMemo } from 'react'
import {
  X,
  ExternalLink,
  Link2,
  XSquare,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Search
} from 'lucide-react'
import { useTabsStore, type ArticleTab } from '../store/tabs.store'
import { useSettingsStore } from '../store/settings.store'
import { FeedFavicon } from './ArticleList'
import Tooltip from './Tooltip'
import { useTranslation } from '../hooks/useTranslation'
import { plural, pluralFamily } from '@shared/plural'
import { TAB_HOVER_REVEAL_MS, computeClippedTabScrollDelta } from '@shared/tab-bar-scroll'
import { moveListFocus } from '../lib/keyboard-nav'
import { useContextMenuKeyboard, focusMenuTrigger } from '../hooks/useContextMenuKeyboard'

interface TabContextMenuState {
  x: number
  y: number
  tab: ArticleTab
}

const TAB_SCROLL_IDLE_MS = 140
const TAB_TITLE_HOVER_MS = 160

function prepareTabTitleScroll(tab: HTMLDivElement): void {
  const title = tab.querySelector<HTMLElement>('.article-tab-title')
  const text = title?.querySelector<HTMLElement>('.article-tab-title-text')
  if (!title || !text) return
  const distance = text.scrollWidth - title.clientWidth
  title.toggleAttribute('data-overflow', distance > 1)
  if (distance > 1) {
    title.style.setProperty('--tab-title-shift', `${-distance}px`)
    title.style.setProperty(
      '--tab-title-duration',
      `${Math.min(8000, Math.max(500, (distance / 48) * 1000))}ms`
    )
  }
}

export const ArticleTabBar = memo(function ArticleTabBar(): JSX.Element | null {
  const {
    tabs,
    activeTabId,
    setActiveTab,
    closeTab,
    closeOtherTabs,
    closeTabsToTheRight,
    closeAllTabs,
    reorderTabs
  } = useTabsStore()
  const openArticlesInTabs = useSettingsStore((s) => s.settings.openArticlesInTabs !== false)
  const { t, language } = useTranslation()
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const scrollIdleTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const titleHoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const revealHoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const draggedIndexRef = useRef<number | null>(null)
  const suppressRevealUntilMove = useRef(false)
  const revealPointerOrigin = useRef<{ x: number; y: number } | null>(null)
  const wheelScrollRaf = useRef<number | null>(null)
  const wheelScrollTarget = useRef<number | null>(null)
  const wheelScrollLastFrame = useRef<number | null>(null)
  const counterBtnRef = useRef<HTMLButtonElement>(null)
  const [ctxMenu, setCtxMenu] = useState<TabContextMenuState | null>(null)
  const ctxMenuRef = useRef<HTMLDivElement>(null)
  useContextMenuKeyboard({
    isOpen: Boolean(ctxMenu),
    containerRef: ctxMenuRef,
    onClose: () => setCtxMenu(null)
  })
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)
  const [hasOverflow, setHasOverflow] = useState(false)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)
  const [showTabList, setShowTabList] = useState(false)
  const [dropdownPos, setDropdownPos] = useState<{ top: number; right: number } | null>(null)
  const [filterQuery, setFilterQuery] = useState('')

  const updateScrollState = useCallback(() => {
    const el = scrollContainerRef.current
    if (!el) return
    const { scrollLeft, scrollWidth, clientWidth } = el
    const overflow = scrollWidth > clientWidth + 2
    setHasOverflow(overflow)
    setCanScrollLeft(overflow && scrollLeft > 2)
    setCanScrollRight(overflow && scrollLeft + clientWidth < scrollWidth - 2)
  }, [])

  const scrollTabs = useCallback((direction: 'left' | 'right') => {
    const el = scrollContainerRef.current
    if (!el) return
    const distance = Math.max(el.clientWidth * 0.65, 160)
    el.scrollBy({
      left: direction === 'left' ? -distance : distance,
      behavior: 'smooth'
    })
  }, [])

  // Press-and-hold scrolling: a quick click keeps the single smooth jump, but
  // holding a nav button glides the strip continuously until release or edge.
  const holdState = useRef<{
    timer: ReturnType<typeof setTimeout> | null
    raf: number | null
    held: boolean
  }>({ timer: null, raf: null, held: false })

  const stopHoldScroll = useCallback(() => {
    const h = holdState.current
    if (h.timer) {
      clearTimeout(h.timer)
      h.timer = null
    }
    if (h.raf) {
      cancelAnimationFrame(h.raf)
      h.raf = null
    }
  }, [])

  const startHoldScroll = useCallback(
    (direction: 'left' | 'right') => {
      stopHoldScroll()
      holdState.current.held = false
      holdState.current.timer = setTimeout(() => {
        holdState.current.held = true
        let lastLeft = -1
        const step = (): void => {
          const el = scrollContainerRef.current
          if (!el) {
            stopHoldScroll()
            return
          }
          // Stop when the strip hits the edge the button points at
          const dist = Math.max(2, el.clientWidth * 0.014)
          const next = el.scrollLeft + (direction === 'left' ? -dist : dist)
          el.scrollLeft = next
          if (el.scrollLeft === lastLeft) {
            stopHoldScroll()
            return
          }
          lastLeft = el.scrollLeft
          updateScrollState()
          holdState.current.raf = requestAnimationFrame(step)
        }
        holdState.current.raf = requestAnimationFrame(step)
      }, 120)
    },
    [stopHoldScroll, updateScrollState]
  )

  const handleNavClick = useCallback(
    (direction: 'left' | 'right') => {
      // A hold already scrolled the strip; don't add a jump on release
      if (holdState.current.held) {
        holdState.current.held = false
        return
      }
      scrollTabs(direction)
    },
    [scrollTabs]
  )

  // Cancel any in-flight hold scroll when the bar unmounts
  useEffect(() => stopHoldScroll, [stopHoldScroll])

  // Check overflow on tabs count change or container resize
  useEffect(() => {
    const el = scrollContainerRef.current
    if (!el) return
    updateScrollState()
    const ro = new ResizeObserver(() => updateScrollState())
    ro.observe(el)
    window.addEventListener('resize', updateScrollState)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', updateScrollState)
    }
  }, [updateScrollState, tabs])

  // Close menus on outside click, escape or global close event
  useEffect(() => {
    const handleUp = (): void => {
      setCtxMenu(null)
      setShowTabList(false)
    }
    const handleOtherMenu = (e: Event): void => {
      if ((e as CustomEvent<string>).detail !== 'articleTabBar') {
        setCtxMenu(null)
        setShowTabList(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        setCtxMenu(null)
        setShowTabList(false)
      }
    }
    const handleResize = (): void => {
      setShowTabList(false)
    }
    window.addEventListener('click', handleUp)
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('resize', handleResize)
    window.addEventListener('cyberfeeds:close-context-menus', handleOtherMenu)
    return () => {
      window.removeEventListener('click', handleUp)
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('cyberfeeds:close-context-menus', handleOtherMenu)
    }
  }, [])

  // Auto-scroll the active tab fully into view. scrollIntoView with smooth
  // behavior on mount could be interrupted mid-animation (layout still
  // settling) and leave the active tab clipped at the strip edge, only
  // revealed later by the hover auto-reveal. Align manually instead, and
  // re-align once after the initial layout settles.
  const firstTabAlignRef = useRef(true)
  useEffect(() => {
    if (!activeTabId || !scrollContainerRef.current) return
    const container = scrollContainerRef.current
    const alignActiveTab = (behavior: ScrollBehavior): void => {
      const activeEl = container.querySelector<HTMLElement>(`[data-tab-id="${activeTabId}"]`)
      if (!activeEl) return
      const margin = 8
      const elLeft = activeEl.offsetLeft
      const elRight = elLeft + activeEl.offsetWidth
      const viewLeft = container.scrollLeft
      const viewRight = viewLeft + container.clientWidth
      if (elLeft < viewLeft + margin) {
        container.scrollTo({ left: Math.max(0, elLeft - margin), behavior })
      } else if (elRight > viewRight - margin) {
        container.scrollTo({ left: elRight - container.clientWidth + margin, behavior })
      }
    }
    alignActiveTab(firstTabAlignRef.current ? 'auto' : 'smooth')
    firstTabAlignRef.current = false
    const timer = setTimeout(() => {
      alignActiveTab('auto')
      updateScrollState()
    }, 350)
    return () => clearTimeout(timer)
  }, [activeTabId, updateScrollState])

  const clearRevealHoverTimer = useCallback((): void => {
    if (revealHoverTimer.current) {
      clearTimeout(revealHoverTimer.current)
      revealHoverTimer.current = null
    }
  }, [])

  const pauseTabHover = useCallback(
    (strip: HTMLDivElement): void => {
      clearRevealHoverTimer()
      if (titleHoverTimer.current) clearTimeout(titleHoverTimer.current)
      if (scrollIdleTimer.current) {
        clearTimeout(scrollIdleTimer.current)
      } else {
        strip.dataset.scrollHover = 'paused'
        strip.querySelector('.article-tab-title[data-overflow]')?.removeAttribute('data-overflow')
      }
      scrollIdleTimer.current = setTimeout(() => {
        scrollIdleTimer.current = null
        if (!strip.isConnected) return
        // The pointer can stay still while a different tab scrolls underneath it.
        const tab = strip.querySelector<HTMLDivElement>('.article-tab:hover')
        if (tab) prepareTabTitleScroll(tab)
        strip.dataset.scrollHover = 'ready'
      }, TAB_SCROLL_IDLE_MS)
    },
    [clearRevealHoverTimer]
  )

  const handleTabScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>): void => {
      pauseTabHover(e.currentTarget)
      updateScrollState()
    },
    [pauseTabHover, updateScrollState]
  )

  const animateWheelScroll = useCallback(function animate(timestamp: number): void {
    const strip = scrollContainerRef.current
    const target = wheelScrollTarget.current
    if (!strip || target === null) {
      wheelScrollRaf.current = null
      wheelScrollLastFrame.current = null
      return
    }

    const elapsed =
      wheelScrollLastFrame.current === null
        ? 16
        : Math.min(timestamp - wheelScrollLastFrame.current, 50)
    wheelScrollLastFrame.current = timestamp

    const maxScrollLeft = strip.scrollWidth - strip.clientWidth
    const boundedTarget = Math.max(0, Math.min(maxScrollLeft, target))
    wheelScrollTarget.current = boundedTarget
    const remaining = boundedTarget - strip.scrollLeft
    const movement = remaining * (1 - Math.exp(-elapsed / 65))
    if (Math.abs(remaining) <= 0.5 || Math.abs(movement) <= 0.25) {
      strip.scrollLeft = boundedTarget
      wheelScrollTarget.current = null
      wheelScrollRaf.current = null
      wheelScrollLastFrame.current = null
      return
    }

    strip.scrollLeft += movement
    wheelScrollRaf.current = requestAnimationFrame(animate)
  }, [])

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>): void => {
      if (!hasOverflow || !e.deltaY) return
      const strip = e.currentTarget
      const currentTarget = wheelScrollTarget.current ?? strip.scrollLeft
      const maxScrollLeft = strip.scrollWidth - strip.clientWidth
      const nextTarget = Math.max(0, Math.min(maxScrollLeft, currentTarget + e.deltaY))
      if (nextTarget === currentTarget) return

      e.preventDefault()
      wheelScrollTarget.current = nextTarget
      pauseTabHover(strip)
      if (wheelScrollRaf.current === null) {
        wheelScrollLastFrame.current = null
        wheelScrollRaf.current = requestAnimationFrame(animateWheelScroll)
      }
    },
    [animateWheelScroll, hasOverflow, pauseTabHover]
  )

  const handleTabPointerEnter = useCallback(
    (e: React.PointerEvent<HTMLDivElement>): void => {
      const tab = e.currentTarget
      const pointerPos = { x: e.clientX, y: e.clientY }

      if (!scrollIdleTimer.current) {
        if (titleHoverTimer.current) clearTimeout(titleHoverTimer.current)
        titleHoverTimer.current = setTimeout(() => {
          titleHoverTimer.current = null
          if (tab.isConnected && tab.matches(':hover')) prepareTabTitleScroll(tab)
        }, TAB_TITLE_HOVER_MS)
      }

      clearRevealHoverTimer()
      const strip = scrollContainerRef.current
      const stripHasOverflow = Boolean(strip && strip.scrollWidth > strip.clientWidth + 2)
      if (
        !stripHasOverflow ||
        suppressRevealUntilMove.current ||
        scrollIdleTimer.current ||
        wheelScrollRaf.current !== null ||
        draggedIndexRef.current !== null
      ) {
        return
      }

      revealHoverTimer.current = setTimeout(() => {
        revealHoverTimer.current = null
        const activeStrip = scrollContainerRef.current
        if (
          !activeStrip ||
          !tab.isConnected ||
          !tab.matches(':hover') ||
          scrollIdleTimer.current ||
          wheelScrollRaf.current !== null ||
          draggedIndexRef.current !== null ||
          suppressRevealUntilMove.current
        ) {
          return
        }
        const delta = computeClippedTabScrollDelta(
          tab.getBoundingClientRect(),
          activeStrip.getBoundingClientRect()
        )
        if (delta !== 0) {
          suppressRevealUntilMove.current = true
          revealPointerOrigin.current = pointerPos
          activeStrip.scrollBy({ left: delta, behavior: 'smooth' })
        }
      }, TAB_HOVER_REVEAL_MS)
    },
    [clearRevealHoverTimer]
  )

  const handleStripPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>): void => {
    if (!suppressRevealUntilMove.current) return
    const origin = revealPointerOrigin.current
    if (!origin || Math.abs(e.clientX - origin.x) >= 3 || Math.abs(e.clientY - origin.y) >= 3) {
      suppressRevealUntilMove.current = false
      revealPointerOrigin.current = null
    }
  }, [])

  const handleStripPointerLeave = useCallback((): void => {
    clearRevealHoverTimer()
    suppressRevealUntilMove.current = false
    revealPointerOrigin.current = null
  }, [clearRevealHoverTimer])

  useEffect(
    () => () => {
      if (wheelScrollRaf.current !== null) cancelAnimationFrame(wheelScrollRaf.current)
      if (scrollIdleTimer.current) clearTimeout(scrollIdleTimer.current)
      if (titleHoverTimer.current) clearTimeout(titleHoverTimer.current)
      if (revealHoverTimer.current) clearTimeout(revealHoverTimer.current)
      wheelScrollRaf.current = null
      wheelScrollTarget.current = null
      wheelScrollLastFrame.current = null
      scrollIdleTimer.current = null
      titleHoverTimer.current = null
      revealHoverTimer.current = null
    },
    []
  )

  const handleContextMenu = useCallback((e: React.MouseEvent, tab: ArticleTab) => {
    e.preventDefault()
    focusMenuTrigger(e)
    e.stopPropagation()
    window.dispatchEvent(
      new CustomEvent('cyberfeeds:close-context-menus', { detail: 'articleTabBar' })
    )
    setShowTabList(false)
    const x = Math.min(e.clientX, window.innerWidth - 200)
    const y = Math.min(e.clientY, window.innerHeight - 200)
    setCtxMenu({ x, y, tab })
  }, [])

  const toggleTabList = useCallback(
    (e: React.MouseEvent): void => {
      e.stopPropagation()
      if (showTabList) {
        setShowTabList(false)
        return
      }
      window.dispatchEvent(
        new CustomEvent('cyberfeeds:close-context-menus', { detail: 'articleTabBar' })
      )
      setCtxMenu(null)
      if (counterBtnRef.current) {
        const rect = counterBtnRef.current.getBoundingClientRect()
        setDropdownPos({
          top: rect.bottom + 5,
          right: Math.max(8, window.innerWidth - rect.right)
        })
      }
      setFilterQuery('')
      setShowTabList(true)
    },
    [showTabList]
  )

  const filteredTabs = useMemo(() => {
    if (!filterQuery.trim()) return tabs
    const q = filterQuery.toLowerCase()
    return tabs.filter(
      (t) =>
        (t.title || '').toLowerCase().includes(q) || (t.feedTitle || '').toLowerCase().includes(q)
    )
  }, [tabs, filterQuery])

  // Drag and drop handlers
  const handleDragStart = (e: React.DragEvent, index: number): void => {
    draggedIndexRef.current = index
    clearRevealHoverTimer()
    setDraggedIndex(index)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', String(index))
  }

  const handleDragOver = (e: React.DragEvent, index: number): void => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (dragOverIndex !== index) {
      setDragOverIndex(index)
    }
  }

  const handleDrop = (e: React.DragEvent, targetIndex: number): void => {
    e.preventDefault()
    if (draggedIndex !== null && draggedIndex !== targetIndex) {
      reorderTabs(draggedIndex, targetIndex)
    }
    draggedIndexRef.current = null
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleDragEnd = (): void => {
    draggedIndexRef.current = null
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  if (tabs.length === 0 || !openArticlesInTabs) {
    return null
  }

  return (
    <div className="article-tab-bar" onContextMenu={(e) => e.preventDefault()}>
      {hasOverflow && (
        <Tooltip label={canScrollLeft ? t.articleTabs.scrollLeft : ''} placement="bottom">
          <button
            type="button"
            disabled={!canScrollLeft}
            onClick={() => handleNavClick('left')}
            onPointerDown={() => startHoldScroll('left')}
            onPointerUp={stopHoldScroll}
            onPointerLeave={stopHoldScroll}
            onPointerCancel={stopHoldScroll}
            aria-label={t.articleTabs.scrollLeft}
            className={`article-tab-bar-nav-btn ${canScrollLeft ? '' : 'disabled'}`}
          >
            <ChevronLeft size={13} strokeWidth={2.2} />
          </button>
        </Tooltip>
      )}

      <div
        ref={scrollContainerRef}
        className="article-tab-bar-scroll"
        data-scroll-hover="ready"
        role="tablist"
        aria-label={t.articleTabs.tabsListTitle}
        onKeyDown={(e) => moveListFocus(e, '.article-tab-main', 'horizontal')}
        onScroll={handleTabScroll}
        onWheel={handleWheel}
        onPointerMove={handleStripPointerMove}
        onPointerLeave={handleStripPointerLeave}
      >
        {tabs.map((tab, idx) => {
          const isActive = tab.id === activeTabId
          const isDragOver = dragOverIndex === idx && draggedIndex !== idx

          return (
            <Tooltip
              key={tab.id}
              label={
                <div
                  style={{
                    maxWidth: 360,
                    whiteSpace: 'normal',
                    lineHeight: 1.35,
                    textAlign: 'center',
                    wordBreak: 'break-word'
                  }}
                >
                  {tab.title}
                </div>
              }
              placement="bottom"
            >
              <div
                data-tab-id={tab.id}
                className={`article-tab ${isActive ? 'active' : ''} ${isDragOver ? 'drag-over' : ''}`}
                draggable
                onDragStart={(e) => handleDragStart(e, idx)}
                onDragOver={(e) => handleDragOver(e, idx)}
                onDrop={(e) => handleDrop(e, idx)}
                onDragEnd={handleDragEnd}
                onPointerEnter={handleTabPointerEnter}
                onPointerLeave={(e) => {
                  clearRevealHoverTimer()
                  if (titleHoverTimer.current) {
                    clearTimeout(titleHoverTimer.current)
                    titleHoverTimer.current = null
                  }
                  if (!scrollIdleTimer.current) {
                    e.currentTarget
                      .querySelector('.article-tab-title')
                      ?.removeAttribute('data-overflow')
                  }
                }}
                onAuxClick={(e) => {
                  // Middle-click closes tab
                  if (e.button === 1) {
                    e.preventDefault()
                    closeTab(tab.id)
                  }
                }}
                onContextMenu={(e) => handleContextMenu(e, tab)}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  tabIndex={isActive ? 0 : -1}
                  className="article-tab-main"
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(e) => {
                    // Shift+Left/Right moves the tab, so the strip can be ordered
                    // without dragging. Enter/Space activate natively.
                    if (e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
                      e.preventDefault()
                      const target = idx + (e.key === 'ArrowLeft' ? -1 : 1)
                      if (target >= 0 && target < tabs.length) reorderTabs(idx, target)
                    }
                  }}
                >
                  <span className="article-tab-favicon">
                    <FeedFavicon icon={tab.feedIcon} title={tab.feedTitle || tab.title} size={14} />
                  </span>
                  <span className="article-tab-title">
                    <span className="article-tab-title-text">{tab.title}</span>
                  </span>
                </button>
                <Tooltip label={t.articleTabs.closeTab} placement="bottom">
                  <button
                    type="button"
                    className="article-tab-close"
                    onClick={(e) => {
                      e.stopPropagation()
                      closeTab(tab.id)
                    }}
                    aria-label={`${t.articleTabs.closeTab}: ${tab.title}`}
                  >
                    <X size={11} strokeWidth={2.4} />
                  </button>
                </Tooltip>
              </div>
            </Tooltip>
          )
        })}
      </div>

      {hasOverflow && (
        <Tooltip label={canScrollRight ? t.articleTabs.scrollRight : ''} placement="bottom">
          <button
            type="button"
            disabled={!canScrollRight}
            onClick={() => handleNavClick('right')}
            onPointerDown={() => startHoldScroll('right')}
            onPointerUp={stopHoldScroll}
            onPointerLeave={stopHoldScroll}
            onPointerCancel={stopHoldScroll}
            aria-label={t.articleTabs.scrollRight}
            className={`article-tab-bar-nav-btn ${canScrollRight ? '' : 'disabled'}`}
          >
            <ChevronRight size={13} strokeWidth={2.2} />
          </button>
        </Tooltip>
      )}

      <div className="article-tab-bar-actions">
        <Tooltip
          label={plural(pluralFamily(t.articleTabs, 'tabCountTooltip'), tabs.length, language)}
          placement="bottom"
        >
          <button
            ref={counterBtnRef}
            type="button"
            className={`article-tab-counter-btn ${showTabList ? 'active' : ''}`}
            onClick={toggleTabList}
            aria-haspopup="true"
            aria-expanded={showTabList}
            aria-label={plural(
              pluralFamily(t.articleTabs, 'tabCountTooltip'),
              tabs.length,
              language
            )}
          >
            <span className="article-tab-counter-num">{tabs.length}</span>
            <ChevronDown size={11} className="article-tab-counter-arrow" />
          </button>
        </Tooltip>
      </div>

      {showTabList && dropdownPos && (
        <div
          className="article-tabs-dropdown"
          style={{ top: dropdownPos.top, right: dropdownPos.right }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="article-tabs-dropdown-header">
            <span>{t.articleTabs.tabsListTitle}</span>
            <span style={{ fontVariantNumeric: 'tabular-nums', opacity: 0.75 }}>
              {filterQuery.trim() ? `${filteredTabs.length} / ${tabs.length}` : tabs.length}
            </span>
          </div>

          {tabs.length > 4 && (
            <div className="article-tabs-dropdown-filter">
              <div className="search-field tabs-filter-field">
                <Search size={12} aria-hidden="true" />
                <input
                  type="text"
                  autoFocus
                  data-focus-ring="none"
                  placeholder={t.articleTabs.filterTabsPlaceholder}
                  value={filterQuery}
                  onChange={(e) => setFilterQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setShowTabList(false)
                    }
                  }}
                />
                {filterQuery && (
                  <button
                    type="button"
                    className="tabs-filter-clear"
                    onClick={() => setFilterQuery('')}
                    aria-label={t.common.close}
                  >
                    <X size={11} />
                  </button>
                )}
                <span className="search-underline" aria-hidden="true" />
              </div>
            </div>
          )}

          <div className="article-tabs-dropdown-list">
            {filteredTabs.length === 0 ? (
              <div
                style={{
                  padding: '14px 8px',
                  textAlign: 'center',
                  fontSize: 11.5,
                  color: 'var(--text-muted)'
                }}
              >
                {t.articleTabs.noTabsFound}
              </div>
            ) : (
              filteredTabs.map((tab) => {
                const isActive = tab.id === activeTabId
                return (
                  <div
                    key={tab.id}
                    className={`article-tabs-dropdown-item ${isActive ? 'active' : ''}`}
                  >
                    <button
                      type="button"
                      className="article-tabs-dropdown-item-main"
                      aria-current={isActive || undefined}
                      onClick={() => {
                        setActiveTab(tab.id)
                        setShowTabList(false)
                      }}
                    >
                      <FeedFavicon
                        icon={tab.feedIcon}
                        title={tab.feedTitle || tab.title}
                        size={14}
                      />
                      <span className="article-tabs-dropdown-item-title">{tab.title}</span>
                    </button>
                    <button
                      type="button"
                      className="article-tabs-dropdown-item-close"
                      onClick={(e) => {
                        e.stopPropagation()
                        closeTab(tab.id)
                        if (tabs.length <= 1) {
                          setShowTabList(false)
                        }
                      }}
                      aria-label={`${t.articleTabs.closeTab}: ${tab.title}`}
                    >
                      <X size={11} strokeWidth={2.4} />
                    </button>
                  </div>
                )
              })
            )}
          </div>

          <div className="article-tabs-dropdown-footer">
            <button
              type="button"
              className="article-tabs-dropdown-footer-btn"
              onClick={() => {
                closeAllTabs()
                setShowTabList(false)
              }}
            >
              <XSquare size={12} />
              <span>{t.articleTabs.closeAllTabs}</span>
            </button>
          </div>
        </div>
      )}

      {ctxMenu && (
        <div
          className="ctx-menu"
          ref={ctxMenuRef}
          role="menu"
          style={{
            left: Math.max(8, Math.min(ctxMenu.x, window.innerWidth - 228)),
            top: Math.max(8, Math.min(ctxMenu.y, window.innerHeight - 260))
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className="ctx-item"
            onClick={() => {
              closeTab(ctxMenu.tab.id)
              setCtxMenu(null)
            }}
          >
            <X size={14} />
            {t.articleTabs.closeTab}
          </div>
          {tabs.length > 1 && (
            <div
              className="ctx-item"
              onClick={() => {
                closeOtherTabs(ctxMenu.tab.id)
                setCtxMenu(null)
              }}
            >
              {t.articleTabs.closeOtherTabs}
            </div>
          )}
          {tabs.findIndex((t) => t.id === ctxMenu.tab.id) < tabs.length - 1 && (
            <div
              className="ctx-item"
              onClick={() => {
                closeTabsToTheRight(ctxMenu.tab.id)
                setCtxMenu(null)
              }}
            >
              {t.articleTabs.closeTabsToTheRight}
            </div>
          )}
          <div
            className="ctx-item danger"
            onClick={() => {
              closeAllTabs()
              setCtxMenu(null)
            }}
          >
            {t.articleTabs.closeAllTabs}
          </div>
          {ctxMenu.tab.url && (
            <>
              <div className="ctx-divider" />
              <div
                className="ctx-item"
                onClick={() => {
                  navigator.clipboard.writeText(ctxMenu.tab.url!)
                  setCtxMenu(null)
                }}
              >
                <Link2 size={14} />
                {t.articleTabs.copyLink}
              </div>
              <div
                className="ctx-item"
                onClick={() => {
                  window.api.openExternal(ctxMenu.tab.url!)
                  setCtxMenu(null)
                }}
              >
                <ExternalLink size={14} />
                {t.articleTabs.openInBrowser}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
})

export default ArticleTabBar
