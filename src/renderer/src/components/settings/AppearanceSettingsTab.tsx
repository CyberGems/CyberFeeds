import { LayoutDashboard, Monitor, Palette, Sparkles, Type } from 'lucide-react'
import Toggle from '../Toggle'
import Tooltip from '../Tooltip'
import { CardTitle } from './shared'
import { TAB_META } from './meta'
import { useSettingsStore } from '../../store/settings.store'
import {
  INTERFACE_SCALE_MAX,
  INTERFACE_SCALE_MIN,
  INTERFACE_SCALE_STEP,
  interfaceScaleToZoomFactor,
  normalizeInterfaceScale
} from '@shared/interface-scale'
import { TINTS, getTint } from '@shared/tints'
import { applyTint } from '../../lib/apply-tint'
import type { AppSettings } from '../../types'
import type { TintId } from '@shared/tints'
import type { SettingsTabContext } from './types'

export function AppearanceSettingsTab({ ctx }: { ctx: SettingsTabContext }): JSX.Element {
  const { local, peekTimer, startPeeking, t, themes, update } = ctx

  return (
    <>
      <div className="settings-card">
        <CardTitle icon={Palette} accent={TAB_META.appearance.accent}>
          {t.settings.general.theme}
        </CardTitle>
        <p className="settings-card-hint">{t.settings.general.themeHint}</p>
        <div className="theme-picker" role="radiogroup" aria-label={t.settings.general.theme}>
          {themes.map((theme) => {
            const tintEntry = getTint(local.tint)
            const previewAccent = theme.id === 'light' ? tintEntry.light : tintEntry.dark
            return (
              <button
                key={theme.id}
                type="button"
                role="radio"
                aria-checked={local.theme === theme.id}
                className={`theme-option${local.theme === theme.id ? ' is-active' : ''}`}
                onClick={() => {
                  document.documentElement.setAttribute('data-theme', theme.id)
                  // The tint has one value per face, so switching the theme
                  // repaints the accent as well.
                  applyTint(document.documentElement, local.tint, theme.id)
                  try {
                    localStorage.setItem('cyberfeeds-theme', theme.id)
                  } catch {
                    /* ignore */
                  }
                  update({ theme: theme.id })
                }}
              >
                <span
                  className="theme-preview"
                  data-theme={theme.id}
                  style={{ '--preview-accent': previewAccent } as React.CSSProperties}
                  aria-hidden="true"
                >
                  <span className="theme-preview-rail" />
                  <span className="theme-preview-body">
                    <span className="theme-preview-line" />
                    <span className="theme-preview-line theme-preview-line--dim" />
                    <span className="theme-preview-chip" />
                  </span>
                </span>
                <span className="theme-option-label">{theme.label}</span>
              </button>
            )
          })}
        </div>
        <div className="appearance-card-divider" />

        <CardTitle icon={Palette} accent={TAB_META.appearance.accent}>
          {t.settings.general.tint}
        </CardTitle>
        <div className="tint-picker" role="radiogroup" aria-label={t.settings.general.tint}>
          {TINTS.map((tint) => (
            <Tooltip key={tint.id} label={t.settings.general.tints[tint.id]} placement="top">
              <button
                type="button"
                role="radio"
                aria-checked={local.tint === tint.id}
                aria-label={t.settings.general.tints[tint.id]}
                className={`tint-option${local.tint === tint.id ? ' is-active' : ''}`}
                data-tint={tint.id}
                onClick={() => {
                  applyTint(document.documentElement, tint.id, local.theme)
                  update({ tint: tint.id as TintId })
                }}
              >
                <span
                  className="tint-swatch"
                  style={
                    {
                      '--tint-swatch-dark': tint.dark,
                      '--tint-swatch-light': tint.light
                    } as React.CSSProperties
                  }
                  aria-hidden="true"
                />
              </button>
            </Tooltip>
          ))}
        </div>
        <p className="settings-card-hint tint-hint">{t.settings.general.tintHint}</p>
      </div>

      <div className="settings-card">
        <CardTitle icon={LayoutDashboard} accent={TAB_META.appearance.accent}>
          {t.settings.general.layout}
        </CardTitle>
        <p className="settings-card-hint">{t.settings.general.layoutHint}</p>
        <select
          className="form-select"
          aria-label={t.settings.general.layout}
          value={local.layout}
          onChange={(e) => update({ layout: e.target.value as AppSettings['layout'] })}
        >
          <option value="three-panel">{t.settings.general.layouts.threePanel}</option>
          <option value="two-panel">{t.settings.general.layouts.twoPanel}</option>
          <option value="one-panel">{t.settings.general.layouts.onePanel}</option>
          <option value="horizontal-split">{t.settings.general.layouts.horizontalSplit}</option>
        </select>
        <label className="toggle" style={{ marginTop: 12, marginBottom: 0 }}>
          <Toggle
            checked={Boolean(local.showArticleThumbnails)}
            onChange={(next) => update({ showArticleThumbnails: next })}
            label={t.settings.general.showThumbnails}
          />
          <span className="form-label">{t.settings.general.showThumbnails}</span>
        </label>
      </div>

      <div className="settings-card">
        <CardTitle icon={Monitor} accent={TAB_META.appearance.accent}>
          {t.settings.fontSizes.interfaceScaleTitle}
        </CardTitle>
        <div className="form-group" style={{ marginBottom: 8 }}>
          <label className="form-label" htmlFor="settings-interface-scale">
            {t.settings.fontSizes.interfaceScale.replace(
              '{size}',
              String(normalizeInterfaceScale(local.interfaceScale))
            )}
          </label>
          <input
            id="settings-interface-scale"
            type="range"
            min={INTERFACE_SCALE_MIN}
            max={INTERFACE_SCALE_MAX}
            step={INTERFACE_SCALE_STEP}
            value={normalizeInterfaceScale(local.interfaceScale)}
            onPointerDown={(e) => startPeeking(e.currentTarget)}
            onMouseDown={(e) => startPeeking(e.currentTarget)}
            onTouchStart={(e) => startPeeking(e.currentTarget)}
            onInput={(e) => startPeeking(e.currentTarget)}
            onKeyDown={(e) => {
              if (
                [
                  'ArrowLeft',
                  'ArrowRight',
                  'ArrowUp',
                  'ArrowDown',
                  'PageUp',
                  'PageDown',
                  'Home',
                  'End'
                ].includes(e.key)
              ) {
                startPeeking(e.currentTarget)
              }
            }}
            onBlur={(e) => {
              const overlay = e.currentTarget.closest('.panel-overlay')
              if (overlay) {
                if (peekTimer.current) clearTimeout(peekTimer.current)
                overlay.classList.remove('is-peeking')
              }
            }}
            onChange={(e) => {
              const scale = normalizeInterfaceScale(e.target.value)
              window.api.setZoomFactor(interfaceScaleToZoomFactor(scale))
              update({ interfaceScale: scale }, 400)
            }}
            style={{ width: '100%' }}
          />
        </div>
        <p className="settings-card-hint" style={{ marginBottom: 0 }}>
          {t.settings.fontSizes.interfaceScaleHint}
        </p>
      </div>

      <div className="settings-card">
        <CardTitle icon={Type} accent={TAB_META.appearance.accent}>
          {t.settings.fontSizes.title}
        </CardTitle>
        <p className="settings-card-hint">{t.settings.fontSizes.explanation}</p>
        <div className="form-group">
          <label className="form-label" htmlFor="settings-sidebar-font-size">
            {t.settings.fontSizes.sidebar.replace('{size}', String(local.sidebarFontSize ?? 13))}
          </label>
          <input
            id="settings-sidebar-font-size"
            type="range"
            min={10}
            max={16}
            step={1}
            value={local.sidebarFontSize ?? 13}
            onPointerDown={(e) => startPeeking(e.currentTarget)}
            onMouseDown={(e) => startPeeking(e.currentTarget)}
            onTouchStart={(e) => startPeeking(e.currentTarget)}
            onInput={(e) => startPeeking(e.currentTarget)}
            onKeyDown={(e) => {
              if (
                [
                  'ArrowLeft',
                  'ArrowRight',
                  'ArrowUp',
                  'ArrowDown',
                  'PageUp',
                  'PageDown',
                  'Home',
                  'End'
                ].includes(e.key)
              ) {
                startPeeking(e.currentTarget)
              }
            }}
            onBlur={(e) => {
              const overlay = e.currentTarget.closest('.panel-overlay')
              if (overlay) {
                if (peekTimer.current) clearTimeout(peekTimer.current)
                overlay.classList.remove('is-peeking')
              }
            }}
            onChange={(e) => {
              const v = Number(e.target.value)
              document.documentElement.style.setProperty('--sidebar-font-size', `${v}px`)
              update({ sidebarFontSize: v }, 400)
            }}
            style={{ width: '100%' }}
          />
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label" htmlFor="settings-list-font-size">
            {t.settings.fontSizes.articleList.replace('{size}', String(local.listFontSize ?? 13))}
          </label>
          <input
            id="settings-list-font-size"
            type="range"
            min={10}
            max={16}
            step={1}
            value={local.listFontSize ?? 13}
            onPointerDown={(e) => startPeeking(e.currentTarget)}
            onMouseDown={(e) => startPeeking(e.currentTarget)}
            onTouchStart={(e) => startPeeking(e.currentTarget)}
            onInput={(e) => startPeeking(e.currentTarget)}
            onKeyDown={(e) => {
              if (
                [
                  'ArrowLeft',
                  'ArrowRight',
                  'ArrowUp',
                  'ArrowDown',
                  'PageUp',
                  'PageDown',
                  'Home',
                  'End'
                ].includes(e.key)
              ) {
                startPeeking(e.currentTarget)
              }
            }}
            onBlur={(e) => {
              const overlay = e.currentTarget.closest('.panel-overlay')
              if (overlay) {
                if (peekTimer.current) clearTimeout(peekTimer.current)
                overlay.classList.remove('is-peeking')
              }
            }}
            onChange={(e) => {
              const v = Number(e.target.value)
              document.documentElement.style.setProperty('--list-font-size', `${v}px`)
              update({ listFontSize: v }, 400)
            }}
            style={{ width: '100%' }}
          />
        </div>
        <div className="form-group" style={{ marginTop: 14, marginBottom: 0 }}>
          <label className="form-label" htmlFor="settings-reader-font-size">
            {t.settings.fontSizes.reader.replace('{size}', String(local.readingFontSize ?? 16))}
          </label>
          <input
            id="settings-reader-font-size"
            type="range"
            min={12}
            max={24}
            step={1}
            value={local.readingFontSize ?? 16}
            onChange={(e) => {
              const size = Number(e.target.value)
              useSettingsStore.setState((state) => ({
                settings: { ...state.settings, readingFontSize: size }
              }))
              update({ readingFontSize: size }, 400)
            }}
            style={{ width: '100%' }}
          />
          <p
            className="reader-font-preview"
            style={{
              fontSize: `${local.readingFontSize ?? 16}px`,
              lineHeight: local.readingLineHeight ?? 1.7
            }}
          >
            {t.settings.fontSizes.readerPreview}
          </p>
        </div>
      </div>

      <div className="settings-card">
        <CardTitle icon={Sparkles} accent={TAB_META.appearance.accent}>
          {t.settings.general.suitePromoTitle}
        </CardTitle>
        <p className="settings-card-hint">{t.settings.general.suitePromoHint}</p>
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
            checked={local.showSuitePromo !== false}
            onChange={(next) => update({ showSuitePromo: next })}
            label={t.settings.general.showSuitePromo}
          />
          <div>
            <span className="settings-row-label" style={{ display: 'block' }}>
              {t.settings.general.showSuitePromo}
            </span>
            <span className="form-hint" style={{ marginTop: 2, display: 'block' }}>
              {t.settings.general.showSuitePromoHint}
            </span>
          </div>
        </label>
      </div>
    </>
  )
}
