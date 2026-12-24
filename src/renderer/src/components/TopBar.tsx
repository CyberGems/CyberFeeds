import {
  memo,
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useMemo,
  useCallback,
  type ReactNode
} from 'react'
import { BrandIcon, BrandWordmark } from './BrandMark'
import {
  Inbox,
  Bell,
  Settings,
  Minus,
  Maximize2,
  Minimize2,
  X,
  LayoutTemplate,
  MoreHorizontal,
  ArrowDown,
  Heart,
  RefreshCw,
  Pause,
  Play,
  Stethoscope,
  Book,
  Bug,
  ClipboardCopy,
  HelpCircle,
  Star,
  ChevronRight,
  Keyboard,
  Tag,
  Gem,
  Info,
  Pin,
  Power,
  Sun,
  Moon,
  Coffee,
  Sparkles,
  CheckCircle2,
  Rss,
  Calendar,
  type LucideIcon
} from 'lucide-react'
import { useUIStore } from '../store/ui.store'
import { useSettingsStore } from '../store/settings.store'
import { useFeedsStore } from '../store/feeds.store'
import { useTranslation } from '../hooks/useTranslation'
import Tooltip from './Tooltip'
import { getEffectiveUserName, getGreetingText, formatWelcomeDate } from '@shared/welcome'
import { plural, pluralFamily } from '@shared/plural'
import { useTimeOfDay } from '../hooks/useTimeOfDay'

const DONATE_URL = 'https://github.com/CyberGems/CyberFeeds#%EF%B8%8F-donate'
const WIKI_URL = 'https://github.com/CyberGems/CyberFeeds/wiki'
const FAQ_URL = 'https://github.com/CyberGems/CyberFeeds/wiki/FAQ'
const CHANGELOG_URL = 'https://github.com/CyberGems/CyberFeeds/blob/main/CHANGELOG.md'
const ISSUES_URL = 'https://github.com/CyberGems/CyberFeeds/issues'
const HOMEPAGE_URL = 'https://cybergems.org'

interface TopBarProps {
  updateVersion?: string | null
  onShowUpdate?: () => void
}

function withShortcut(label: string, shortcut?: string): ReactNode {
  return (
    <>
      <span>{label}</span>
      {shortcut && <kbd className="tooltip-shortcut">{shortcut}</kbd>}
    </>
  )
}

