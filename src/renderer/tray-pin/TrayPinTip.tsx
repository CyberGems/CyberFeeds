import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ChevronUp, X } from 'lucide-react'
import { getTranslations } from '../../shared/translations'
import { htmlLang, resolveLanguage } from '../../shared/languages'
import { applyTintVars } from '../../shared/tints'
import { BRAND_ICON_PATHS, BRAND_ICON_VIEWBOX } from '../../shared/brand-palettes'
import type { TrayPinTipState } from '../../shared/types'
import brandIconPng from '../../../resources/icon.png'

// Transparent bleed around the card in tray-pin.css; the window height is
// the card height plus this bleed on both sides.
const SHELL_PADDING = 44

const INITIAL_STATE: TrayPinTipState = {
  language: 'en',
  theme: 'dark',
  tint: 'cyan',
  colorIntensity: 100,
  automatic: true
}

export const TrayPinTip: React.FC = () => {
  const [state, setState] = useState<TrayPinTipState>(INITIAL_STATE)
  const [dontShow, setDontShow] = useState(true)
  const prevAutomaticRef = useRef(INITIAL_STATE.automatic)
  const cardRef = useRef<HTMLDivElement>(null)
  const [iconReady, setIconReady] = useState(false)

  // Hold the choreography until the app icon is decoded, then let it start
  // from the top so the first run never shows an empty source cell.
  useEffect(() => {
    let active = true
    const markReady = (): void => {
      if (active) setIconReady(true)
    }
    const probe = new Image()
    probe.onload = markReady
    probe.onerror = markReady
    probe.src = brandIconPng
    if (typeof probe.decode === 'function') {
      probe.decode().then(markReady).catch(markReady)
    }
    const timer = window.setTimeout(markReady, 1500)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [])

  const reportHeight = useCallback(() => {
    const card = cardRef.current
    if (!card) return
    const height = Math.ceil(card.getBoundingClientRect().height) + SHELL_PADDING * 2
    void window.api.trayPinTip.ready(height)
  }, [])

  const applyState = useCallback((next: TrayPinTipState) => {
    setState(next)
    if (next.automatic && !prevAutomaticRef.current) {
      setDontShow(true)
    }
    prevAutomaticRef.current = next.automatic
  }, [])

  useEffect(() => {
    let active = true
    const offState = window.api.trayPinTip.onState((next) => {
      if (active) applyState(next)
    })
    void window.api.trayPinTip.getState().then((next) => {
      if (active && next) applyState(next)
    })
    return () => {
      active = false
      offState()
    }
  }, [applyState])

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = state.theme || 'dark'
    applyTintVars(
      document.documentElement,
      state.tint,
      state.theme || 'dark',
      'pin',
      state.colorIntensity
    )
    document.documentElement.lang = htmlLang(resolveLanguage(state.language))
    const raf = requestAnimationFrame(() => reportHeight())
    return () => cancelAnimationFrame(raf)
  }, [state, reportHeight])

  const dismiss = useCallback(() => {
    void window.api.trayPinTip.dismiss(state.automatic && dontShow)
  }, [state.automatic, dontShow])

  const openSettings = useCallback(() => {
    void window.api.trayPinTip.openSettings(state.automatic && dontShow)
  }, [state.automatic, dontShow])

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') dismiss()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dismiss])

  const lang = resolveLanguage(state.language)
  const t = getTranslations(lang).trayPin

  return (
    <div className="pin-root">
      <div ref={cardRef} className="pin-card" role="dialog" aria-labelledby="pin-title">
        <div className="pin-header">
          <svg
            className="pin-app-icon"
            viewBox={BRAND_ICON_VIEWBOX}
            fillRule="evenodd"
            clipRule="evenodd"
            aria-hidden="true"
          >
            <path d={BRAND_ICON_PATHS.base} fill="var(--brand-base)" />
            <path d={BRAND_ICON_PATHS.waveOuter} fill="var(--brand-icon-bright)" />
            <path d={BRAND_ICON_PATHS.waveInner} fill="var(--brand-icon-bright)" />
            <path d={BRAND_ICON_PATHS.dot} fill="var(--brand-icon-mid)" />
          </svg>
          <h2 id="pin-title" className="pin-title">
            {t.title}
          </h2>
          <button type="button" className="pin-close" aria-label={t.close} onClick={dismiss}>
            <X size={13} />
          </button>
        </div>

        <p className="pin-body">
          {t.bodyBefore}
          <span className="pin-chevron-inline" aria-hidden="true">
            <ChevronUp size={11} />
          </span>
          {t.bodyAfter}
        </p>

        <div
          className={iconReady ? 'pin-anim-stage is-ready' : 'pin-anim-stage'}
          aria-hidden="true"
        >
          <div className="pin-anim-desktop-glow" />

          <div className="pin-overflow-flyout">
            <div className="pin-anim-tile">
              <span className="pin-dummy-dot" />
            </div>
            <div className="pin-anim-tile is-source">
              <img src={brandIconPng} alt="" draggable={false} />
            </div>
            <div className="pin-anim-tile">
              <span className="pin-dummy-dot" />
            </div>
            <div className="pin-anim-tile">
              <span className="pin-dummy-dot" />
            </div>
            <div className="pin-anim-tile">
              <span className="pin-dummy-dot" />
            </div>
            <div className="pin-anim-tile">
              <span className="pin-dummy-dot" />
            </div>
          </div>

          <div className="pin-taskbar">
            <span className="pin-tb-chevron">
              <ChevronUp size={11} />
            </span>

            <span className="pin-tb-slot">
              <img src={brandIconPng} alt="" draggable={false} />
            </span>

            <span className="pin-tb-sys">
              <svg viewBox="0 0 12 12">
                <path
                  d="M1.5 4.8a6.8 6.8 0 0 1 9 0M3.3 7a4.3 4.3 0 0 1 5.4 0M5.2 9.2a1.3 1.3 0 0 1 1.6 0"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span className="pin-tb-sys">
              <svg viewBox="0 0 12 12">
                <path d="M2 4.6h2l2.6-2.1v7L4 7.4H2z" fill="currentColor" />
                <path
                  d="M8.4 4.2a2.6 2.6 0 0 1 0 3.6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span className="pin-tb-clock">14:30</span>
          </div>

          <div className="pin-moving-icon">
            <img src={brandIconPng} alt="" draggable={false} />
          </div>

          <div className="pin-cursor">
            <svg viewBox="0 0 18 22">
              <path
                d="M2.2 1.8 14.8 11.4 9.1 12.2 11.7 18.1 9.5 19.1 6.9 13.2 2.2 16.5 Z"
                strokeWidth="1.3"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>

        {state.automatic && (
          <label className="pin-dont-show">
            <input
              type="checkbox"
              checked={dontShow}
              onChange={(e) => setDontShow(e.target.checked)}
              className="pin-check-input"
            />
            <span className="pin-check-box" aria-hidden="true">
              <svg viewBox="0 0 12 12">
                <path
                  d="M2.5 6.2 4.8 8.5 9.5 3.8"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="pin-check-label">{t.dontShow}</span>
          </label>
        )}

        <div className="pin-actions">
          <button type="button" className="pin-btn pin-btn-secondary" onClick={dismiss}>
            {t.gotIt}
          </button>
          <button type="button" className="pin-btn pin-btn-primary" onClick={openSettings}>
            {t.openSettings}
          </button>
        </div>
      </div>
    </div>
  )
}
