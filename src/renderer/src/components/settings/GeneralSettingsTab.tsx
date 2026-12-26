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
import Tooltip from '../Tooltip'
import { CardTitle, NumberField, ToggleRow } from './shared'
import { TAB_META } from './meta'
import { useTabsStore } from '../../store/tabs.store'
import { DEFAULT_LANGUAGE, isSupportedLanguage, LANGUAGE_OPTIONS } from '@shared/languages'
import type { SettingsTabContext } from './types'

export function GeneralSettingsTab({ ctx }: { ctx: SettingsTabContext }): JSX.Element {
  const { detectedBrowsers, handleUserNameKeyDown, local, t, update, userNameInputRef } = ctx

  return (
    <>
      <div className="settings-card">
        <CardTitle icon={Languages} accent={TAB_META.general.accent}>
          {t.settings.general.language}
        </CardTitle>
        <p className="settings-card-hint">{t.settings.general.languageHint}</p>
        <div className="form-group settings-mb-0">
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
          <div className="form-group settings-mb-0">
            <p className="form-hint settings-preview-hint">{t.onboarding.settingsPreviewHint}</p>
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
        <div className="form-group settings-mb-14">
          <div className="settings-label-row">
            <label className="form-label" htmlFor="settings-username">
              {t.settings.general.userName}
            </label>
            <div className="settings-btn-group">
              {Boolean(local.userName && local.userName.trim()) && (
                <button
                  type="button"
                  className="btn btn-ghost btn-xs btn-xs-muted"
                  onClick={() => update({ userName: '' })}
                  title={t.settings.general.leaveNameEmpty}
                >
                  {t.settings.general.leaveNameEmpty}
                </button>
              )}
              {local.userName !== t.settings.general.defaultUserName && (
                <button
                  type="button"
                  className="btn btn-ghost btn-xs btn-xs-muted"
                  onClick={() => update({ userName: t.settings.general.defaultUserName })}
                  title={t.settings.general.useDefaultUserName}
                >
                  {t.settings.general.useDefaultUserName}
                </button>
              )}
            </div>
          </div>
          <div className={`settings-input-wrap${local.userName ? ' has-clear' : ''}`}>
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
            />
            {Boolean(local.userName) && (
              <button
                type="button"
                onClick={() => update({ userName: '' })}
                className="settings-input-clear"
                title={t.settings.general.clearName}
                aria-label={t.settings.general.clearName}
              >
                <X size={14} />
              </button>
            )}
          </div>
          <div className="form-hint settings-mt-4">{t.settings.general.userNameHint}</div>
        </div>

        <div className="settings-divider-top">
          <ToggleRow
            checked={local.showWelcomeGreeting !== false}
            onChange={(next) => update({ showWelcomeGreeting: next })}
            label={t.settings.general.showWelcomeGreeting}
            labelClassName="settings-row-label"
            hint={t.settings.general.showWelcomeGreetingHint}
          />
        </div>
      </div>

      <div className="settings-card">
        <CardTitle icon={RefreshCw} accent={TAB_META.general.accent}>
          {t.settings.general.pollingTitle}
        </CardTitle>
        <NumberField
          id="settings-polling-interval"
          layout="row"
          compact
          unit="min"
          min={1}
          max={1440}
          integer
          label={t.settings.general.pollingInterval}
          value={local.pollingInterval}
          errorMessage={t.settings.invalidNumber}
          onCommit={(value) => update({ pollingInterval: value }, 300)}
        />

        <div className="settings-divider-top settings-stack-12">
          <ToggleRow
            checked={local.fetchOnStartup !== false}
            onChange={(next) => update({ fetchOnStartup: next })}
            label={t.settings.general.fetchOnStartup}
            trailing={
              <select
                className="form-select settings-select-inline"
                aria-label={t.settings.general.fetchOnStartup}
                disabled={local.fetchOnStartup === false}
                value={local.fetchOnStartupDelay ?? 15}
                onChange={(e) => update({ fetchOnStartupDelay: Number(e.target.value) })}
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
            }
          />
          <ToggleRow
            checked={Boolean(local.pollOnlyWhenUnfocused)}
            onChange={(next) => update({ pollOnlyWhenUnfocused: next })}
            label={t.settings.general.pollOnlyWhenUnfocused}
            hint={t.settings.general.pollOnlyWhenUnfocusedHint}
          />
        </div>
      </div>

      <div className="settings-card">
        <CardTitle icon={Search} accent={TAB_META.general.accent}>
          {t.settings.general.searchTitle}
        </CardTitle>
        <ToggleRow
          checked={local.instantSearch !== false}
          onChange={(next) => update({ instantSearch: next })}
          label={t.settings.general.instantSearch}
          hint={t.settings.general.instantSearchHint}
        />
      </div>

      <div className="settings-card">
        <CardTitle icon={BookOpen} accent={TAB_META.general.accent}>
          {t.settings.general.readingTitle}
        </CardTitle>
        <div className="settings-stack-14">
          <ToggleRow
            checked={local.selectionToolbarEnabled !== false}
            onChange={(next) => update({ selectionToolbarEnabled: next })}
            label={t.settings.general.selectionToolbar}
            hint={t.settings.general.selectionToolbarHint}
          />
          <ToggleRow
            checked={Boolean(local.autoPlayYouTube)}
            onChange={(next) => update({ autoPlayYouTube: next })}
            label={t.settings.general.autoPlayYouTube}
            hint={t.settings.general.autoPlayYouTubeHint}
          />
        </div>
      </div>

      <div className="settings-card">
        <CardTitle icon={ExternalLink} accent={TAB_META.general.accent}>
          {t.settings.general.linksOpenIn}
        </CardTitle>
        <p className="settings-card-hint">{t.settings.general.linksOpenInHint}</p>
        <div className="settings-btn-row">
          <select
            className="form-select settings-flex-1"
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
              className="btn btn-ghost btn-browser-pick"
              onClick={async () => {
                const path = await window.api.pickBrowser()
                if (path) update({ customBrowserPath: path })
              }}
            >
              {t.settings.general.pickBtn}
            </button>
          </Tooltip>
        </div>
        {local.customBrowserPath && (
          <div className="form-hint settings-path-hint">{local.customBrowserPath}</div>
        )}
      </div>

      <div className="settings-card">
        <CardTitle icon={Layers} accent={TAB_META.general.accent}>
          {t.settings.general.articleTabsTitle}
        </CardTitle>
        <p className="settings-card-hint">{t.settings.general.articleTabsHint}</p>
        <ToggleRow
          className="settings-mb-14"
          checked={local.openArticlesInTabs !== false}
          onChange={(next) => {
            update({ openArticlesInTabs: next })
            if (!next) {
              useTabsStore.getState().closeAllTabs()
            }
          }}
          label={t.settings.general.openArticlesInTabs}
          labelClassName="settings-row-label"
        />

        <div
          className={`settings-subgroup${local.openArticlesInTabs === false ? ' is-disabled' : ''}`}
        >
          <div className="settings-row-label settings-mb-4">
            {t.settings.general.articleTabsSession}
          </div>
          <div className="form-hint settings-subgroup-hint">
            {t.settings.general.articleTabsSessionHint}
          </div>
          <select
            className="form-select settings-select-block"
            aria-label={t.settings.general.articleTabsSession}
            disabled={local.openArticlesInTabs === false}
            value={local.articleTabsSession || 'restore'}
            onChange={(e) => update({ articleTabsSession: e.target.value as 'restore' | 'clean' })}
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
        <div className="settings-stack-12">
          <ToggleRow
            checked={Boolean(local.autoStart)}
            onChange={(next) => update({ autoStart: next })}
            label={t.settings.general.startWithWindows}
          />
          <ToggleRow
            checked={Boolean(local.startMinimized && local.autoStart)}
            onChange={(next) => update({ startMinimized: next })}
            label={t.settings.general.startMinimized}
            disabled={!local.autoStart}
            labelSuffix={
              !local.autoStart ? (
                <span className="form-hint settings-label-suffix">
                  {t.settings.general.requiresStartWithWindows}
                </span>
              ) : undefined
            }
          />
          <ToggleRow
            checked={Boolean(local.minimizeToTray)}
            onChange={(next) => update({ minimizeToTray: next, closeChoiceRemembered: true })}
            label={t.settings.general.minimizeToTray}
            trailing={
              local.closeChoiceRemembered ? (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm settings-trailing-btn"
                  onClick={() => update({ closeChoiceRemembered: false })}
                >
                  {t.settings.general.resetCloseChoice}
                </button>
              ) : undefined
            }
          />
          <ToggleRow
            checked={Boolean(local.autoUpdate)}
            onChange={(next) => update({ autoUpdate: next })}
            label={t.about.autoUpdates}
            labelClassName="settings-row-label"
            hint={t.about.autoUpdatesHint}
          />
        </div>
      </div>
    </>
  )
}
