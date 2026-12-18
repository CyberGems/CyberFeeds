import { Bell, BellOff, Clock, Monitor, RotateCcw, Volume2, Zap } from 'lucide-react'
import Toggle from '../Toggle'
import Tooltip from '../Tooltip'
import { FeedFavicon } from '../ArticleList'
import { CardTitle } from './shared'
import { TAB_META, displayName } from './meta'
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
    numericErrors,
    positionCells,
    previewNow,
    setNumericError,
    t,
    testing,
    toggleIgnoredFeed,
    updateNotif,
    setTesting
  } = ctx

  return (
    <>
      {/* Card 1: General Notifications */}
      <div className="settings-card">
        <CardTitle icon={Bell} accent={TAB_META.notifications.accent}>
          {t.settings.notifications.title}
        </CardTitle>
        <label className="toggle" style={{ marginBottom: 14 }}>
          <Toggle
            checked={Boolean(local.notifications.enabled)}
            onChange={(next) => updateNotif({ enabled: next })}
            label={t.settings.notifications.enable}
          />
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            {t.settings.notifications.enable}
          </span>
        </label>

        <label className="toggle" style={{ marginBottom: 14 }}>
          <Toggle
            checked={Boolean(local.notifications.showThumbnails)}
            onChange={(next) => updateNotif({ showThumbnails: next })}
            label={t.settings.notifications.showThumbnails}
          />
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            {t.settings.notifications.showThumbnails}
          </span>
        </label>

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
          <p className="settings-card-hint" style={{ margin: '8px 0 0' }}>
            {t.settings.notifications.displayModeHints?.[
              local.notifications.displayMode || 'automatic'
            ] || t.settings.notifications.displayModeHint}
          </p>
        </div>

        <label className="toggle" style={{ marginBottom: 14 }}>
          <Toggle
            checked={Boolean(local.notifications.disableOnFullscreen)}
            onChange={(next) => updateNotif({ disableOnFullscreen: next })}
            label={t.settings.notifications.disableOnFullscreen}
          />
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            {t.settings.notifications.disableOnFullscreen}
          </span>
        </label>

        <div style={{ marginBottom: 14 }}>
          <label className="toggle" style={{ marginBottom: 6 }}>
            <Toggle
              checked={Boolean(local.notifications.closeOnViewInApp)}
              onChange={(next) => updateNotif({ closeOnViewInApp: next })}
              label={t.settings.notifications.closeOnViewInApp}
            />
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              {t.settings.notifications.closeOnViewInApp}
            </span>
          </label>
          <p className="settings-card-hint" style={{ margin: '0 0 0 46px' }}>
            {t.settings.notifications.closeOnViewInAppHint}
          </p>
        </div>

        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">{t.settings.notifications.openBehavior}</label>
          <div className="open-behavior-picker">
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
          <p className="settings-card-hint" style={{ margin: '8px 0 0' }}>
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

        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">{t.settings.notifications.position}</label>
          <div className="notif-placement-row">
            <div
              className="position-monitor"
              role="group"
              aria-label={t.settings.notifications.position}
            >
              {positionCells.map((cell, idx) => {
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
                      className={`position-cell${isActive ? ' is-active' : ''}`}
                      onClick={() => {
                        updateNotif({ position: cell.id! })
                        previewNow(false)
                      }}
                      aria-label={t.settings.notifications.positions[cell.id]}
                      aria-pressed={isActive}
                    >
                      <span className={`position-dot ${cell.dot}`} />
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

        <div
          style={{
            borderTop: '1px solid var(--border-muted)',
            paddingTop: 14,
            marginTop: 14
          }}
        >
          <div className="form-group">
            <label className="form-label" htmlFor="settings-notification-popup-scale">
              {t.settings.notifications.popupScale.replace(
                '{size}',
                String(normalizeNotificationScale(local.notifications.popupScale))
              )}
            </label>
            <input
              id="settings-notification-popup-scale"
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
              style={{ width: '100%' }}
            />
            <p className="settings-card-hint" style={{ margin: '6px 0 0' }}>
              {t.settings.notifications.popupScaleHint}
            </p>
          </div>

          <div
            className="form-group"
            style={{
              marginBottom:
                normalizeNotificationScale(local.notifications.popupScale) !==
                  DEFAULT_NOTIFICATION_SCALE ||
                normalizeNotificationWidth(local.notifications.popupWidth) !==
                  DEFAULT_NOTIFICATION_WIDTH
                  ? 10
                  : 0
            }}
          >
            <label className="form-label" htmlFor="settings-notification-popup-width">
              {t.settings.notifications.popupWidth.replace(
                '{width}',
                String(normalizeNotificationWidth(local.notifications.popupWidth))
              )}
            </label>
            <input
              id="settings-notification-popup-width"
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
              style={{ width: '100%' }}
            />
            <p className="settings-card-hint" style={{ margin: '6px 0 0' }}>
              {t.settings.notifications.popupWidthHint}
            </p>
          </div>

          {(normalizeNotificationScale(local.notifications.popupScale) !==
            DEFAULT_NOTIFICATION_SCALE ||
            normalizeNotificationWidth(local.notifications.popupWidth) !==
              DEFAULT_NOTIFICATION_WIDTH) && (
            <button
              type="button"
              className="btn btn-ghost"
              style={{ fontSize: 12, padding: '4px 10px' }}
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
        <div className="form-group">
          <label className="form-label" htmlFor="settings-notification-duration">
            {t.settings.notifications.duration}
          </label>
          <input
            id="settings-notification-duration"
            className="form-input"
            type="number"
            min={1}
            max={60}
            step={0.5}
            aria-invalid={numericErrors.duration || undefined}
            aria-describedby={numericErrors.duration ? 'settings-duration-error' : undefined}
            value={
              local.notifications.duration
                ? local.notifications.duration / 1000
                : DEFAULT_NOTIFICATION_DURATION_MS / 1000
            }
            onChange={(e) => {
              const raw = e.target.value
              const val = Number(raw)
              if (raw.trim() === '' || !Number.isFinite(val) || val <= 0 || val > 60) {
                setNumericError('duration', true)
                return
              }
              setNumericError('duration', false)
              updateNotif({ duration: Math.round(val * 1000) }, 300)
            }}
          />
          {numericErrors.duration && (
            <p id="settings-duration-error" className="settings-field-error" role="alert">
              {t.settings.invalidNumber}
            </p>
          )}
        </div>

        <div style={{ marginBottom: 14 }}>
          <label className="toggle" style={{ marginBottom: 6 }}>
            <Toggle
              checked={Boolean(local.notifications.alwaysPauseOnHover)}
              onChange={(next) => updateNotif({ alwaysPauseOnHover: next })}
              label={t.settings.notifications.alwaysPauseOnHover}
            />
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              {t.settings.notifications.alwaysPauseOnHover}
            </span>
          </label>
          <p className="settings-card-hint" style={{ margin: '0 0 0 46px' }}>
            {t.settings.notifications.alwaysPauseOnHoverHint}
          </p>
        </div>

        <div
          className="form-group"
          style={{ borderTop: '1px solid var(--border-muted)', paddingTop: 14 }}
        >
          <label className="form-label" htmlFor="settings-notification-max-stack">
            {t.settings.notifications.maxStack}
          </label>
          <input
            id="settings-notification-max-stack"
            className="form-input"
            type="number"
            min={1}
            max={10}
            step={1}
            aria-invalid={numericErrors.maxStack || undefined}
            aria-describedby={numericErrors.maxStack ? 'settings-max-stack-error' : undefined}
            value={local.notifications.maxStack}
            onChange={(e) => {
              const raw = e.target.value
              const val = Number(raw)
              if (
                raw.trim() === '' ||
                !Number.isFinite(val) ||
                !Number.isInteger(val) ||
                val < 1 ||
                val > 10
              ) {
                setNumericError('maxStack', true)
                return
              }
              setNumericError('maxStack', false)
              updateNotif({ maxStack: val }, 300)
            }}
          />
          {numericErrors.maxStack && (
            <p id="settings-max-stack-error" className="settings-field-error" role="alert">
              {t.settings.invalidNumber}
            </p>
          )}
          <p className="settings-card-hint" style={{ margin: '8px 0 0' }}>
            {t.settings.notifications.maxStackHint}
          </p>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="settings-notification-max-height">
            {t.settings.notifications.maxHeight}
          </label>
          <input
            id="settings-notification-max-height"
            className="form-input"
            type="number"
            min={35}
            max={90}
            step={5}
            aria-invalid={numericErrors.maxHeight || undefined}
            aria-describedby={numericErrors.maxHeight ? 'settings-max-height-error' : undefined}
            value={
              local.notifications.maxHeight >= 35 && local.notifications.maxHeight <= 90
                ? local.notifications.maxHeight
                : 65
            }
            onChange={(e) => {
              const raw = e.target.value
              const value = Number(raw)
              if (raw.trim() === '' || !Number.isFinite(value) || value < 35 || value > 90) {
                setNumericError('maxHeight', true)
                return
              }
              setNumericError('maxHeight', false)
              updateNotif({ maxHeight: value }, 300)
            }}
          />
          {numericErrors.maxHeight && (
            <p id="settings-max-height-error" className="settings-field-error" role="alert">
              {t.settings.invalidNumber}
            </p>
          )}
          <p className="settings-card-hint" style={{ margin: '8px 0 0' }}>
            {t.settings.notifications.maxHeightHint}
          </p>
        </div>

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
          <p className="settings-card-hint" style={{ margin: '8px 0 0' }}>
            {t.settings.notifications.historyLimitHint}
          </p>
        </div>

        <div className="form-group" style={{ marginBottom: 0 }}>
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
        <label className="toggle" style={{ marginBottom: 14 }}>
          <Toggle
            checked={Boolean(local.notifications.soundEnabled)}
            onChange={(next) => updateNotif({ soundEnabled: next })}
            label={t.settings.notifications.soundEnabled}
          />
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            {t.settings.notifications.soundEnabled}
          </span>
        </label>

        <div
          className="form-group"
          style={{
            marginBottom: 0,
            opacity: local.notifications.soundEnabled ? 1 : 0.5,
            pointerEvents: local.notifications.soundEnabled ? 'auto' : 'none'
          }}
        >
          <label className="form-label" htmlFor="settings-alert-sound-browse">
            {t.settings.notifications.alertSound}
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              id="settings-alert-sound-browse"
              className="btn btn-secondary"
              style={{ fontSize: 12 }}
              disabled={!local.notifications.soundEnabled}
              onClick={async () => {
                const filePath = await window.api.pickSoundFile()
                if (filePath) updateNotif({ soundFile: filePath })
              }}
            >
              {t.settings.notifications.browseBtn}
            </button>
            <span
              style={{
                fontSize: 12,
                color: 'var(--text-secondary)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                flex: 1
              }}
            >
              {local.notifications.soundFile
                ? local.notifications.soundFile.split(/[\\/]/).pop()
                : t.settings.notifications.systemDefaultSound}
            </span>
            {local.notifications.soundFile && (
              <Tooltip label={t.settings.notifications.resetToDefault} placement="bottom">
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ fontSize: 11, padding: '2px 6px' }}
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
              <span
                className="cyber-badge"
                style={{
                  marginLeft: 'auto',
                  fontSize: 10,
                  padding: '2px 6px',
                  color: 'var(--amber, #d29922)',
                  borderColor: 'var(--amber, #d29922)',
                  background: 'rgba(210, 153, 34, 0.12)',
                  textTransform: 'none',
                  letterSpacing: 'normal',
                  fontWeight: 600
                }}
              >
                {plural(pluralFamily(t.settings.notifications, 'mutedCount'), mutedCount, language)}
              </span>
            ) : undefined
          }
        >
          {t.settings.notifications.ignoredFeeds}
        </CardTitle>
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
          {t.settings.notifications.ignoredFeedsHint}
        </div>
        {feeds.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {t.settings.notifications.ignoredFeedsEmpty}
          </div>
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
