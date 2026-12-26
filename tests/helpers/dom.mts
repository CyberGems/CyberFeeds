// Minimal DOM for component tests: linkedom provides the document and React
// renders into it through react-dom/client. No JSX here (Node only strips
// types), so components are built with React.createElement.
import { parseHTML } from 'linkedom'

const dom = parseHTML('<!doctype html><html><body><div id="root"></div></body></html>')
const { window, document } = dom

Object.assign(globalThis, {
  window,
  document,
  Node: window.Node,
  Element: window.Element,
  HTMLElement: window.HTMLElement,
  Event: window.Event,
  KeyboardEvent: window.KeyboardEvent,
  getComputedStyle:
    typeof window.getComputedStyle === 'function'
      ? window.getComputedStyle.bind(window)
      : () => ({ getPropertyValue: () => '' })
})
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

// linkedom lacks `oninput` on document, which makes React fall back to its
// legacy IE `attachEvent('onpropertychange')` input polyfill. Browsers support
// the standard input event, so advertise it before react-dom is imported.
if (!('oninput' in document)) {
  Object.defineProperty(document, 'oninput', {
    value: null,
    writable: true,
    configurable: true
  })
}

// linkedom does not track the active element, and the focus trap depends on it.
let activeElement: Element | null = null
Object.defineProperty(document, 'activeElement', {
  configurable: true,
  get: () => activeElement ?? document.body
})
window.HTMLElement.prototype.focus = function focus(this: HTMLElement): void {
  // The polyfill has to remember the element that received focus.
  // eslint-disable-next-line @typescript-eslint/no-this-alias
  activeElement = this
}
window.HTMLElement.prototype.blur = function blur(this: HTMLElement): void {
  if (activeElement === this) activeElement = null
}

export { document, window }
