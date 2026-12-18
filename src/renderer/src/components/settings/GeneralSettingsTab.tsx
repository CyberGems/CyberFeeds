import {
  BookOpen,
  ExternalLink,
  Languages,
  Layers,
  Power,
  RefreshCw,
  Search,
  Sparkles,
  X,
  Zap
} from 'lucide-react'
import Toggle from '../Toggle'
import Tooltip from '../Tooltip'
import { CardTitle } from './shared'
import { TAB_META } from './meta'
import { useTabsStore } from '../../store/tabs.store'
import { DEFAULT_LANGUAGE, isSupportedLanguage, LANGUAGE_OPTIONS } from '@shared/languages'
import type { SettingsTabContext } from './types'

export function GeneralSettingsTab({ ctx }: { ctx: SettingsTabContext }): JSX.Element {
  const {
    detectedBrowsers,
    handleUserNameKeyDown,
    local,
    numericErrors,
    setNumericError,
    t,
    update,
    userNameInputRef
  } = ctx

  return (
    <>
      <div className="settings-card">
        <CardTitle icon={Languages} accent={TAB_META.general.accent}>
          {t.settings.general.language}
        </CardTitle>
        <p className="settings-card-hint">{t.settings.general.languageHint}</p>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <select
            className="form-select"
            aria-label={t.settings.general.language}
            value={local.language || DEFAULT_LANGUAGE}
            onChange={(e) =>
              update({
                language: isSupportedLanguage(e.target.value) ? e.target.value : DEFAULT_LANGUAGE
              })
            }
          >
            {LANGUAGE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Welcome wizard preview: development only. Production gets the
                  real first-run flow with no preview entry point. */}
      {import.meta.env.DEV && (
        <div className="settings-card">
          <CardTitle icon={Zap} accent={TAB_META.general.accent}>
            {t.onboarding.settingsPreviewTitle}
          </CardTitle>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <p style={{ margin: '0 0 10px', fontSize: 12, color: 'var(--text-muted)' }}>
              {t.onboarding.settingsPreviewHint}
            </p>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => window.__CYBERFEEDS_SHOW_ONBOARDING_PREVIEW__?.()}
            >
              {t.onboarding.settingsPreviewAction}
            </button>
          </div>
        </div>
      )}

      <div className="settings-card">
        <CardTitle icon={Sparkles} accent={TAB_META.general.accent}>
          {t.settings.general.personalizationTitle}
        </CardTitle>
        <p className="settings-card-hint">{t.settings.general.personalizationHint}</p>
        <div className="form-group" style={{ marginBottom: 14 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 6
            }}
          >
            <label className="form-label" style={{ margin: 0 }} htmlFor="settings-username">
              {t.settings.general.userName}
            </label>
            <div style={{ display: 'flex', gap: 6 }}>
              {Boolean(local.userName && local.userName.trim()) && (
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={() => update({ userName: '' })}
                  style={{
                    fontSize: 11,
                    padding: '2px 7px',
                    height: 'auto',
                    color: 'var(--text-muted)'
                  }}
                  title={t.settings.general.leaveNameEmpty}
                >
                  {t.settings.general.leaveNameEmpty}
                </button>
              )}
              {local.userName !== t.settings.general.defaultUserName && (
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={() => update({ userName: t.settings.general.defaultUserName })}
                  style={{
                    fontSize: 11,
                    padding: '2px 7px',
                    height: 'auto',
                    color: 'var(--text-muted)'
                  }}
                  title={t.settings.general.useDefaultUserName}
                >
                  {t.settings.general.useDefaultUserName}
                </button>
              )}
            </div>
          </div>
          <div style={{ position: 'relative' }}>
            <input
              ref={userNameInputRef}
              id="settings-username"
              className="form-input"
              type="text"
              maxLength={40}
              placeholder={t.settings.general.userNamePlaceholder}
              value={local.userName ?? ''}
              onChange={(e) => update({ userName: e.target.value }, 300)}
              onKeyDown={handleUserNameKeyDown}
              style={{ paddingRight: local.userName ? 30 : 10 }}
            />
            {Boolean(local.userName) && (
              <button
                type="button"
                onClick={() => update({ userName: '' })}
                style={{
                  position: 'absolute',
                  right: 8,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: 2,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: 0.7
                }}
                title={t.settings.general.clearName}
                aria-label={t.settings.general.clearName}
              >
                <X size={14} />
              </button>
            )}
          </div>
          <div className="form-hint" style={{ marginTop: 4 }}>
            {t.settings.general.userNameHint}
          </div>
        </div>

        <div style={{ borderTop: '1px solid var(--border-muted)', paddingTop: 12 }}>
          <label
            className="toggle"
            style={{
              margin: 0,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              cursor: 'pointer',
              userSelect: 'none'
            }}
          >
            <Toggle
              checked={local.showWelcomeGreeting !== false}
              onChange={(next) => update({ showWelcomeGreeting: next })}
              label={t.settings.general.showWelcomeGreeting}
            />
            <div>
              <span style={{ fontSize: 13, color: 'var(--text-primary)', display: 'block' }}>
                {t.settings.general.showWelcomeGreeting}
              </span>
              <span className="form-hint" style={{ marginTop: 2, display: 'block' }}>
                {t.settings.general.showWelcomeGreetingHint}
              </span>
            </div>
          </label>
        </div>
      </div>

      <div className="settings-card">
        <CardTitle icon={RefreshCw} accent={TAB_META.general.accent}>
          {t.settings.general.pollingTitle}
        </CardTitle>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 14
          }}
        >
          <label
            htmlFor="settings-polling-interval"
            style={{ fontSize: 13, color: 'var(--text-primary)' }}
          >
            {t.settings.general.pollingInterval}
          </label>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <input
              id="settings-polling-interval"
              className="form-input"
              style={{ width: 64, textAlign: 'center', padding: '4px 6px' }}
              type="number"
              min={1}
              max={1440}
              aria-invalid={numericErrors.polling || undefined}
              aria-describedby={numericErrors.polling ? 'settings-polling-error' : undefined}
              value={local.pollingInterval}
              onChange={(e) => {
                const raw = e.target.value
                const val = Number(raw)
                if (raw.trim() === '' || !Number.isFinite(val) || val < 1 || val > 1440) {
                  setNumericError('polling', true)
                  return
                }
                setNumericError('polling', false)
                update({ pollingInterval: Math.round(val) }, 300)
              }}
            />
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>min</span>
          </div>
        </div>
        {numericErrors.polling && (
          <p
            id="settings-polling-error"
            className="settings-field-error"
            role="alert"
            style={{ margin: '-8px 0 12px' }}
          >
            {t.settings.invalidNumber}
          </p>
        )}

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            borderTop: '1px solid var(--border-muted)',
            paddingTop: 12
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap'
            }}
          >
            <label
              className="toggle"
              style={{
                margin: 0,
                flex: 1,
                minWidth: 200,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 10,
                cursor: 'pointer'
              }}
            >
              <Toggle
                checked={local.fetchOnStartup !== false}
                onChange={(next) => update({ fetchOnStartup: next })}
                label={t.settings.general.fetchOnStartup}
              />
              <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                {t.settings.general.fetchOnStartup}
              </span>
            </label>
            <select
              className="form-select"
              aria-label={t.settings.general.fetchOnStartup}
              disabled={local.fetchOnStartup === false}
              value={local.fetchOnStartupDelay ?? 15}
              onChange={(e) => update({ fetchOnStartupDelay: Number(e.target.value) })}
              style={{
                width: 'auto',
                minWidth: 140,
                padding: '4px 8px',
                fontSize: 12,
                opacity: local.fetchOnStartup === false ? 0.45 : 1
              }}
            >
              <option value={0}>{t.settings.general.fetchOnStartupDelays.s0}</option>
              <option value={5}>{t.settings.general.fetchOnStartupDelays.s5}</option>
              <option value={10}>{t.settings.general.fetchOnStartupDelays.s10}</option>
              <option value={15}>{t.settings.general.fetchOnStartupDelays.s15}</option>
              <option value={30}>{t.settings.general.fetchOnStartupDelays.s30}</option>
              <option value={60}>{t.settings.general.fetchOnStartupDelays.m1}</option>
              <option value={120}>{t.settings.general.fetchOnStartupDelays.m2}</option>
              <option value={300}>{t.settings.general.fetchOnStartupDelays.m5}</option>
            </select>
          </div>

          <label
            className="toggle"
            style={{
              margin: 0,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              cursor: 'pointer',
              userSelect: 'none'
            }}
          >
            <Toggle
              checked={Boolean(local.pollOnlyWhenUnfocused)}
              onChange={(next) => update({ pollOnlyWhenUnfocused: next })}
              label={t.settings.general.pollOnlyWhenUnfocused}
            />
            <span style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.3 }}>
              {t.settings.general.pollOnlyWhenUnfocused}
            </span>
          </label>
          <p className="settings-card-hint" style={{ margin: '6px 0 0 46px' }}>
            {t.settings.general.pollOnlyWhenUnfocusedHint}
          </p>
        </div>
      </div>

      <div className="settings-card">
        <CardTitle icon={Search} accent={TAB_META.general.accent}>
          {t.settings.general.searchTitle}
        </CardTitle>
        <label
          className="toggle"
          style={{
            margin: 0,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 10,
            cursor: 'pointer',
            userSelect: 'none'
          }}
        >
          <Toggle
            checked={local.instantSearch !== false}
            onChange={(next) => update({ instantSearch: next })}
            label={t.settings.general.instantSearch}
          />
          <span style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.3 }}>
            {t.settings.general.instantSearch}
          </span>
        </label>
        <p className="settings-card-hint" style={{ margin: '6px 0 0 46px' }}>
          {t.settings.general.instantSearchHint}
        </p>
      </div>

      <div className="settings-card">
        <CardTitle icon={BookOpen} accent={TAB_META.general.accent}>
          {t.settings.general.readingTitle}
        </CardTitle>
        <label
          className="toggle"
          style={{
            margin: 0,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 10,
            cursor: 'pointer',
            userSelect: 'none'
          }}
        >
          <Toggle
            checked={local.selectionToolbarEnabled !== false}
            onChange={(next) => update({ selectionToolbarEnabled: next })}
            label={t.settings.general.selectionToolbar}
          />
          <span style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.3 }}>
            {t.settings.general.selectionToolbar}
          </span>
        </label>
        <p className="settings-card-hint" style={{ margin: '6px 0 0 46px' }}>
          {t.settings.general.selectionToolbarHint}
        </p>

        <label
          className="toggle"
          style={{
            margin: '14px 0 0',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 10,
            cursor: 'pointer',
            userSelect: 'none'
          }}
        >
          <Toggle
            checked={Boolean(local.autoPlayYouTube)}
            onChange={(next) => update({ autoPlayYouTube: next })}
            label={t.settings.general.autoPlayYouTube}
          />
          <span style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.3 }}>
            {t.settings.general.autoPlayYouTube}
          </span>
        </label>
        <p className="settings-card-hint" style={{ margin: '6px 0 0 46px' }}>
          {t.settings.general.autoPlayYouTubeHint}
        </p>
      </div>

      <div className="settings-card">
        <CardTitle icon={ExternalLink} accent={TAB_META.general.accent}>
          {t.settings.general.linksOpenIn}
        </CardTitle>
        <p className="settings-card-hint">{t.settings.general.linksOpenInHint}</p>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <select
            className="form-select"
            aria-label={t.settings.general.linksOpenIn}
            value={
              !local.customBrowserPath
                ? 'default'
                : detectedBrowsers.some(
                      (b) => b.path.toLowerCase() === local.customBrowserPath.toLowerCase()
                    )
                  ? local.customBrowserPath
                  : 'custom'
            }
            onChange={async (e) => {
              const val = e.target.value
              if (val === 'default') {
                update({ customBrowserPath: '' })
                return
              }
              if (val === 'custom') {
                const path = await window.api.pickBrowser()
                if (path) update({ customBrowserPath: path })
                return
              }
              update({ customBrowserPath: val })
            }}
            style={{ flex: 1 }}
          >
            <option value="default">{t.settings.general.openOptions.default}</option>
            {detectedBrowsers.length > 0 && (
              <optgroup label={t.settings.general.openOptions.detectedGroup}>
                {detectedBrowsers.map((b) => (
                  <option key={b.path} value={b.path}>
                    {b.name}
                  </option>
                ))}
              </optgroup>
            )}
            <option value="custom">{t.settings.general.openOptions.other}</option>
          </select>
          <Tooltip label={t.settings.general.pickTooltip} placement="bottom">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={async () => {
                const path = await window.api.pickBrowser()
                if (path) update({ customBrowserPath: path })
              }}
              style={{
                fontSize: 12,
                padding: '4px 10px',
                color: 'var(--accent)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--bg-2)',
                cursor: 'pointer'
              }}
            >
              {t.settings.general.pickBtn}
            </button>
          </Tooltip>
        </div>
        {local.customBrowserPath && (
          <div
            style={{
              fontSize: 11,
              color: 'var(--text-muted)',
              marginTop: 8,
              wordBreak: 'break-all'
            }}
          >
            {local.customBrowserPath}
          </div>
        )}
      </div>

      <div className="settings-card">
        <CardTitle icon={Layers} accent={TAB_META.general.accent}>
          {t.settings.general.articleTabsTitle}
        </CardTitle>
        <p className="settings-card-hint">{t.settings.general.articleTabsHint}</p>
        <label className="toggle" style={{ marginBottom: 14 }}>
          <Toggle
            checked={local.openArticlesInTabs !== false}
            onChange={(next) => {
              update({ openArticlesInTabs: next })
              if (!next) {
                useTabsStore.getState().closeAllTabs()
              }
            }}
            label={t.settings.general.openArticlesInTabs}
          />
          <span style={{ fontSize: 13, color: 'var(--text-primary)' }}>
            {t.settings.general.openArticlesInTabs}
          </span>
        </label>

        <div
          style={{
            opacity: local.openArticlesInTabs !== false ? 1 : 0.45,
            pointerEvents: local.openArticlesInTabs !== false ? 'auto' : 'none',
            transition: 'opacity 0.2s ease'
          }}
        >
          <div style={{ fontSize: 13, color: 'var(--text-primary)', marginBottom: 4 }}>
            {t.settings.general.articleTabsSession}
          </div>
          <div
            className="form-hint"
            style={{ marginTop: 0, marginBottom: 10, fontSize: 12, lineHeight: 1.45 }}
          >
            {t.settings.general.articleTabsSessionHint}
          </div>
          <select
            className="form-select"
            aria-label={t.settings.general.articleTabsSession}
            disabled={local.openArticlesInTabs === false}
            value={local.articleTabsSession || 'restore'}
            onChange={(e) => update({ articleTabsSession: e.target.value as 'restore' | 'clean' })}
            style={{ width: '100%', fontSize: 12 }}
          >
            <option value="restore">{t.settings.general.articleTabsSessionRestore}</option>
            <option value="clean">{t.settings.general.articleTabsSessionClean}</option>
          </select>
        </div>
      </div>

      <div className="settings-card">
        <CardTitle icon={Power} accent={TAB_META.general.accent}>
          {t.settings.general.systemTitle}
        </CardTitle>
        <p className="settings-card-hint">{t.settings.general.systemHint}</p>
        <label className="toggle">
          <Toggle
            checked={Boolean(local.autoStart)}
            onChange={(next) => update({ autoStart: next })}
            label={t.settings.general.startWithWindows}
          />
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            {t.settings.general.startWithWindows}
          </span>
        </label>
        <label className={`toggle ${!local.autoStart ? 'disabled' : ''}`}>
          <Toggle
            checked={Boolean(local.startMinimized && local.autoStart)}
            onChange={(next) => update({ startMinimized: next })}
            label={t.settings.general.startMinimized}
            disabled={!local.autoStart}
          />
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            {t.settings.general.startMinimized}
            {!local.autoStart && (
              <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 6 }}>
                {t.settings.general.requiresStartWithWindows}
              </span>
            )}
          </span>
        </label>
        <label className="toggle" style={{ marginBottom: 0 }}>
          <Toggle
            checked={Boolean(local.minimizeToTray)}
            onChange={(next) => update({ minimizeToTray: next, closeChoiceRemembered: true })}
            label={t.settings.general.minimizeToTray}
          />
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            {t.settings.general.minimizeToTray}
          </span>
          {local.closeChoiceRemembered && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ marginLeft: 'auto', fontSize: 11, padding: '3px 8px' }}
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                update({ closeChoiceRemembered: false })
              }}
            >
              {t.settings.general.resetCloseChoice}
            </button>
          )}
        </label>
        <div className="toggle" style={{ marginTop: 12, marginBottom: 0 }}>
          <Toggle
            checked={Boolean(local.autoUpdate)}
            onChange={(next) => update({ autoUpdate: next })}
            label={t.about.autoUpdates}
            describedBy="settings-update-notifications-desc"
          />
          <div>
            <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' }}>
              {t.about.autoUpdates}
            </div>
            <div
              id="settings-update-notifications-desc"
              style={{ fontSize: 11, color: 'var(--text-secondary)' }}
            >
              {t.about.autoUpdatesHint}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
