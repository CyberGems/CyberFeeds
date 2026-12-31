import { useEffect, useLayoutEffect, useReducer, useRef, useState, useCallback } from 'react'
import {
  X,
  ExternalLink,
  ChevronDown,
  Bell,
  BellOff,
  Clock,
  Check,
  Eye,
  Settings
} from 'lucide-react'
import type {
  NotificationDisplayMode,
  NotificationHistoryItem,
  NotificationSettings
} from '@shared/types'
import type { TranslationCatalog } from '@shared/translations'
import { getTranslations } from '@shared/translations'
import { intlLocale, isSupportedLanguage, resolveLanguage, htmlLang } from '@shared/languages'
import { getReceivedAt } from '@shared/notification-time'
import {
  DEFAULT_NOTIFICATION_DURATION_MS,
  NOTIFICATION_SCROLLBAR_W,
  normalizeNotificationWidth,
  shouldUseCompactActionButtons
} from '@shared/notification-size'
import { decodeThumbnailEntities } from '@shared/thumbnail-url'
import { applyTintVars } from '@shared/tints'
import Tooltip from '../src/components/Tooltip'

const SNOOZE_LABELS: Record<number, string> = {
  15: '15m',
  30: '30m',
  60: '1h',
  120: '2h',
  240: '4h',
  480: '8h',
  1440: '24h'
}
const AUTO_HIDE_BUFFER_MS = 500
type NotifierTheme = 'dark' | 'grayscale' | 'light'

function applyNotifierTheme(value: string | undefined, tint?: string, intensity?: number): void {
  const theme: NotifierTheme =
    value === 'grayscale' || value === 'light' || value === 'dark' ? value : 'dark'
  document.documentElement.setAttribute('data-theme', theme)
  applyTintVars(document.documentElement, tint, theme, '', intensity ?? 100)
}

function formatSnoozeLabel(minutes: number): string {
  return SNOOZE_LABELS[minutes] ?? `${minutes}m`
}

/** Relative reception time — same rules as the main article list. */
function formatReceivedAt(ts: number, t: TranslationCatalog): string {
  const d = new Date(ts)
  const now = new Date()
  const diffMs = now.getTime() - d.getTime()
  const diffH = diffMs / 3600000
  const formatTimeAgo = (val: number, str: string): string =>
    str.includes('{num}') ? str.replace('{num}', String(val)) : `${val}${str}`

  if (diffH < 1)
    return formatTimeAgo(Math.max(1, Math.round(diffMs / 60000)), t.articleList.timeAgo.mAgo)
  if (diffH < 24) return formatTimeAgo(Math.round(diffH), t.articleList.timeAgo.hAgo)
  if (diffH < 48) return t.articleList.yesterday
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function formatAbsoluteTime(ts: number, locale: string): string {
  return new Date(ts).toLocaleString(locale, {
    dateStyle: 'medium',
    timeStyle: 'short'
  })
}

function FeedIcon({ icon, feedName }: { icon?: string | null; feedName?: string }): JSX.Element {
  const [imgError, setImgError] = useState(false)
  if (icon && !imgError) {
    return (
      <img
        src={icon}
        alt=""
        style={{
          width: 15,
          height: 15,
          borderRadius: 3,
          objectFit: 'contain',
          flexShrink: 0
        }}
        onError={() => setImgError(true)}
      />
    )
  }
  return (
    <span
      style={{
        width: 15,
        height: 15,
        borderRadius: 3,
        background: 'var(--accent)',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 9,
        fontWeight: 700,
        color: 'var(--on-accent)',
        flexShrink: 0
      }}
    >
      {(feedName || 'F').charAt(0).toUpperCase()}
    </span>
  )
}

interface State {
  stack: NotificationHistoryItem[]
  settings: NotificationSettings | null
  unseenCount: number
  displayMode: NotificationDisplayMode
  batchId: number
}

type Action =
  | {
      type: 'SET_STACK'
      stack: NotificationHistoryItem[]
      settings: NotificationSettings
      unseenCount: number
      displayMode: NotificationDisplayMode
      isNewBatch?: boolean
    }
  | { type: 'DISMISS'; id: string }
  | { type: 'MUTE_FEED'; feedId: string }
  | { type: 'CLEAR' }

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'SET_STACK': {
      const isNewBatch = action.isNewBatch ?? state.stack.length === 0
      return {
        stack: action.stack,
        settings: action.settings,
        unseenCount: action.unseenCount,
        displayMode: action.displayMode,
        batchId: isNewBatch ? state.batchId + 1 : state.batchId
      }
    }
    case 'DISMISS':
      return {
        ...state,
        stack: state.stack.filter((n) => n.id !== action.id),
        unseenCount: Math.max(0, state.unseenCount - 1)
      }
    case 'MUTE_FEED': {
      const removedCount = state.stack.filter((n) => n.feedId === action.feedId).length
      return {
        ...state,
        stack: state.stack.filter((n) => n.feedId !== action.feedId),
        unseenCount: Math.max(0, state.unseenCount - removedCount)
      }
    }
    case 'CLEAR':
      return { ...state, stack: [] }
    default:
      return state
  }
}

