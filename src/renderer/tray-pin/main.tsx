import React from 'react'
import ReactDOM from 'react-dom/client'
import { TrayPinTip } from './TrayPinTip'
import { ErrorBoundary } from '../src/components/ErrorBoundary'
import './tray-pin.css'

declare global {
  interface Window {
    api: import('../../preload/index').API
  }
}

const root = document.getElementById('tray-pin-root')
if (root) {
  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <ErrorBoundary>
        <TrayPinTip />
      </ErrorBoundary>
    </React.StrictMode>
  )
}
