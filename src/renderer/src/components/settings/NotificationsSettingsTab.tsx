import { Bell, BellOff, Clock, Monitor, RotateCcw, Volume2, Zap } from 'lucide-react'
import Tooltip from '../Tooltip'
import { FeedFavicon } from '../ArticleList'
import { CardTitle, NumberField, ToggleRow } from './shared'
import { TAB_META, displayName } from './meta'
import { moveGridRadioFocus, radioTabIndex } from '../../lib/keyboard-nav'
import { plural, pluralFamily } from '@shared/plural'
import {
  DEFAULT_NOTIFICATION_DURATION_MS,
  DEFAULT_NOTIFICATION_SCALE,
  DEFAULT_NOTIFICATION_WIDTH,
  NOTIFICATION_SCALE_MAX,
  NOTIFICATION_SCALE_MIN,
  NOTIFICATION_SCALE_STEP,
  NOTIFICATION_WIDTH_MAX,
  NOTIFICATION_WIDTH_MIN,
  NOTIFICATION_WIDTH_STEP,
  normalizeNotificationScale,
  normalizeNotificationWidth
} from '@shared/notification-size'
import type { AppSettings } from '../../types'
import type { SettingsTabContext } from './types'

const POSITION_CELLS: Array<{
  id: AppSettings['notifications']['position'] | null
  dot: 'tl' | 'tc' | 'tr' | 'bl' | 'bc' | 'br' | 'center' | null
}> = [
  { id: 'top-left', dot: 'tl' },
  { id: 'top-center', dot: 'tc' },
  { id: 'top-right', dot: 'tr' },
  { id: null, dot: null },
  { id: null, dot: 'center' },
  { id: null, dot: null },
  { id: 'bottom-left', dot: 'bl' },
  { id: 'bottom-center', dot: 'bc' },
  { id: 'bottom-right', dot: 'br' }
]
const POSITION_GRID_KEYS = POSITION_CELLS.map((cell) => cell.id)