export default function NotifierApp(): JSX.Element {
  const [state, dispatch] = useReducer(reducer, {
    stack: [],
    settings: null,
    unseenCount: 0,
    displayMode: 'automatic',
    batchId: 0
  })
  const [lang, setLang] = useState(resolveLanguage(undefined))
  const scrollRef = useRef<HTMLDivElement>(null)
  const isProgrammaticScroll = useRef(false)

  useEffect(() => {
    let receivedThemeUpdate = false
    const unsubscribe = window.api.onNotifierTheme((theme, tint, colorIntensity) => {
      receivedThemeUpdate = true
      applyNotifierTheme(theme, tint, colorIntensity)
    })
    void window.api
      .getSettings()
      .then((settings: { theme?: string; tint?: string; colorIntensity?: number }) => {
        if (!receivedThemeUpdate) {
          applyNotifierTheme(settings.theme, settings.tint, settings.colorIntensity)
        }
      })
      .catch(() => {
        applyNotifierTheme(undefined)
      })
    return unsubscribe
  }, [])
  const stackLengthRef = useRef(0)
  const [belowCount, setBelowCount] = useState(0)
  const [scrollbarW, setScrollbarW] = useState(0)
  const [hasScrolled, setHasScrolled] = useState(false)

  useEffect(() => {
    stackLengthRef.current = state.stack.length
  }, [state.stack.length])
  const rafRef = useRef<number | undefined>(undefined)
  const hoverOffTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isHovering = useRef(false)
  // Bumped on every pause and resume request so a stale async cursor check
  // cannot resume the countdown after a newer interaction re-paused it.
  const hoverSeqRef = useRef(0)
  const initialCursorPos = useRef<{ x: number; y: number } | null>(null)
  const countdownTimer = useRef<ReturnType<typeof setInterval> | null>(null)
  const countdownEnd = useRef<number | null>(null)
  const [countdownSeconds, setCountdownSeconds] = useState(0)
  const [historyHovered, setHistoryHovered] = useState(false)
  const [isHovered, setIsHovered] = useState(false)

  const t = getTranslations(lang)

  // The card renders a catalog chosen at runtime, so the document language has
  // to follow it or the notification is announced with English phonetics.
  useLayoutEffect(() => {
    document.documentElement.lang = htmlLang(lang)
  }, [lang])

  const stopCountdown = useCallback(() => {
    if (countdownTimer.current) {
      clearInterval(countdownTimer.current)
      countdownTimer.current = null
    }
    countdownEnd.current = null
  }, [])

  const startCountdown = useCallback(
    (durationMs: number) => {
      stopCountdown()
      const end = Date.now() + Math.max(0, durationMs)
      countdownEnd.current = end
      const nominalSecs = Math.max(1, Math.round((state.settings?.duration ?? durationMs) / 1000))
      setCountdownSeconds(nominalSecs)

      countdownTimer.current = setInterval(() => {
        if (!countdownEnd.current) return
        const remaining = countdownEnd.current - Date.now()
        if (remaining <= 0) {
          stopCountdown()
          setCountdownSeconds(0)
          dispatch({ type: 'CLEAR' })
          window.api.clearAllNotifications()
        } else {
          const secs = Math.max(
            1,
            Math.min(nominalSecs, Math.ceil((remaining - AUTO_HIDE_BUFFER_MS) / 1000))
          )
          setCountdownSeconds(secs)
        }
      }, 250)
    },
    [stopCountdown, state.settings?.duration]
  )

  const pauseTimer = useCallback(() => {
    if (hoverOffTimer.current) {
      clearTimeout(hoverOffTimer.current)
      hoverOffTimer.current = null
    }
    hoverSeqRef.current += 1
    isHovering.current = true
    setIsHovered(true)
    stopCountdown()
    const nominalSecs = Math.max(
      1,
      Math.round((Number(state.settings?.duration) || DEFAULT_NOTIFICATION_DURATION_MS) / 1000)
    )
    setCountdownSeconds(nominalSecs)
    window.api.setHover(true)
  }, [stopCountdown, state.settings?.duration])

  const resumeTimer = useCallback(() => {
    isHovering.current = false
    setIsHovered(false)
    window.api.setHover(false)
    if (state.stack.length > 0 && state.settings) {
      startCountdown(state.settings.duration + AUTO_HIDE_BUFFER_MS)
    }
  }, [startCountdown, state.stack.length, state.settings])

  /**
   * Resume the auto-hide countdown only after confirming the OS cursor is
   * really outside the window bounds. Dismissing a card (fade + window resize)
   * and focus changes can emit spurious mouseleave/blur events while the
   * cursor is still over the popup, and a fresh mouseenter then re-arms the
   * 4px movement threshold, leaving the countdown running under a stationary
   * cursor. Once the user interacted with the popup it must stay until the
   * cursor genuinely leaves its area.
   */
  const requestResume = useCallback((): void => {
    if (!isHovering.current) return
    const seq = ++hoverSeqRef.current
    void window.api
      .isCursorOverNotifierWindow?.()
      .then((over) => {
        if (seq !== hoverSeqRef.current) return
        if (!over && isHovering.current) resumeTimer()
      })
      .catch(() => {})
  }, [resumeTimer])

  const handleMouseEnter = (e: React.MouseEvent): void => {
    if (state.settings?.alwaysPauseOnHover) {
      pauseTimer()
      return
    }
    initialCursorPos.current = { x: e.screenX, y: e.screenY }
  }

  const handleMouseMove = (e: React.MouseEvent): void => {
    if (isHovering.current) return

    if (state.settings?.alwaysPauseOnHover) {
      pauseTimer()
      return
    }

    if (!initialCursorPos.current) {
      initialCursorPos.current = { x: e.screenX, y: e.screenY }
      return
    }

    const dx = Math.abs(e.screenX - initialCursorPos.current.x)
    const dy = Math.abs(e.screenY - initialCursorPos.current.y)
    // Require intentional movement (at least 4px) to pause countdown
    if (dx >= 4 || dy >= 4) {
      pauseTimer()
    }
  }

  const resetScrollTop = useCallback(() => {
    if (scrollRef.current) {
      isProgrammaticScroll.current = true
      scrollRef.current.scrollTop = 0
      setHasScrolled(false)
      requestAnimationFrame(() => {
        isProgrammaticScroll.current = false
      })
    }
  }, [])

  const handleMouseDown = (): void => {
    if (!isHovering.current) {
      pauseTimer()
    }
  }

  const handleWheel = (): void => {
    if (!isHovering.current) {
      pauseTimer()
    }
  }

  const handleKeyDown = (): void => {
    if (!isHovering.current) {
      pauseTimer()
    }
  }

  const handleMouseLeave = (): void => {
    initialCursorPos.current = null
    requestResume()
  }

  const [confirmMuteFeedId, setConfirmMuteFeedId] = useState<string | null>(null)
  const confirmMuteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const handleMuteClick = (feedId: string): void => {
    if (confirmMuteFeedId !== feedId) {
      if (confirmMuteTimerRef.current) clearTimeout(confirmMuteTimerRef.current)
      setConfirmMuteFeedId(feedId)
      confirmMuteTimerRef.current = setTimeout(() => {
        setConfirmMuteFeedId(null)
      }, 3500)
    } else {
      if (confirmMuteTimerRef.current) clearTimeout(confirmMuteTimerRef.current)
      setConfirmMuteFeedId(null)
      dispatch({ type: 'MUTE_FEED', feedId })
      window.api.muteFeedNotifications(feedId)
    }
  }

  // Clean up on unmount
  useEffect(() => {
    return () => {
      if (hoverOffTimer.current) clearTimeout(hoverOffTimer.current)
      if (confirmMuteTimerRef.current) clearTimeout(confirmMuteTimerRef.current)
      stopCountdown()
    }
  }, [stopCountdown])

  useEffect(() => {
    const unsub = window.api.onNotifierStack(
      (
        stack: object[],
        settingsPayload: object,
        language?: string,
        unseenCount?: number,
        resolvedDisplayMode?: string,
        theme?: string,
        tint?: string,
        colorIntensity?: number
      ) => {
        applyNotifierTheme(theme, tint, colorIntensity)
        const payloadSettings = settingsPayload as NotificationSettings
        const displayMode: NotificationDisplayMode =
          resolvedDisplayMode === 'compact' || resolvedDisplayMode === 'detailed'
            ? resolvedDisplayMode
            : payloadSettings.displayMode === 'compact' ||
                payloadSettings.displayMode === 'detailed'
              ? payloadSettings.displayMode
              : 'detailed'
        const isNewBatch = stackLengthRef.current === 0
        dispatch({
          type: 'SET_STACK',
          stack: stack as NotificationHistoryItem[],
          settings: payloadSettings,
          unseenCount: Number(unseenCount) || 0,
          displayMode,
          isNewBatch
        })
        if (isNewBatch) {
          resetScrollTop()
        }
        initialCursorPos.current = null
        if (!isHovering.current) {
          const duration =
            Number((settingsPayload as NotificationSettings)?.duration) ||
            DEFAULT_NOTIFICATION_DURATION_MS
          startCountdown(duration + AUTO_HIDE_BUFFER_MS)
        }
        if (isSupportedLanguage(language)) setLang(resolveLanguage(language))
      }
    )
    return unsub
  }, [resetScrollTop, startCountdown])

  // Reset scroll to top on every new notification batch before and after layout paint
  useLayoutEffect(() => {
    if (state.batchId > 0) {
      resetScrollTop()
    }
  }, [resetScrollTop, state.batchId])

  useEffect(() => {
    if (state.batchId <= 0) return undefined
    resetScrollTop()
    const raf = requestAnimationFrame(() => {
      resetScrollTop()
    })
    return () => cancelAnimationFrame(raf)
  }, [resetScrollTop, state.batchId])

  // Listen for explicit clear signal from the main process
  useEffect(() => {
    const unsubClear = window.api.onNotifierClear?.(() => {
      dispatch({ type: 'CLEAR' })
      stopCountdown()
      isHovering.current = false
      setIsHovered(false)
      initialCursorPos.current = null
      resetScrollTop()
    })
    return unsubClear
  }, [resetScrollTop, stopCountdown])

  // When the popup window is hidden (auto-hide, dismiss-all, snooze, open-in-app,
  // open-history, ...) the main process clears its displayStack but never sends
  // an empty stack here (pushToWindow() early-returns on empty). The renderer
  // would otherwise keep the previous batch painted and briefly flash it again
  // the next time the window is shown, before the new stack arrives. Reset our
  // local stack as soon as the window becomes hidden and ensure main process state aligns.
  useEffect(() => {
    const handleVisibility = (): void => {
      if (document.visibilityState === 'hidden') {
        dispatch({ type: 'CLEAR' })
        stopCountdown()
        isHovering.current = false
        setIsHovered(false)
        initialCursorPos.current = null
        resetScrollTop()
        window.api.clearAllNotifications()
      }
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => document.removeEventListener('visibilitychange', handleVisibility)
  }, [resetScrollTop, stopCountdown])

  // Safety: resume countdown only when the cursor truly left the window bounds.
  // A focus change (blur) alone must never close the popup under the cursor,
  // e.g. when a card click opens the article in the app or an external browser.
  useEffect(() => {
    const handleWindowBlur = (): void => {
      requestResume()
    }
    const handleDocMouseLeave = (e: MouseEvent): void => {
      if (!e.relatedTarget) requestResume()
    }
    window.addEventListener('blur', handleWindowBlur)
    document.addEventListener('mouseleave', handleDocMouseLeave)
    return () => {
      window.removeEventListener('blur', handleWindowBlur)
      document.removeEventListener('mouseleave', handleDocMouseLeave)
    }
  }, [requestResume])

  // While paused, periodically re-verify that the cursor is still over the
  // popup. Dismissing a card can shrink the window away from a stationary
  // cursor without any mouse event firing, which would otherwise leave the
  // countdown paused forever even after the user moves the cursor elsewhere.
  useEffect(() => {
    if (!isHovered) return undefined
    const id = setInterval(() => {
      if (!isHovering.current) return
      const seq = hoverSeqRef.current
      void window.api
        .isCursorOverNotifierWindow?.()
        .then((over) => {
          if (seq !== hoverSeqRef.current) return
          if (!over && isHovering.current) resumeTimer()
        })
        .catch(() => {})
    }, 1000)
    return () => clearInterval(id)
  }, [isHovered, resumeTimer])

  const computeBelowCount = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    const cards = el.querySelectorAll<HTMLElement>('.notif-card:not(.dismissing)')
    if (cards.length === 0) {
      setBelowCount(0)
      return
    }
    const clientH = el.clientHeight
    if (clientH === 0) {
      const maxStack = Math.max(1, Number(state.settings?.maxStack) || 2)
      setBelowCount(Math.max(0, state.stack.length - maxStack))
      return
    }
    // If all cards fit in viewport without scroll, or user is scrolled to bottom:
    const atBottom = el.scrollHeight - el.scrollTop - clientH < 10
    const noScrollNeeded = el.scrollHeight <= clientH + 10
    if (atBottom || noScrollNeeded) {
      setBelowCount(0)
      return
    }
    const bottom = el.scrollTop + clientH
    let lastVisibleIndex = -1
    cards.forEach((card, idx) => {
      if (card.offsetTop + 20 < bottom) {
        lastVisibleIndex = Math.max(lastVisibleIndex, idx)
      }
    })
    const remaining = lastVisibleIndex < 0 ? 0 : Math.max(0, cards.length - (lastVisibleIndex + 1))
    setBelowCount(remaining)
  }, [state.settings?.maxStack, state.stack.length])

  const handleScroll = useCallback(() => {
    if (!isProgrammaticScroll.current && !isHovering.current) {
      pauseTimer()
    }
    const el = scrollRef.current
    if (el) {
      const scrolled = el.scrollTop > 2
      setHasScrolled((prev) => (prev !== scrolled ? scrolled : prev))
      const sw = el.offsetWidth - el.clientWidth
      setScrollbarW((prev) => (prev !== sw ? sw : prev))
    }
    if (rafRef.current != null) return
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = undefined
      computeBelowCount()
    })
  }, [computeBelowCount, pauseTimer])

  const scrollToBottom = useCallback(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [])

  const measureAndResize = useCallback(() => {
    const el = scrollRef.current
    if (!el || state.stack.length === 0) return
    const maxStack = Math.max(1, Number(state.settings?.maxStack) || 2)
    const cards = el.querySelectorAll<HTMLElement>('.notif-card:not(.dismissing)')
    if (cards.length === 0) return
    let cardsH = 0
    const count = Math.min(cards.length, maxStack)
    for (let i = 0; i < count; i++) {
      cardsH += cards[i].offsetHeight + (i > 0 ? 6 : 0)
    }
    const hasMore = state.stack.length > maxStack
    const peekH = hasMore ? 44 : 0
    // 16px root padding + 34px topbar + 4px scrollRef paddingTop + 8px bottom safety + peekH
    const totalH = cardsH + 16 + 34 + 4 + 8 + peekH
    window.api.resizeNotifier?.(totalH)
  }, [state.stack, state.settings?.maxStack])

  // Keep the top bar gutter aligned with the cards' right edge, track belowCount, and size window.
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    setScrollbarW(el.offsetWidth - el.clientWidth)
    computeBelowCount()
    measureAndResize()
    const timer1 = requestAnimationFrame(() => {
      computeBelowCount()
      measureAndResize()
    })
    const timer2 = setTimeout(() => {
      computeBelowCount()
      measureAndResize()
    }, 60)
    const timer3 = setTimeout(() => {
      computeBelowCount()
      measureAndResize()
    }, 200)
    return () => {
      cancelAnimationFrame(timer1)
      clearTimeout(timer2)
      clearTimeout(timer3)
    }
  }, [
    state.stack,
    state.settings?.maxStack,
    state.settings?.popupScale,
    state.settings?.popupWidth,
    state.displayMode,
    computeBelowCount,
    measureAndResize
  ])

  const [dismissingIds, setDismissingIds] = useState<Set<string>>(() => new Set())

  const handleDismiss = useCallback(
    (id: string, onAfterDismiss?: () => void): void => {
      setDismissingIds((prev) => {
        if (prev.has(id)) return prev
        const next = new Set(prev)
        next.add(id)
        return next
      })

      setTimeout(() => {
        dispatch({ type: 'DISMISS', id })
        setDismissingIds((prev) => {
          const next = new Set(prev)
          next.delete(id)
          return next
        })
        if (state.stack.length <= 1) {
          hoverSeqRef.current += 1
          isHovering.current = false
          setIsHovered(false)
          stopCountdown()
          window.api.setHover(false)
          initialCursorPos.current = null
        }
        window.api.dismissNotification(id)
        onAfterDismiss?.()
      }, 200)
    },
    [state.stack.length, stopCountdown]
  )

  const handleViewInApp = (item: NotificationHistoryItem): void => {
    if (item.feedId) {
      window.api.openInApp(item.feedId, item.articleId || '')
    }
    handleDismiss(item.id)
  }

  const handleOpenInBrowser = (item: NotificationHistoryItem): void => {
    if (item.link) {
      window.api.openExternal(item.link)
    }
    handleDismiss(item.id)
  }

  const handleOpen = (item: NotificationHistoryItem): void => {
    if (state.settings?.openBehavior === 'browser') {
      handleOpenInBrowser(item)
    } else {
      handleViewInApp(item)
    }
  }

  if (state.stack.length === 0) return <div style={{ pointerEvents: 'none' }} />

  const showMoreIndicator = belowCount > 0
  const snoozeMinutes = state.settings?.snoozeMinutes ?? 30
  const snoozeLabel = formatSnoozeLabel(snoozeMinutes)
  const snoozeText = t.notifier.snooze.replace('{time}', snoozeLabel)
  const snoozeTooltip = t.notifier.snoozeTooltip.replace('{time}', snoozeLabel)
  const cardOpenTooltip =
    state.settings?.openBehavior === 'browser' ? t.notifier.openTooltip : t.notifier.viewTooltip
  const isCompact = state.displayMode === 'compact'
  const configuredWidth = normalizeNotificationWidth(state.settings?.popupWidth)
  const effectiveLogicalWidth =
    typeof window !== 'undefined' && window.innerWidth > 0
      ? Math.min(configuredWidth, Math.max(0, window.innerWidth - NOTIFICATION_SCROLLBAR_W))
      : configuredWidth
  const compactActionButtons = shouldUseCompactActionButtons({
    displayMode: state.displayMode,
    effectiveLogicalWidth,
    labels: {
      markRead: t.notifier.markRead,
      mute: t.notifier.mute,
      view: t.notifier.view,
      open: t.notifier.open
    }
  })
  const historyLimit = Number(state.settings?.historyLimit) || 0
  const isLimitReached = historyLimit > 0 && state.unseenCount >= historyLimit
  const historyTooltip = isLimitReached
    ? `${t.notifier.historyTooltip} (${t.topBar.limitReached})`
    : t.notifier.historyTooltip

  return (
    <div
      className="notifier-root"
      onMouseEnter={handleMouseEnter}
      onMouseMove={handleMouseMove}
      onMouseDown={handleMouseDown}
      onMouseLeave={handleMouseLeave}
      onWheel={handleWheel}
      onKeyDown={handleKeyDown}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: 'transparent',
        pointerEvents: state.stack.length > 0 ? 'auto' : 'none'
      }}
    >
      {/* Clear & See History — fixed at top, always accessible */}
      {state.stack.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 4,
            paddingLeft: 4,
            paddingRight: Math.max(scrollbarW, 16) + 4,
            paddingBottom: 4,
            flexShrink: 0
          }}
        >
          <Tooltip label={historyTooltip} placement="bottom">
            <button
              className="clear-all-btn"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                minWidth: 0,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                backgroundColor: historyHovered ? 'var(--accent)' : 'var(--bg-1)',
                borderColor: isLimitReached
                  ? 'var(--red)'
                  : historyHovered
                    ? 'var(--accent)'
                    : 'var(--border)',
                color: historyHovered ? 'var(--on-accent)' : 'var(--text-primary)'
              }}
              onMouseEnter={() => setHistoryHovered(true)}
              onMouseLeave={() => setHistoryHovered(false)}
              onClick={(e) => {
                e.stopPropagation()
                window.api.openHistoryInApp()
              }}
            >
              <Bell
                size={12}
                style={{
                  flexShrink: 0,
                  color: isLimitReached && !historyHovered ? 'var(--red)' : undefined
                }}
              />
              {t.notifier.history}
              {state.unseenCount > 0 && (
                <span
                  style={{
                    fontWeight: 700,
                    color: historyHovered
                      ? 'var(--on-accent)'
                      : isLimitReached
                        ? 'var(--red)'
                        : 'var(--accent)'
                  }}
                >
                  {state.unseenCount}
                </span>
              )}
            </button>
          </Tooltip>
          <Tooltip label={snoozeTooltip} placement="bottom">
            <button
              className="clear-all-btn"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                minWidth: 0,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }}
              onClick={(e) => {
                e.stopPropagation()
                window.api.snoozeNotifications(snoozeMinutes)
              }}
            >
              <Clock size={12} style={{ flexShrink: 0 }} />
              {snoozeText}
            </button>
          </Tooltip>

          {/* Right: Settings button + Separator + Countdown / Close button */}
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Tooltip label={t.notifier.settingsTooltip} placement="bottom">
              <button
                className="clear-all-btn"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '6px 8px'
                }}
                onClick={(e) => {
                  e.stopPropagation()
                  window.api.openSettingsInApp('notifications')
                }}
              >
                <Settings size={12} style={{ flexShrink: 0 }} />
              </button>
            </Tooltip>

            <div
              style={{
                width: 1,
                height: 14,
                backgroundColor: 'var(--border, #30363d)',
                opacity: 0.6
              }}
            />

            <Tooltip
              label={state.stack.length > 1 ? t.notifier.closeAllTooltip : t.notifier.closeTooltip}
              placement="bottom"
            >
              <button
                className="clear-all-btn"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                onClick={(e) => {
                  e.stopPropagation()
                  isHovering.current = false
                  setIsHovered(false)
                  stopCountdown()
                  window.api.setHover(false)
                  initialCursorPos.current = null
                  window.api.clearAllNotifications()
                }}
              >
                <span
                  className={`notif-countdown-num ${isHovered && countdownSeconds > 0 ? 'breathing' : ''}`}
                  style={{
                    minWidth: 12,
                    textAlign: 'center',
                    fontVariantNumeric: 'tabular-nums',
                    color: !isHovered && countdownSeconds > 0 ? 'var(--red)' : undefined,
                    fontWeight: !isHovered && countdownSeconds > 0 ? 600 : undefined
                  }}
                >
                  {countdownSeconds}
                </span>
                <X size={12} style={{ flexShrink: 0 }} />
              </button>
            </Tooltip>
          </div>
        </div>
      )}

      {/* Scrollable notification list area with top & bottom fades */}
      <div
        style={{
          position: 'relative',
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        {/* Top fade overlay when scrolled - excludes scrollbar area */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: scrollbarW > 0 ? scrollbarW : 16,
            height: 38,
            background:
              'linear-gradient(to bottom, color-mix(in srgb, var(--bg-0) 96%, transparent) 0%, color-mix(in srgb, var(--bg-0) 80%, transparent) 45%, color-mix(in srgb, var(--bg-0) 25%, transparent) 80%, transparent 100%)',
            pointerEvents: 'none',
            zIndex: 10,
            opacity: hasScrolled ? 1 : 0,
            transition: 'opacity 0.2s ease',
            borderRadius: '6px 6px 0 0'
          }}
        />

        {/* Scrollable notification list */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          onWheel={handleWheel}
          className="notif-scroll-area"
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            paddingTop: 4,
            // Keep card right edge aligned whether or not the scrollbar is visible.
            // Never 0: flush against the scrollport edge, the card's right
            // border gets snapped/clipped away at notification zoom levels.
            paddingRight: scrollbarW > 0 ? 4 : 16
          }}
        >
          {state.stack.map((item) => (
            <div
              key={item.id}
              data-notif-item="true"
              className={`notif-card ${isCompact ? 'is-compact' : ''} ${dismissingIds.has(item.id) ? 'dismissing' : ''}`}
              role="button"
              tabIndex={0}
              onClick={() => handleOpen(item)}
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget) return
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  handleOpen(item)
                }
              }}
            >
              {!isCompact && item.thumbnail && state.settings?.showThumbnails && (
                <div className="notif-thumbnail">
                  <img
                    src={decodeThumbnailEntities(item.thumbnail)}
                    alt=""
                    loading="lazy"
                    onError={(e) => {
                      ;(e.target as HTMLImageElement).parentElement!.style.display = 'none'
                    }}
                  />
                </div>
              )}
              <div className="notif-header">
                <FeedIcon icon={item.icon} feedName={item.feedName} />
                <div style={{ flex: 1, minWidth: 0, display: 'inline-flex' }}>
                  <span className="notif-feed" style={{ flex: '0 1 auto' }}>
                    {item.feedName}
                  </span>
                </div>
                <Tooltip label={t.notifier.dismissTooltip} placement="bottom">
                  <button
                    type="button"
                    className="notif-close"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleDismiss(item.id)
                    }}
                  >
                    <X size={12} />
                  </button>
                </Tooltip>
              </div>
              <Tooltip label={cardOpenTooltip} placement="bottom">
                <div className="notif-content-wrap">
                  <div className="notif-title-row">
                    <div className="notif-title">{item.title}</div>
                  </div>
                  {!isCompact && item.body && <div className="notif-body">{item.body}</div>}
                </div>
              </Tooltip>
              <div className="notif-actions" onClick={(e) => e.stopPropagation()}>
                <Tooltip label={t.notifier.markReadTooltip} placement="bottom">
                  <button
                    type="button"
                    className={`notif-btn${compactActionButtons ? ' notif-btn-compact' : ''}`}
                    aria-label={t.notifier.markRead}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    onClick={() => {
                      window.api.markNotificationRead(item.articleId || '')
                      handleDismiss(item.id)
                    }}
                  >
                    <Check size={11} />
                    <span className="notif-action-label">{t.notifier.markRead}</span>
                  </button>
                </Tooltip>
                {item.feedId && (
                  <Tooltip
                    label={
                      confirmMuteFeedId === item.feedId
                        ? t.notifier.confirmMuteTooltip
                        : t.notifier.muteTooltip
                    }
                    placement="bottom"
                  >
                    <button
                      type="button"
                      className={`notif-btn${compactActionButtons ? ' notif-btn-compact' : ''}`}
                      aria-label={
                        confirmMuteFeedId === item.feedId ? t.notifier.confirmMute : t.notifier.mute
                      }
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        ...(confirmMuteFeedId === item.feedId
                          ? {
                              borderColor: 'var(--star)',
                              color: 'var(--star)',
                              background: 'var(--star-subtle)',
                              fontWeight: 600
                            }
                          : {})
                      }}
                      onClick={() => handleMuteClick(item.feedId!)}
                    >
                      <BellOff size={11} />
                      <span className="notif-action-label">
                        {confirmMuteFeedId === item.feedId
                          ? t.notifier.confirmMute
                          : t.notifier.mute}
                      </span>
                    </button>
                  </Tooltip>
                )}
                {item.feedId && (
                  <Tooltip label={t.notifier.viewTooltip} placement="bottom">
                    <button
                      type="button"
                      className={`notif-btn${compactActionButtons ? ' notif-btn-compact' : ''}`}
                      aria-label={t.notifier.view}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      onClick={() => handleViewInApp(item)}
                    >
                      <Eye size={11} />
                      <span className="notif-action-label">{t.notifier.view}</span>
                    </button>
                  </Tooltip>
                )}
                {item.link && (
                  <Tooltip label={t.notifier.openTooltip} placement="bottom">
                    <button
                      type="button"
                      className={`notif-btn${compactActionButtons ? ' notif-btn-compact' : ''}`}
                      aria-label={t.notifier.open}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      onClick={() => handleOpenInBrowser(item)}
                    >
                      <ExternalLink size={11} />
                      <span className="notif-action-label">{t.notifier.open}</span>
                    </button>
                  </Tooltip>
                )}
                <Tooltip
                  label={t.notifier.receivedAt.replace(
                    '{time}',
                    formatAbsoluteTime(getReceivedAt(item), intlLocale(lang))
                  )}
                  placement="bottom"
                >
                  <span className="notif-time">{formatReceivedAt(getReceivedAt(item), t)}</span>
                </Tooltip>
              </div>
            </div>
          ))}
        </div>
        {/* "More" floating indicator with gradient fade over the peek area - excludes scrollbar area */}
        {showMoreIndicator && (
          <div
            style={{
              position: 'absolute',
              bottom: 0,
              left: 0,
              right: scrollbarW > 0 ? scrollbarW : 16,
              height: 48,
              background:
                'linear-gradient(to top, color-mix(in srgb, var(--bg-0) 96%, transparent) 0%, color-mix(in srgb, var(--bg-0) 80%, transparent) 45%, color-mix(in srgb, var(--bg-0) 25%, transparent) 80%, transparent 100%)',
              pointerEvents: 'none',
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'center',
              paddingBottom: 4,
              borderRadius: '0 0 8px 8px',
              zIndex: 10
            }}
          >
            <Tooltip label={t.notifier.moreTooltip} placement="top">
              <div
                onClick={scrollToBottom}
                style={{
                  pointerEvents: 'auto',
                  background: 'var(--accent)',
                  color: 'var(--on-accent)',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  borderRadius: 12,
                  padding: '3px 12px',
                  fontSize: 10,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  boxShadow: 'var(--shadow-sm)',
                  transition: 'opacity 0.2s ease, transform 0.15s ease'
                }}
              >
                <ChevronDown size={11} strokeWidth={2.5} />
                {belowCount} {t.notifier.more}
              </div>
            </Tooltip>
          </div>
        )}
      </div>
    </div>
  )
}
