import React from 'react'
import ReactDOM from 'react-dom/client'
import { TrayMenu } from './TrayMenu'
import { ErrorBoundary } from '../src/components/ErrorBoundary'
import './tray.css'

declare global {
  interface Window {
    api: import('../../preload/index').API
  }
}

const root = document.getElementById('tray-root')
if (root) {
  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <ErrorBoundary>
        <TrayMenu />
      </ErrorBoundary>
    </React.StrictMode>
  )
}
