/**
 * Whether a main-frame navigation stays inside the app's own renderer.
 *
 * The main window keeps its preload (and therefore the whole IPC surface)
 * attached across navigations, so any navigation away from the app would hand
 * that surface to remote content. Only the renderer origin (dev server) or the
 * renderer folder (packaged file:// build) is allowed; everything else is
 * cancelled and opened in the external browser.
 */
export function isAppNavigation(target: string, rendererUrl: string): boolean {
  let targetUrl: URL
  let renderer: URL
  try {
    targetUrl = new URL(target)
    renderer = new URL(rendererUrl)
  } catch {
    return false
  }

  if (renderer.protocol === 'file:') {
    const folder = renderer.href.slice(0, renderer.href.lastIndexOf('/') + 1)
    return targetUrl.protocol === 'file:' && targetUrl.href.startsWith(folder)
  }

  return targetUrl.origin === renderer.origin
}