export function NotificationsSettingsTab({ ctx }: { ctx: SettingsTabContext }): JSX.Element {
  const {
    displays,
    feeds,
    flushNotifSizePreview,
    ignoredFeedGroups,
    language,
    local,
    mutedCount,
    notifSizeDirtyRef,
    previewNow,
    t,
    testing,
    toggleIgnoredFeed,
    updateNotif,
    setTesting
  } = ctx

  const sizeCustomized =
    normalizeNotificationScale(local.notifications.popupScale) !== DEFAULT_NOTIFICATION_SCALE ||
    normalizeNotificationWidth(local.notifications.popupWidth) !== DEFAULT_NOTIFICATION_WIDTH
  const hasCheckedPosition = POSITION_CELLS.some((cell) => cell.id === local.notifications.position)

  return (
    <>
      {/* Card 1: General Notifications */}
      <div className="settings-card">
        <CardTitle icon={Bell} accent={TAB_META.notifications.accent}>
          {t.settings.notifications.title}
        </CardTitle>
        <ToggleRow
          className="settings-mb-14"
          checked={Boolean(local.notifications.enabled)}
          onChange={(next) => updateNotif({ enabled: next })}
          label={t.settings.notifications.enable}
        />

        <ToggleRow
          className="settings-mb-14"
          checked={Boolean(local.notifications.showThumbnails)}
          onChange={(next) => updateNotif({ showThumbnails: next })}
          label={t.settings.notifications.showThumbnails}
        />

        <div className="form-group">
          <label className="form-label" htmlFor="settings-notification-display-mode">
            {t.settings.notifications.displayMode}
          </label>
          <select
            id="settings-notification-display-mode"
            className="form-select"
            value={local.notifications.displayMode || 'automatic'}
            onChange={(e) =>
              updateNotif({
                displayMode: e.target.value as AppSettings['notifications']['displayMode']
              })
            }
          >
            <option value="automatic">{t.settings.notifications.displayModes.automatic}</option>
            <option value="detailed">{t.settings.notifications.displayModes.detailed}</option>
            <option value="compact">{t.settings.notifications.displayModes.compact}</option>
          </select>
          <p className="settings-card-hint settings-hint-below">
            {t.settings.notifications.displayModeHints?.[
              local.notifications.displayMode || 'automatic'
            ] || t.settings.notifications.displayModeHint}
          </p>
        </div>

        <ToggleRow
          className="settings-mb-14"
          checked={Boolean(local.notifications.disableOnFullscreen)}
          onChange={(next) => updateNotif({ disableOnFullscreen: next })}
          label={t.settings.notifications.disableOnFullscreen}
        />

        <ToggleRow
          className="settings-mb-14"
          checked={Boolean(local.notifications.closeOnViewInApp)}
          onChange={(next) => updateNotif({ closeOnViewInApp: next })}
          label={t.settings.notifications.closeOnViewInApp}
          hint={t.settings.notifications.closeOnViewInAppHint}
        />

        <div className="form-group settings-mb-0">
          <div className="form-label" id="settings-open-behavior-label">
            {t.settings.notifications.openBehavior}
          </div>
          <div
            className="open-behavior-picker"
            role="group"
            aria-labelledby="settings-open-behavior-label"
          >
            <button
              type="button"
              className={`open-behavior-option${(local.notifications.openBehavior || 'app') === 'app' ? ' is-active' : ''}`}
              aria-pressed={(local.notifications.openBehavior || 'app') === 'app'}
              onClick={() => updateNotif({ openBehavior: 'app' })}
            >
              {t.settings.notifications.openInApp}
            </button>
            <button
              type="button"
              className={`open-behavior-option${local.notifications.openBehavior === 'browser' ? ' is-active' : ''}`}
              aria-pressed={local.notifications.openBehavior === 'browser'}
              onClick={() => updateNotif({ openBehavior: 'browser' })}
            >
              {t.settings.notifications.openInBrowser}
            </button>
          </div>
          <p className="settings-card-hint settings-hint-below">
            {t.settings.notifications.openBehaviorHint}
          </p>
        </div>
      </div>

      {/* Card 2: Display & Position */}
      <div className="settings-card">
        <CardTitle icon={Monitor} accent={TAB_META.notifications.accent}>
          {t.settings.notifications.displayAndPositionTitle}
        </CardTitle>
        <div className="form-group">
          <label className="form-label" htmlFor="settings-notification-monitor">
            {t.settings.notifications.displayMonitor}
          </label>
          <select
            id="settings-notification-monitor"
            className="form-select"
            value={local.notifications.displayId}
            onChange={(e) => {
              const selectedId = Number(e.target.value)
              const selectedDisplay = displays.find((d) => d.id === selectedId)
              updateNotif({
                displayId: selectedId,
                displayBounds: selectedDisplay?.bounds
              })
            }}
          >
            <option value={-1}>{t.settings.notifications.activeDisplay}</option>
            {displays.map((d) => (
              <option key={d.id} value={d.id}>
                {displayName(d, t.settings.notifications)}
              </option>
            ))}
          </select>
        </div>

        <div className="form-group settings-mb-0">
          <div className="form-label" id="settings-notification-position-label">
            {t.settings.notifications.position}
          </div>
          <div className="notif-placement-row">
            <div
              className="position-monitor"
              role="radiogroup"
              aria-labelledby="settings-notification-position-label"
              onKeyDown={(e) => moveGridRadioFocus(e, POSITION_GRID_KEYS, 3)}
            >
              {POSITION_CELLS.map((cell, idx) => {
                if (!cell.id) {
                  return (
                    <div key={idx} className="position-cell is-spacer">
                      {cell.dot === 'center' && <span className="position-center-mark" />}
                    </div>
                  )
                }
                const isActive = local.notifications.position === cell.id
                return (
                  <Tooltip
                    key={cell.id}
                    label={t.settings.notifications.positions[cell.id]}
                    placement="top"
                  >
                    <button
                      type="button"
                      role="radio"
                      data-grid-key={cell.id}
                      tabIndex={radioTabIndex(isActive, !hasCheckedPosition && idx === 0)}
                      className={`position-cell${isActive ? ' is-active' : ''}`}
                      onClick={() => {
                        updateNotif({ position: cell.id! })
                        previewNow(false)
                      }}
                      aria-label={t.settings.notifications.positions[cell.id]}
                      aria-checked={isActive}
                    >
                      <span className={`position-dot ${cell.dot}`} aria-hidden="true" />
                    </button>
                  </Tooltip>
                )
              })}
            </div>
            <button
              type="button"
              className={`btn settings-preview-btn${testing ? ' is-sending' : ''}`}
              disabled={testing}
              onClick={async () => {
                setTesting(true)
                try {
                  await window.api.previewNotification(local.notifications, true)
                } finally {
                  setTimeout(() => setTesting(false), 700)
                }
              }}
            >
              {testing ? <Zap size={15} /> : <Bell size={15} />}
              {testing ? t.settings.notifications.sendingBtn : t.settings.notifications.previewBtn}
            </button>
          </div>
        </div>

        <div className="settings-divider-block">
          <div className="form-group">
            <label className="form-label" htmlFor="settings-notification-popup-scale">
              {t.settings.notifications.popupScale.replace(
                '{size}',
                String(normalizeNotificationScale(local.notifications.popupScale))
              )}
            </label>
            <input
              id="settings-notification-popup-scale"
              className="settings-range"
              type="range"
              min={NOTIFICATION_SCALE_MIN}
              max={NOTIFICATION_SCALE_MAX}
              step={NOTIFICATION_SCALE_STEP}
              value={normalizeNotificationScale(local.notifications.popupScale)}
              onChange={(e) => {
                notifSizeDirtyRef.current = true
                updateNotif({ popupScale: normalizeNotificationScale(e.target.value) }, 300)
              }}
              onPointerUp={flushNotifSizePreview}
              onKeyUp={flushNotifSizePreview}
            />
            <p className="settings-card-hint settings-hint-below">
              {t.settings.notifications.popupScaleHint}
            </p>
          </div>

          <div className={`form-group ${sizeCustomized ? 'settings-mb-10' : 'settings-mb-0'}`}>
            <label className="form-label" htmlFor="settings-notification-popup-width">
              {t.settings.notifications.popupWidth.replace(
                '{width}',
                String(normalizeNotificationWidth(local.notifications.popupWidth))
              )}
            </label>
            <input
              id="settings-notification-popup-width"
              className="settings-range"
              type="range"
              min={NOTIFICATION_WIDTH_MIN}
              max={NOTIFICATION_WIDTH_MAX}
              step={NOTIFICATION_WIDTH_STEP}
              value={normalizeNotificationWidth(local.notifications.popupWidth)}
              onChange={(e) => {
                notifSizeDirtyRef.current = true
                updateNotif({ popupWidth: normalizeNotificationWidth(e.target.value) }, 300)
              }}
              onPointerUp={flushNotifSizePreview}
              onKeyUp={flushNotifSizePreview}
            />
            <p className="settings-card-hint settings-hint-below">
              {t.settings.notifications.popupWidthHint}
            </p>
          </div>

          {sizeCustomized && (
            <button
              type="button"
              className="btn btn-ghost btn-compact"
              onClick={() => {
                notifSizeDirtyRef.current = false
                updateNotif({
                  popupScale: DEFAULT_NOTIFICATION_SCALE,
                  popupWidth: DEFAULT_NOTIFICATION_WIDTH
                })
                previewNow(false)
              }}
            >
              <RotateCcw size={12} />
              {t.settings.notifications.resetSize}
            </button>
          )}
        </div>
      </div>

      {/* Card 3: Timing & Stacking */}
      <div className="settings-card">
        <CardTitle icon={Clock} accent={TAB_META.notifications.accent}>
          {t.settings.notifications.timingTitle}
        </CardTitle>
        <NumberField
          id="settings-notification-duration"
          min={0.5}
          max={60}
          step={0.5}
          label={t.settings.notifications.duration}
          value={
            local.notifications.duration
              ? local.notifications.duration / 1000
              : DEFAULT_NOTIFICATION_DURATION_MS / 1000
          }
          errorMessage={t.settings.invalidNumber}
          onCommit={(seconds) => updateNotif({ duration: Math.round(seconds * 1000) }, 300)}
        />

        <ToggleRow
          className="settings-mb-14"
          checked={Boolean(local.notifications.alwaysPauseOnHover)}
          onChange={(next) => updateNotif({ alwaysPauseOnHover: next })}
          label={t.settings.notifications.alwaysPauseOnHover}
          hint={t.settings.notifications.alwaysPauseOnHoverHint}
        />

        <NumberField
          id="settings-notification-max-stack"
          min={1}
          max={10}
          step={1}
          integer
          label={t.settings.notifications.maxStack}
          value={local.notifications.maxStack}
          errorMessage={t.settings.invalidNumber}
          hint={t.settings.notifications.maxStackHint}
          onCommit={(value) => updateNotif({ maxStack: value }, 300)}
          className="settings-divider-group"
        />

        <NumberField
          id="settings-notification-max-height"
          min={35}
          max={90}
          step={5}
          integer
          label={t.settings.notifications.maxHeight}
          value={
            local.notifications.maxHeight >= 35 && local.notifications.maxHeight <= 90
              ? local.notifications.maxHeight
              : 65
          }
          errorMessage={t.settings.invalidNumber}
          hint={t.settings.notifications.maxHeightHint}
          onCommit={(value) => updateNotif({ maxHeight: value }, 300)}
        />

        <div className="form-group">
          <label className="form-label" htmlFor="settings-notification-history-limit">
            {t.settings.notifications.historyLimit}
          </label>
          <select
            id="settings-notification-history-limit"
            className="form-select"
            value={local.notifications.historyLimit ?? 1000}
            onChange={(e) => updateNotif({ historyLimit: Number(e.target.value) })}
          >
            <option value={100}>100</option>
            <option value={200}>200</option>
            <option value={500}>500</option>
            <option value={1000}>1000 ({t.settings.notifications.defaultPreset})</option>
            <option value={2000}>2000</option>
            <option value={5000}>5000</option>
            <option value={0}>{t.settings.notifications.unlimited}</option>
          </select>
          <p className="settings-card-hint settings-hint-below">
            {t.settings.notifications.historyLimitHint}
          </p>
        </div>

        <div className="form-group settings-mb-0">
          <label className="form-label" htmlFor="settings-notification-snooze-duration">
            {t.settings.notifications.snoozeDuration}
          </label>
          <select
            id="settings-notification-snooze-duration"
            className="form-select"
            value={local.notifications.snoozeMinutes ?? 30}
            onChange={(e) => updateNotif({ snoozeMinutes: Number(e.target.value) })}
          >
            <option value={15}>15m</option>
            <option value={30}>30m</option>
            <option value={60}>1h</option>
            <option value={120}>2h</option>
            <option value={240}>4h</option>
            <option value={480}>8h</option>
            <option value={1440}>24h</option>
          </select>
        </div>
      </div>

      {/* Card 4: Sound */}
      <div className="settings-card">
        <CardTitle icon={Volume2} accent={TAB_META.notifications.accent}>
          {t.settings.notifications.soundTitle}
        </CardTitle>
        <p className="settings-card-hint">{t.settings.notifications.soundHint}</p>
        <ToggleRow
          className="settings-mb-14"
          checked={Boolean(local.notifications.soundEnabled)}
          onChange={(next) => updateNotif({ soundEnabled: next })}
          label={t.settings.notifications.soundEnabled}
        />

        <div
          className={`form-group settings-mb-0 settings-subgroup${
            !local.notifications.soundEnabled ? ' is-disabled' : ''
          }`}
        >
          <label className="form-label" htmlFor="settings-alert-sound-browse">
            {t.settings.notifications.alertSound}
          </label>
          <div className="settings-btn-row">
            <button
              type="button"
              id="settings-alert-sound-browse"
              className="btn btn-secondary btn-font-12"
              disabled={!local.notifications.soundEnabled}
              onClick={async () => {
                const filePath = await window.api.pickSoundFile()
                if (filePath) updateNotif({ soundFile: filePath })
              }}
            >
              {t.settings.notifications.browseBtn}
            </button>
            <span className="settings-sound-file">
              {local.notifications.soundFile
                ? local.notifications.soundFile.split(/[\\/]/).pop()
                : t.settings.notifications.systemDefaultSound}
            </span>
            {local.notifications.soundFile && (
              <Tooltip label={t.settings.notifications.resetToDefault} placement="bottom">
                <button
                  type="button"
                  className="btn btn-ghost btn-icon-xs"
                  disabled={!local.notifications.soundEnabled}
                  onClick={() => updateNotif({ soundFile: null })}
                >
                  ✕
                </button>
              </Tooltip>
            )}
          </div>
        </div>
      </div>

      {/* Card 5: Ignored/Muted Feeds */}
      <div className="settings-card">
        <CardTitle
          icon={BellOff}
          accent={TAB_META.notifications.accent}
          badge={
            mutedCount > 0 ? (
              <span className="cyber-badge settings-badge-muted">
                {plural(pluralFamily(t.settings.notifications, 'mutedCount'), mutedCount, language)}
              </span>
            ) : undefined
          }
        >
          {t.settings.notifications.ignoredFeeds}
        </CardTitle>
        <div className="form-hint settings-mb-8">{t.settings.notifications.ignoredFeedsHint}</div>
        {feeds.length === 0 ? (
          <div className="form-hint">{t.settings.notifications.ignoredFeedsEmpty}</div>
        ) : (
          <div className="muted-feeds-list">
            {ignoredFeedGroups.map((group) => (
              <div key={group.id || 'unfiled'}>
                <div className="muted-feeds-group">{group.name}</div>
                {group.feeds.map((feed) => {
                  const muted = (local.notifications.feedFilters ?? []).includes(feed.id)
                  return (
                    <label key={feed.id} className="muted-feeds-row">
                      <input
                        type="checkbox"
                        checked={muted}
                        onChange={() => toggleIgnoredFeed(feed.id)}
                      />
                      <FeedFavicon icon={feed.icon} title={feed.title} size={14} />
                      <span className="muted-feeds-title">{feed.title}</span>
                    </label>
                  )
                })}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  )
}