const TopBar = memo(function TopBar({ updateVersion, onShowUpdate }: TopBarProps): JSX.Element {
  const {
    openPanel,
    setLayout,
    layout,
    unseenNotificationsCount,
    detectedUserName,
    setTopbarMenuOpen
  } = useUIStore()
  const { settings, update, togglePolling } = useSettingsStore()
  const { t, locale, language } = useTranslation()
  const isFetching = useUIStore((s) => s.isFetching)
  const { unreadCounts, feeds } = useFeedsStore()
  const [maximized, setMaximized] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [helpMenuOpen, setHelpMenuOpen] = useState(false)
  useEffect(() => {
    if (!menuOpen) setHelpMenuOpen(false)
  }, [menuOpen])
  const [menuKeyboardIndex, setMenuKeyboardIndex] = useState<number | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const winControlsRef = useRef<HTMLDivElement>(null)

  // Minimizing keeps the last hovered window button painted until the next
  // pointermove inside the restored window. Mark controls inactive on blur
  // (CSS suppresses their hover) and clear the mark on the next move.
  useEffect(() => {
    const controls = winControlsRef.current
    if (!controls) return
    const onBlur = (): void => controls.classList.add('is-inactive')
    const onPointerMove = (): void => controls.classList.remove('is-inactive')
    window.addEventListener('blur', onBlur)
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    return () => {
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('pointermove', onPointerMove)
    }
  }, [])

  const totalFeeds = feeds.length
  const totalUnread = useMemo(
    () =>
      Object.entries(unreadCounts)
        .filter(([k]) => k !== 'starred' && k !== 'all')
        .reduce((sum, [, count]) => sum + count, 0),
    [unreadCounts]
  )

  const { timeOfDay, now } = useTimeOfDay()
  const effectiveName = useMemo(
    () => getEffectiveUserName(settings.userName, detectedUserName),
    [settings.userName, detectedUserName]
  )
  const greeting = useMemo(
    () => getGreetingText(timeOfDay, effectiveName, t.welcome),
    [timeOfDay, effectiveName, t.welcome]
  )

  const TimeIcon = useMemo(() => {
    if (timeOfDay === 'morning') return Coffee
    if (timeOfDay === 'afternoon') return Sun
    return Moon
  }, [timeOfDay])

  const formattedDate = useMemo(() => formatWelcomeDate(now, locale), [now, locale])

  const tickerItems = useMemo(() => {
    const items: Array<{ id: string; icon: LucideIcon; iconClass: string; text: string }> = [
      {
        id: 'greeting',
        icon: TimeIcon,
        iconClass: timeOfDay,
        text: greeting
      }
    ]

    if (totalUnread > 0) {
      const formatted = new Intl.NumberFormat(locale).format(totalUnread)
      items.push({
        id: 'unread',
        icon: Sparkles,
        iconClass: 'unread',
        text: `${formatted} ${plural(pluralFamily(t.welcome, 'unreadArticleLabel'), totalUnread, language)}`
      })
    } else {
      items.push({
        id: 'caught-up',
        icon: CheckCircle2,
        iconClass: 'caught-up',
        text: t.welcome.allCaughtUp
      })
    }

    if (isFetching) {
      items.push({
        id: 'syncing',
        icon: RefreshCw,
        iconClass: 'refreshing',
        text: t.topBar.syncingFeeds
      })
    } else if (totalFeeds > 0) {
      items.push({
        id: 'feeds',
        icon: Rss,
        iconClass: 'rss',
        text: plural(pluralFamily(t.welcome, 'activeFeeds'), totalFeeds, language)
      })
    }

    items.push({
      id: 'date',
      icon: Calendar,
      iconClass: 'date',
      text: formattedDate
    })

    return items
  }, [
    TimeIcon,
    timeOfDay,
    greeting,
    totalUnread,
    totalFeeds,
    isFetching,
    t,
    formattedDate,
    locale,
    language
  ])

  const [tickerIndex, setTickerIndex] = useState(0)
  const [isTickerHovered, setIsTickerHovered] = useState(false)
  const [isFading, setIsFading] = useState(false)

  const safeIndex = tickerIndex % Math.max(1, tickerItems.length)
  const currentItem = tickerItems[safeIndex] || tickerItems[0]

  const cycleNextTicker = useCallback(() => {
    setIsFading(true)
    setTimeout(() => {
      setTickerIndex((prev) => (prev + 1) % tickerItems.length)
      setIsFading(false)
    }, 200)
  }, [tickerItems.length])

  useEffect(() => {
    if (isTickerHovered || tickerItems.length <= 1) return
    const interval = setInterval(cycleNextTicker, 16000)
    return () => clearInterval(interval)
  }, [isTickerHovered, tickerItems.length, cycleNextTicker])

  const historyLimit = settings.notifications?.historyLimit ?? 1000
  const isHistoryLimitReached = historyLimit > 0 && unseenNotificationsCount >= historyLimit
  const notificationTooltip = isHistoryLimitReached
    ? `${t.topBar.notificationHistory} (${t.topBar.limitReached})`
    : t.topBar.notificationHistory

  const getMenuItems = useCallback(() => {
    return Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('.topbar-menu-item') ?? []
    )
  }, [])

  const focusMenuItem = useCallback(
    (index: number): boolean => {
      const items = getMenuItems()
      if (items.length === 0) return false

      const nextIndex = (index + items.length) % items.length
      setMenuKeyboardIndex(nextIndex)
      items[nextIndex]?.focus()
      return true
    },
    [getMenuItems]
  )

  const moveMenuFocus = useCallback(
    (key: string): boolean => {
      const items = getMenuItems()
      if (items.length === 0) return false

      const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement)
      const baseIndex = currentIndex < 0 ? menuKeyboardIndex : currentIndex
      let nextIndex: number | null = null
      if (key === 'ArrowDown') nextIndex = baseIndex === null ? 0 : baseIndex + 1
      if (key === 'ArrowUp') nextIndex = baseIndex === null ? items.length - 1 : baseIndex - 1
      if (key === 'Home') nextIndex = 0
      if (key === 'End') nextIndex = items.length - 1

      if (nextIndex === null) return false
      return focusMenuItem(nextIndex)
    },
    [focusMenuItem, getMenuItems, menuKeyboardIndex]
  )

  useEffect(() => {
    setTopbarMenuOpen(menuOpen)
    return () => setTopbarMenuOpen(false)
  }, [menuOpen, setTopbarMenuOpen])

  useLayoutEffect(() => {
    if (menuOpen && menuKeyboardIndex !== null) getMenuItems()[menuKeyboardIndex]?.focus()
  }, [getMenuItems, menuKeyboardIndex, menuOpen])

  useEffect(() => {
    window.api.isMaximized().then(setMaximized)
    const cleanup = window.api.onMaximizedChange(setMaximized)
    return cleanup
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    const handleClickOutside = (e: MouseEvent): void => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setMenuOpen(false)
        menuButtonRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [menuOpen])

  useEffect(() => {
    if (!menuOpen) return

    const handleMenuKeyboardNavigation = (e: KeyboardEvent): void => {
      if (moveMenuFocus(e.key)) {
        e.preventDefault()
        e.stopPropagation()
        return
      }

      if (menuKeyboardIndex !== null && (e.key === 'Enter' || e.key === ' ')) {
        const item = getMenuItems()[menuKeyboardIndex]
        if (!item) return
        e.preventDefault()
        e.stopPropagation()
        item.click()
      }
    }

    document.addEventListener('keydown', handleMenuKeyboardNavigation, true)
    return () => document.removeEventListener('keydown', handleMenuKeyboardNavigation, true)
  }, [getMenuItems, menuKeyboardIndex, menuOpen, moveMenuFocus])

  const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === 'Escape') {
      e.preventDefault()
      setMenuOpen(false)
      menuButtonRef.current?.focus()
      return
    }

    if (moveMenuFocus(e.key)) {
      e.preventDefault()
    }
  }

  const cycleLayout = useCallback((): void => {
    const layouts: Array<'three-panel' | 'two-panel' | 'one-panel' | 'horizontal-split'> = [
      'three-panel',
      'two-panel',
      'one-panel',
      'horizontal-split'
    ]
    const next = layouts[(layouts.indexOf(layout) + 1) % layouts.length]
    setLayout(next)
    update({ layout: next })
  }, [layout, setLayout, update])

  useEffect(() => {
    const isEditableTarget = (target: EventTarget | null): boolean => {
      return (
        target instanceof HTMLElement &&
        Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))
      )
    }

    const handleTitlebarShortcut = (e: KeyboardEvent): void => {
      if (isEditableTarget(e.target) || useUIStore.getState().activePanel) return

      if (menuOpen && moveMenuFocus(e.key)) {
        e.preventDefault()
        return
      }

      if (!e.ctrlKey && !e.altKey && !e.metaKey) {
        if (e.key === 'F1') {
          e.preventDefault()
          openPanel('about')
        }
        return
      }

      // Alt+M opens the title-bar More menu, the suite convention.
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key.toLowerCase() === 'm') {
        e.preventDefault()
        const nextOpen = !menuOpen
        setTopbarMenuOpen(nextOpen)
        setMenuKeyboardIndex(0)
        setMenuOpen(nextOpen)
        return
      }

      if (!e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return

      const key = e.key.toLowerCase()
      if (key === 'h') {
        e.preventDefault()
        openPanel('history')
      } else if (key === 'i') {
        e.preventDefault()
        openPanel('inbox')
      } else if (key === 'l') {
        e.preventDefault()
        cycleLayout()
      } else if (key === ',') {
        e.preventDefault()
        openPanel('settings')
      }
    }

    window.addEventListener('keydown', handleTitlebarShortcut)
    return () => window.removeEventListener('keydown', handleTitlebarShortcut)
  }, [cycleLayout, menuOpen, moveMenuFocus, openPanel, setTopbarMenuOpen])

  const handleTogglePolling = async (): Promise<void> => {
    setMenuOpen(false)
    await togglePolling()
  }

  const closeLabel =
    settings.closeChoiceRemembered && settings.minimizeToTray
      ? t.topBar.minimizeToTray
      : t.topBar.close
  const updateLabel = updateVersion
    ? t.topBar.updateAvailable.replace('{version}', updateVersion)
    : ''

  return (
    <div className="topbar">
      <Tooltip label={withShortcut(t.topBar.about, 'F1')} placement="bottom">
        <button
          className="topbar-brand"
          onClick={() => openPanel('about')}
          aria-label={t.topBar.about}
        >
          <BrandIcon size={18} className="topbar-brand-icon" />
          <BrandWordmark />
        </button>
      </Tooltip>
      <div className="topbar-drag">
        {settings.showWelcomeGreeting !== false && currentItem && (
          <Tooltip label={t.topBar.statusCycleTooltip} placement="bottom">
            <button
              type="button"
              className="topbar-welcome no-drag"
              onClick={cycleNextTicker}
              onMouseEnter={() => setIsTickerHovered(true)}
              onMouseLeave={() => setIsTickerHovered(false)}
              aria-label={currentItem.text}
            >
              <div className={`topbar-welcome-content ${isFading ? 'fading' : ''}`}>
                <span className={`topbar-welcome-icon ${currentItem.iconClass}`} aria-hidden="true">
                  <currentItem.icon size={14} />
                </span>
                <span className="topbar-welcome-text">{currentItem.text}</span>
              </div>
            </button>
          </Tooltip>
        )}
      </div>

      <Tooltip label={withShortcut(notificationTooltip, 'Ctrl+H')} placement="bottom">
        <button
          className="btn btn-ghost btn-icon no-drag"
          onClick={() => {
            openPanel('history')
          }}
          style={{ position: 'relative' }}
          aria-label={notificationTooltip}
        >
          <Bell size={15} />
          {unseenNotificationsCount > 0 && (
            <span
              className={`topbar-notification-badge${isHistoryLimitReached ? ' is-limit' : ''}${unseenNotificationsCount >= 100 ? ' is-wide' : ''}${unseenNotificationsCount >= 1000 ? ' is-extra-wide' : ''}`}
            >
              {unseenNotificationsCount}
            </span>
          )}
        </button>
      </Tooltip>
      <Tooltip label={withShortcut(t.topBar.inboxToday, 'Ctrl+I')} placement="bottom">
        <button
          className="btn btn-ghost btn-icon no-drag"
          onClick={() => openPanel('inbox')}
          aria-label={t.topBar.inboxToday}
        >
          <Inbox size={15} />
        </button>
      </Tooltip>
      <Tooltip label={withShortcut(t.topBar.toggleLayout, 'Ctrl+L')} placement="bottom">
        <button
          className="btn btn-ghost btn-icon no-drag"
          onClick={cycleLayout}
          aria-label={t.topBar.toggleLayout}
        >
          <LayoutTemplate size={15} />
        </button>
      </Tooltip>
      <Tooltip label={withShortcut(t.topBar.settings, 'Ctrl+,')} placement="bottom">
        <button
          className="btn btn-ghost btn-icon no-drag"
          onClick={() => openPanel('settings')}
          aria-label={t.topBar.settings}
        >
          <Settings size={15} />
        </button>
      </Tooltip>

      {/* More Options Menu Dropdown */}
      <div className="topbar-menu-wrapper" ref={menuRef}>
        <Tooltip label={menuOpen ? '' : withShortcut(t.topBar.more, 'Alt+M')} placement="bottom">
          <button
            ref={menuButtonRef}
            className={`btn btn-ghost btn-icon no-drag ${menuOpen ? 'active' : ''}`}
            onClick={(e) => {
              const nextOpen = !menuOpen
              setTopbarMenuOpen(nextOpen)
              setMenuKeyboardIndex(e.detail === 0 ? 0 : null)
              setMenuOpen(nextOpen)
            }}
            aria-label={t.topBar.more}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
          >
            <MoreHorizontal size={15} />
          </button>
        </Tooltip>

        {menuOpen && (
          <div className="topbar-dropdown-menu" role="menu" onKeyDown={handleMenuKeyDown}>
            <button
              className="topbar-menu-item donate"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false)
                window.api.openExternal(DONATE_URL)
              }}
            >
              <Heart size={14} />
              <span>{t.topBar.moreMenu.donate}</span>
            </button>

            <div className="topbar-menu-divider" />

            <button
              className="topbar-menu-item"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false)
                window.api.fetchAllFeeds()
              }}
            >
              <RefreshCw size={14} />
              <span>{t.topBar.moreMenu.refreshAll}</span>
            </button>

            <button className="topbar-menu-item" role="menuitem" onClick={handleTogglePolling}>
              {settings.pollingEnabled ? <Pause size={14} /> : <Play size={14} />}
              <span>
                {settings.pollingEnabled
                  ? t.topBar.moreMenu.pauseFeeds
                  : t.topBar.moreMenu.resumeFeeds}
              </span>
            </button>

            <button
              className="topbar-menu-item"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false)
                openPanel('doctor')
              }}
            >
              <Stethoscope size={14} />
              <span>{t.topBar.moreMenu.feedsDoctor}</span>
            </button>

            <div className="topbar-menu-divider" />

            <button
              type="button"
              className="topbar-menu-item"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={helpMenuOpen}
              onClick={() => setHelpMenuOpen(!helpMenuOpen)}
            >
              <HelpCircle size={14} />
              <span>{t.topBar.help}</span>
              <ChevronRight size={14} />
            </button>
            {helpMenuOpen && (
              <div
                role="menu"
                aria-label={t.topBar.help}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowLeft') {
                    setHelpMenuOpen(false)
                    ;(event.currentTarget.previousElementSibling as HTMLButtonElement)?.focus()
                  }
                }}
              >
                <button
                  type="button"
                  className="topbar-menu-item"
                  role="menuitem"
                  aria-keyshortcuts="Control+/"
                  onClick={() => {
                    setMenuOpen(false)
                    setHelpMenuOpen(false)
                    menuButtonRef.current?.focus()
                    openPanel('shortcuts')
                  }}
                >
                  <Keyboard size={14} />
                  <span>{t.topBar.moreMenu.keyboardShortcuts}</span>
                </button>

                <button
                  className="topbar-menu-item"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    window.api.openExternal(WIKI_URL)
                  }}
                >
                  <Book size={14} />
                  <span>{t.topBar.moreMenu.docs}</span>
                </button>

                <button
                  className="topbar-menu-item"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    window.api.openExternal(FAQ_URL)
                  }}
                >
                  <HelpCircle size={14} />
                  <span>{t.topBar.moreMenu.faq}</span>
                </button>

                <button
                  className="topbar-menu-item"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    window.api.openExternal(CHANGELOG_URL)
                  }}
                >
                  <Tag size={14} />
                  <span>{t.topBar.moreMenu.changelog}</span>
                </button>

                <button
                  className="topbar-menu-item"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    window.api.openExternal(ISSUES_URL)
                  }}
                >
                  <Bug size={14} />
                  <span>{t.topBar.moreMenu.reportIssue}</span>
                </button>

                <button
                  type="button"
                  className="topbar-menu-item"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    setHelpMenuOpen(false)
                    void window.api.trayMenu.action('copyDiagnostics').catch(console.error)
                  }}
                >
                  <ClipboardCopy size={14} />
                  <span>{t.about.copyDiagnostics}</span>
                </button>

                <div className="topbar-menu-divider" />

                <button
                  type="button"
                  className="topbar-menu-item"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    void window.api.starRepository().catch(console.error)
                  }}
                >
                  <Star size={14} />
                  <span>{t.githubStar.idle}</span>
                </button>

                <button
                  className="topbar-menu-item"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    window.api.openExternal(HOMEPAGE_URL)
                  }}
                >
                  <Gem size={14} />
                  <span>{t.topBar.moreMenu.website}</span>
                </button>

                <div className="topbar-menu-divider" />

                <button
                  type="button"
                  className="topbar-menu-item"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    void window.api.trayMenu.action('pinTray').catch(console.error)
                  }}
                >
                  <Pin size={14} />
                  <span>{t.topBar.moreMenu.keepVisibleInTray}</span>
                </button>

                <div className="topbar-menu-divider" />

                <button
                  type="button"
                  className="topbar-menu-item"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    setHelpMenuOpen(false)
                    useUIStore.setState({ activePanel: 'about', aboutAutoCheck: true })
                  }}
                >
                  <RefreshCw size={14} />
                  <span>{t.topBar.moreMenu.checkUpdates}</span>
                </button>

                <button
                  className="topbar-menu-item"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    openPanel('about')
                  }}
                >
                  <Info size={14} />
                  <span>{t.topBar.moreMenu.about}</span>
                </button>
              </div>
            )}

            <div className="topbar-menu-divider" />

            <button
              className="topbar-menu-item exit"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false)
                void window.api.respondCloseChoice('quit', false)
              }}
            >
              <Power size={14} />
              <span>{t.topBar.moreMenu.exit}</span>
            </button>
          </div>
        )}
      </div>

      {updateVersion && onShowUpdate && (
        <Tooltip label={updateLabel} placement="bottom">
          <button
            type="button"
            className="topbar-update-button no-drag"
            aria-label={updateLabel}
            onClick={onShowUpdate}
          >
            <ArrowDown size={14} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </Tooltip>
      )}

      <div className="divider" style={{ width: 1, height: 18, margin: '0 4px' }} />

      <div className="win-controls" ref={winControlsRef}>
        <Tooltip
          label={withShortcut(t.topBar.minimize, maximized ? undefined : 'Win+↓')}
          placement="bottom"
        >
          <button
            className="win-btn"
            aria-label={t.topBar.minimize}
            onClick={(e) => {
              window.api.windowMinimize()
              // Do not keep the pressed/focused styling alive across the
              // minimize-restore cycle.
              e.currentTarget.blur()
            }}
          >
            <Minus size={13} />
          </button>
        </Tooltip>
        <Tooltip
          label={withShortcut(
            maximized ? t.topBar.restore : t.topBar.maximize,
            maximized ? 'Win+↓' : 'Win+↑'
          )}
          placement="bottom"
        >
          <button
            className="win-btn"
            aria-label={maximized ? t.topBar.restore : t.topBar.maximize}
            onClick={(e) => {
              window.api.windowMaximize()
              e.currentTarget.blur()
            }}
          >
            {maximized ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
          </button>
        </Tooltip>
        <Tooltip label={withShortcut(closeLabel, 'Alt+F4')} placement="bottom">
          <button
            className="win-btn close"
            aria-label={closeLabel}
            aria-keyshortcuts="Alt+F4"
            onClick={(e) => {
              window.api.windowClose()
              e.currentTarget.blur()
            }}
          >
            <X size={13} />
          </button>
        </Tooltip>
      </div>
    </div>
  )
})

export default TopBar
