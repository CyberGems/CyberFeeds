import {
  Check,
  LayoutDashboard,
  Monitor,
  Palette,
  SlidersHorizontal,
  Sparkles,
  Type
} from 'lucide-react'
import Tooltip from '../Tooltip'
import { CardTitle, ToggleRow } from './shared'
import { TAB_META } from './meta'
import { useSettingsStore } from '../../store/settings.store'
import { moveRadioGroupFocus, radioTabIndex } from '../../lib/keyboard-nav'
import { sliderPeekHandlers } from '../../lib/slider-peek'
import {
  INTERFACE_SCALE_MAX,
  INTERFACE_SCALE_MIN,
  INTERFACE_SCALE_STEP,
  interfaceScaleToZoomFactor,
  normalizeInterfaceScale
} from '@shared/interface-scale'
import { TINTS, normalizeColorIntensity, tintSwatchColor, type TintId } from '@shared/tints'
import { THEME_IDS, type ThemeId } from '@shared/themes'
import { applyTint } from '../../lib/apply-tint'
import type { AppSettings } from '../../types'
import type { SettingsTabContext } from './types'

const INTENSITY_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'PageUp',
  'PageDown',
  'Home',
  'End'
])

export function AppearanceSettingsTab({ ctx }: { ctx: SettingsTabContext }): JSX.Element {
  const { local, localRef, appearancePeek, t, update } = ctx
  const peekHandlers = sliderPeekHandlers(appearancePeek)
  const themes: Array<{ id: ThemeId; label: string }> = THEME_IDS.map((id) => ({
    id,
    label: t.settings.general.themes[id]
  }))
  const hasCheckedTheme = themes.some((theme) => theme.id === local.theme)
  const hasCheckedTint = TINTS.some((tint) => tint.id === local.tint)
  const intensity = normalizeColorIntensity(local.colorIntensity)

  const commitIntensity = (raw: string | number): void => {
    const value = normalizeColorIntensity(raw)
    const current = localRef.current
    applyTint(document.documentElement, current.tint, current.theme, value)
    update({ colorIntensity: value })
  }

  return (
    <>
      <div className="settings-card">
        <CardTitle icon={Palette} accent={TAB_META.appearance.accent}>
          {t.settings.general.theme}
        </CardTitle>
        <p className="settings-card-hint">{t.settings.general.themeHint}</p>
        <div
          className="theme-picker"
          role="radiogroup"
          aria-label={t.settings.general.theme}
          onKeyDown={(e) => moveRadioGroupFocus(e)}
        >
          {themes.map((theme, index) => {
            const previewAccent = tintSwatchColor(local.tint, theme.id, intensity)
            return (
              <button
                key={theme.id}
                type="button"
                role="radio"
                aria-checked={local.theme === theme.id}
                tabIndex={radioTabIndex(local.theme === theme.id, !hasCheckedTheme && index === 0)}
                className={`theme-option${local.theme === theme.id ? ' is-active' : ''}`}
                onClick={(e) => {
                  appearancePeek.start(e.currentTarget)
                  document.documentElement.setAttribute('data-theme', theme.id)
                  // The tint has one value per face, so switching the theme
                  // repaints the accent as well.
                  applyTint(document.documentElement, local.tint, theme.id, intensity)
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
        <p className="settings-card-hint">{t.settings.general.tintHint}</p>
        <div
          className="tint-picker"
          role="radiogroup"
          aria-label={t.settings.general.tint}
          onKeyDown={(e) => moveRadioGroupFocus(e)}
        >
          {TINTS.map((tint, index) => (
            <Tooltip key={tint.id} label={t.settings.general.tints[tint.id]} placement="top">
              <button
                type="button"
                role="radio"
                aria-checked={local.tint === tint.id}
                tabIndex={radioTabIndex(local.tint === tint.id, !hasCheckedTint && index === 0)}
                aria-label={t.settings.general.tints[tint.id]}
                className={`tint-option${local.tint === tint.id ? ' is-active' : ''}`}
                data-tint={tint.id}
                onClick={(e) => {
                  appearancePeek.start(e.currentTarget)
                  applyTint(document.documentElement, tint.id, local.theme, intensity)
                  update({ tint: tint.id as TintId })
                }}
              >
                <span
                  className="tint-swatch"
                  style={
                    {
                      '--tint-swatch': tintSwatchColor(tint.id, local.theme, intensity)
                    } as React.CSSProperties
                  }
                  aria-hidden="true"
                >
                  {local.tint === tint.id && (
                    <Check size={14} className="tint-check" aria-hidden="true" />
                  )}
                </span>
              </button>
            </Tooltip>
          ))}
        </div>
        <div className="appearance-card-divider" />

        <CardTitle icon={SlidersHorizontal} accent={TAB_META.appearance.accent}>
          {t.settings.general.intensity}
        </CardTitle>
        <p className="settings-card-hint">{t.settings.general.intensityHint}</p>
        <div className="form-group settings-mb-0">
          <div className="settings-label-row">
            <label className="form-label" htmlFor="settings-accent-intensity">
              {t.settings.general.intensityRow}
            </label>
            <output className="intensity-value">{intensity}%</output>
          </div>
          <input
            id="settings-accent-intensity"
            className="settings-range"
            type="range"
            min={0}
            max={100}
            step={5}
            value={intensity}
            aria-label={t.settings.general.intensity}
            aria-valuetext={`${intensity}%`}
            {...peekHandlers}
            onChange={(e) => {
              const value = normalizeColorIntensity(e.target.value)
              applyTint(document.documentElement, local.tint, local.theme, value)
              update({ colorIntensity: value }, 400)
            }}
            onPointerUp={(e) => commitIntensity(e.currentTarget.value)}
            onKeyUp={(e) => {
              if (INTENSITY_KEYS.has(e.key)) commitIntensity(e.currentTarget.value)
            }}
          />
          <div className="intensity-scale" aria-hidden="true">
            <span>{t.settings.general.intensitySoft}</span>
            <span>{t.settings.general.intensityMax}</span>
          </div>
        </div>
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
        <ToggleRow
          className="settings-mt-12"
          checked={Boolean(local.showArticleThumbnails)}
          onChange={(next) => update({ showArticleThumbnails: next })}
          label={t.settings.general.showThumbnails}
        />
      </div>

      <div className="settings-card">
        <CardTitle icon={Monitor} accent={TAB_META.appearance.accent}>
          {t.settings.fontSizes.interfaceScaleTitle}
        </CardTitle>
        <div className="form-group settings-mb-8">
          <label className="form-label" htmlFor="settings-interface-scale">
            {t.settings.fontSizes.interfaceScale.replace(
              '{size}',
              String(normalizeInterfaceScale(local.interfaceScale))
            )}
          </label>
          <input
            id="settings-interface-scale"
            className="settings-range"
            type="range"
            min={INTERFACE_SCALE_MIN}
            max={INTERFACE_SCALE_MAX}
            step={INTERFACE_SCALE_STEP}
            value={normalizeInterfaceScale(local.interfaceScale)}
            {...peekHandlers}
            onChange={(e) => {
              const scale = normalizeInterfaceScale(e.target.value)
              window.api.setZoomFactor(interfaceScaleToZoomFactor(scale))
              update({ interfaceScale: scale }, 400)
            }}
          />
        </div>
        <p className="settings-card-hint settings-mb-0">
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
            className="settings-range"
            type="range"
            min={10}
            max={16}
            step={1}
            value={local.sidebarFontSize ?? 13}
            {...peekHandlers}
            onChange={(e) => {
              const v = Number(e.target.value)
              document.documentElement.style.setProperty('--sidebar-font-size', `${v}px`)
              update({ sidebarFontSize: v }, 400)
            }}
          />
        </div>
        <div className="form-group settings-mb-0">
          <label className="form-label" htmlFor="settings-list-font-size">
            {t.settings.fontSizes.articleList.replace('{size}', String(local.listFontSize ?? 13))}
          </label>
          <input
            id="settings-list-font-size"
            className="settings-range"
            type="range"
            min={10}
            max={16}
            step={1}
            value={local.listFontSize ?? 13}
            {...peekHandlers}
            onChange={(e) => {
              const v = Number(e.target.value)
              document.documentElement.style.setProperty('--list-font-size', `${v}px`)
              update({ listFontSize: v }, 400)
            }}
          />
        </div>
        <div className="form-group settings-mt-14 settings-mb-0">
          <label className="form-label" htmlFor="settings-reader-font-size">
            {t.settings.fontSizes.reader.replace('{size}', String(local.readingFontSize ?? 16))}
          </label>
          <input
            id="settings-reader-font-size"
            className="settings-range"
            type="range"
            min={12}
            max={24}
            step={1}
            value={local.readingFontSize ?? 16}
            {...peekHandlers}
            onChange={(e) => {
              const size = Number(e.target.value)
              // ArticleViewer reads readingFontSize from the settings store, so
              // live preview updates the store now and persists debounced.
              useSettingsStore.setState((state) => ({
                settings: { ...state.settings, readingFontSize: size }
              }))
              update({ readingFontSize: size }, 400)
            }}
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
        <ToggleRow
          checked={local.showSuitePromo !== false}
          onChange={(next) => update({ showSuitePromo: next })}
          label={t.settings.general.showSuitePromo}
          labelClassName="settings-row-label"
          hint={t.settings.general.showSuitePromoHint}
        />
      </div>
    </>
  )
}
