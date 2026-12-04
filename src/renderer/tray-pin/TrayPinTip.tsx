import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Check, ChevronUp, X } from 'lucide-react'
import { getTranslations } from '../../shared/translations'
import { htmlLang, resolveLanguage } from '../../shared/languages'
import { applyTintVars } from '../../shared/tints'
import type { TrayPinTipState } from '../../shared/types'
import brandIconPng from '../../../resources/icon.png'

const INITIAL_STATE: TrayPinTipState = {
  language: 'en',
  theme: 'dark',
  tint: 'cyan',
  automatic: true
}

export const TrayPinTip: React.FC = () => {
  const [state, setState] = useState<TrayPinTipState>(INITIAL_STATE)
  const [dontShow, setDontShow] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)

  const reportHeight = useCallback(() => {
    const card = cardRef.current
    if (!card) return
    const height = Math.ceil(card.getBoundingClientRect().height) + 24
    void window.api.trayPinTip.ready(height)
  }, [])

  useEffect(() => {
    let active = true
    const offState = window.api.trayPinTip.onState((next) => {
      if (active) setState(next)
    })
    void window.api.trayPinTip.getState().then((next) => {
      if (active && next) setState(next)
    })
    return () => {
      active = false
      offState()
    }
  }, [])

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = state.theme || 'dark'
    applyTintVars(document.documentElement, state.tint, state.theme || 'dark', 'pin')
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
          <div className="pin-app-badge">
            <img className="pin-app-icon" src={brandIconPng} alt="" draggable={false} />
          </div>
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

        <div className="pin-anim-stage" aria-hidden="true">
          <div className="pin-overflow-flyout">
            <span className="pin-dummy-dot" />
            <span className="pin-dummy-dot is-ghost" />
            <span className="pin-dummy-dot" />
            <span className="pin-dummy-dot" />
            <span className="pin-dummy-dot" />
          </div>

          <div className="pin-taskbar">
            <div className="pin-tb-chevron">
              <ChevronUp size={11} />
            </div>
            <div className="pin-tb-slot">
              <div className="pin-pinned-check">
                <Check size={8} strokeWidth={3} />
              </div>
            </div>
            <div className="pin-tb-tray-icons">
              <span className="pin-mini-bar" />
              <span className="pin-mini-bar is-short" />
            </div>
            <div className="pin-tb-clock" />
          </div>

          <div className="pin-moving-icon">
            <img src={brandIconPng} alt="" draggable={false} />
          </div>

          <div className="pin-cursor">
            <span className="pin-click-ring" />
            <svg viewBox="0 0 24 24">
              <path d="M5 3 L5 19 L9.4 14.8 L12.3 20.8 L14.5 19.7 L11.6 13.8 L17 13.8 Z" />
            </svg>
          </div>
        </div>

        {state.automatic && (
          <label className="pin-dont-show">
            <input
              type="checkbox"
              checked={dontShow}
              onChange={(e) => setDontShow(e.target.checked)}
            />
            <span>{t.dontShow}</span>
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
