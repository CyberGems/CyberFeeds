// Suite Help submenu standard for CyberFeeds (SUITE-TRAY-HELP.md).
//
// Pins the order, separators, localized labels, destinations, diamond website
// icon and no-clipping layout contract for the tray Help flyout and for the
// Help submenu inside the in-app More menu. Runtime geometry is measured in
// the Electron e2e (scripts/e2e-smoke.mjs) with a real rendered window.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'

const read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8')
const traySource = read('src/renderer/tray/TrayMenu.tsx')
const topBarSource = read('src/renderer/src/components/TopBar.tsx')
const trayCss = read('src/renderer/tray/tray.css')
const globalCss = read('src/renderer/src/styles/global.css')
const trayMain = read('src/main/tray.ts')
const LANGUAGES = JSON.parse(read('src/shared/languages.json')).languages.map(
  (language) => language.code
)

function parseSource(rel) {
  const source = read(rel)
  const kind = rel.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  const sf = ts.createSourceFile(rel, source, ts.ScriptTarget.Latest, true, kind)
  return { source, sf }
}

function openingElement(node) {
  return ts.isJsxElement(node) ? node.openingElement : node
}

function attrs(node) {
  return openingElement(node).attributes.properties.filter(ts.isJsxAttribute)
}

function attr(node, name) {
  return attrs(node).find((item) => item.name.getText() === name)
}

function attrText(node, name) {
  const item = attr(node, name)
  if (!item?.initializer) return null
  if (ts.isStringLiteral(item.initializer)) return item.initializer.text
  if (ts.isJsxExpression(item.initializer) && item.initializer.expression) {
    return item.initializer.expression.getText()
  }
  return null
}

function tagName(node) {
  return openingElement(node).tagName.getText()
}

function directElements(node) {
  if (!ts.isJsxElement(node)) return []
  return node.children.filter(
    (child) => ts.isJsxElement(child) || ts.isJsxSelfClosingElement(child)
  )
}

function findElement(sf, predicate) {
  let found = null
  const visit = (node) => {
    if (!found && (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) && predicate(node)) {
      found = node
    }
    if (!found) ts.forEachChild(node, visit)
  }
  visit(sf)
  return found
}

function buttonLabel(button) {
  const spans = directElements(button).filter((child) => tagName(child) === 'span')
  for (const span of spans) {
    if (!ts.isJsxElement(span)) continue
    const text = span.children.find((child) => ts.isJsxExpression(child) && child.expression)
    if (text) return text.expression.getText()
  }
  return ''
}

function buttonIcon(button) {
  let icon = ''
  const visit = (node) => {
    if (icon) return
    if (
      (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) &&
      /^[A-Z]/.test(tagName(node))
    ) {
      icon = tagName(node)
      return
    }
    ts.forEachChild(node, visit)
  }
  ts.forEachChild(button, visit)
  return icon
}

function menuTokens(container) {
  return directElements(container).map((child) => {
    const name = tagName(child)
    if (name === 'button') {
      const onClick = attrText(child, 'onClick') ?? ''
      return { type: 'item', label: buttonLabel(child), icon: buttonIcon(child), onClick }
    }
    const className = attrText(child, 'className') ?? ''
    if (/(?:tray-sub-sep|topbar-menu-divider)/.test(className)) return { type: 'sep' }
    return { type: 'other', name, className }
  })
}

const { sf: traySf } = parseSource('src/renderer/tray/TrayMenu.tsx')
const { sf: topBarSf } = parseSource('src/renderer/src/components/TopBar.tsx')

test('tray Help flyout follows the suite order, separators and actions', () => {
  const help = findElement(
    traySf,
    (node) => tagName(node) === 'div' && attrText(node, 'ref') === 'helpFlyoutRef'
  )
  assert.ok(help, 'tray Help flyout element not found')
  const group = directElements(help).find((child) => tagName(child) === 'div')
  assert.ok(group, 'tray Help flyout group not found')
  const tokens = menuTokens(group)
  assert.deepEqual(
    tokens.map((token) => (token.type === 'sep' ? 'sep' : token.label)),
    [
      't.shortcuts',
      't.docs',
      't.faq',
      't.changelog',
      't.issues',
      'catalog.about.copyDiagnostics',
      'sep',
      'catalog.githubStar.idle',
      't.website',
      't.donate',
      'sep',
      't.pinTray',
      'sep',
      't.checkUpdates',
      't.about'
    ]
  )
  const byLabel = Object.fromEntries(
    tokens.filter((t) => t.type === 'item').map((t) => [t.label, t])
  )
  assert.equal(byLabel['t.website'].icon, 'Gem', 'website row must use the suite diamond glyph')
  assert.equal(byLabel['t.issues'].icon, 'Bug')
  assert.equal(byLabel['catalog.about.copyDiagnostics'].icon, 'ClipboardCopy')
  assert.match(byLabel['t.shortcuts'].onClick, /runAction\('shortcuts'\)/)
  assert.match(byLabel['t.docs'].onClick, /HELP_URLS\.docs/)
  assert.match(byLabel['t.faq'].onClick, /HELP_URLS\.faq/)
  assert.match(byLabel['t.changelog'].onClick, /HELP_URLS\.changelog/)
  assert.match(byLabel['t.issues'].onClick, /HELP_URLS\.issues/)
  assert.match(byLabel['t.website'].onClick, /HELP_URLS\.website/)
  assert.match(byLabel['t.donate'].onClick, /HELP_URLS\.donate/)
  assert.match(byLabel['t.pinTray'].onClick, /runAction\('pinTray'\)/)
  assert.match(byLabel['t.checkUpdates'].onClick, /runAction\('checkUpdates'\)/)
  assert.match(byLabel['t.about'].onClick, /runAction\('about'\)/)
  assert.ok(
    tokens.some((t) => t.type === 'item' && /starRepository\(\)/.test(t.onClick)),
    'Star on GitHub must call the star action'
  )
  assert.ok(!tokens.some((t) => t.type === 'item' && t.icon === 'Globe'), 'no globe in Help')
  assert.match(traySource, /tray-flyout-help/, 'Help flyout needs its own width class')
})

test('in-app More Help submenu matches the tray standard, with Donate only at the top', () => {
  const help = findElement(
    topBarSf,
    (node) =>
      tagName(node) === 'div' &&
      attrText(node, 'role') === 'menu' &&
      attrText(node, 'aria-label') === 't.topBar.help'
  )
  assert.ok(help, 'More Help submenu element not found')
  const tokens = menuTokens(help)
  assert.deepEqual(
    tokens.map((token) => (token.type === 'sep' ? 'sep' : token.label)),
    [
      't.topBar.moreMenu.keyboardShortcuts',
      't.topBar.moreMenu.docs',
      't.topBar.moreMenu.faq',
      't.topBar.moreMenu.changelog',
      't.topBar.moreMenu.reportIssue',
      't.about.copyDiagnostics',
      'sep',
      't.githubStar.idle',
      't.topBar.moreMenu.website',
      'sep',
      't.topBar.moreMenu.keepVisibleInTray',
      'sep',
      't.topBar.moreMenu.checkUpdates',
      't.topBar.moreMenu.about'
    ]
  )
  const byLabel = Object.fromEntries(
    tokens.filter((t) => t.type === 'item').map((t) => [t.label, t])
  )
  assert.equal(byLabel['t.topBar.moreMenu.website'].icon, 'Gem')
  assert.equal(byLabel['t.topBar.moreMenu.reportIssue'].icon, 'Bug')
  assert.equal(byLabel['t.about.copyDiagnostics'].icon, 'ClipboardCopy')
  assert.equal(byLabel['t.topBar.moreMenu.keepVisibleInTray'].icon, 'Pin')
  assert.equal(byLabel['t.topBar.moreMenu.checkUpdates'].icon, 'RefreshCw')
  assert.match(byLabel['t.topBar.moreMenu.docs'].onClick, /WIKI_URL/)
  assert.match(byLabel['t.topBar.moreMenu.faq'].onClick, /FAQ_URL/)
  assert.match(byLabel['t.topBar.moreMenu.changelog'].onClick, /CHANGELOG_URL/)
  assert.match(byLabel['t.topBar.moreMenu.reportIssue'].onClick, /ISSUES_URL/)
  assert.match(byLabel['t.topBar.moreMenu.website'].onClick, /HOMEPAGE_URL/)
  assert.match(byLabel['t.topBar.moreMenu.keepVisibleInTray'].onClick, /action\('pinTray'\)/)
  assert.match(byLabel['t.topBar.moreMenu.checkUpdates'].onClick, /aboutAutoCheck:\s*true/)
  assert.match(byLabel['t.topBar.moreMenu.keyboardShortcuts'].onClick, /openPanel\('shortcuts'\)/)
  assert.ok(
    tokens.some((t) => t.type === 'item' && /starRepository\(\)/.test(t.onClick)),
    'Star on GitHub must call the star action'
  )
  assert.ok(!tokens.some((t) => t.type === 'item' && t.label === 't.topBar.moreMenu.donate'))
  assert.ok(!tokens.some((t) => t.type === 'item' && t.icon === 'Globe'))
  assert.ok(!tokens.some((t) => t.type === 'other'), 'no unexpected children inside Help')

  const moreMenu = findElement(
    topBarSf,
    (node) => tagName(node) === 'div' && attrText(node, 'className') === 'topbar-dropdown-menu'
  )
  assert.ok(moreMenu, 'More dropdown element not found')
  const topLevel = menuTokens(moreMenu).filter((t) => t.type === 'item')
  assert.equal(topLevel[0]?.label, 't.topBar.moreMenu.donate', 'Donate stays first in More')
  assert.ok(
    !topLevel.some((t) => t.label === 't.githubStar.idle'),
    'Star on GitHub lives inside Help only'
  )
  assert.ok(
    !moreMenu.getText().includes('topbar-help-flyout'),
    'Help flyout must portal outside the More dropdown, never inline in it'
  )
  assert.equal(attrText(help, 'className'), 'topbar-help-flyout')
  assert.ok(topBarSource.includes('createPortal('), 'More Help must portal to document.body')
  assert.ok(
    topBarSource.includes('helpFlyoutRef.current?.contains(e.target as Node)'),
    'outside-click handler must ignore clicks inside the portaled flyout'
  )
  assert.ok(
    topBarSource.includes('if (helpFlyoutRef.current?.contains(e.target as Node)) return'),
    'capture-phase menu navigation must leave flyout keys to the flyout'
  )
})

test('Help labels match the standard in English and Spanish and all six catalogs have real text', () => {
  const expected = {
    en: {
      topBar: {
        keyboardShortcuts: 'Keyboard shortcuts',
        docs: 'Online documentation',
        faq: 'FAQ',
        changelog: 'Changelog',
        reportIssue: 'Report an issue',
        website: 'Official website',
        keepVisibleInTray: 'Keep visible in tray...',
        checkUpdates: 'Check for updates...',
        about: 'About CyberFeeds...',
        donate: 'Donate'
      },
      tray: {
        shortcuts: 'Keyboard shortcuts',
        docs: 'Online documentation',
        faq: 'FAQ',
        changelog: 'Changelog',
        issues: 'Report an issue',
        website: 'Official website',
        donate: 'Donate',
        pinTray: 'Keep visible in tray...',
        checkUpdates: 'Check for updates...',
        about: 'About CyberFeeds...',
        help: 'Help'
      }
    },
    es: {
      topBar: {
        keyboardShortcuts: 'Atajos de teclado',
        docs: 'Documentación online',
        faq: 'Preguntas frecuentes',
        changelog: 'Registro de cambios',
        reportIssue: 'Reportar un problema',
        website: 'Sitio web oficial',
        keepVisibleInTray: 'Mantener visible en la bandeja...',
        checkUpdates: 'Buscar actualizaciones...',
        about: 'Acerca de CyberFeeds...',
        donate: 'Donar'
      },
      tray: {
        shortcuts: 'Atajos de teclado',
        docs: 'Documentación online',
        faq: 'Preguntas frecuentes',
        changelog: 'Registro de cambios',
        issues: 'Reportar un problema',
        website: 'Sitio web oficial',
        donate: 'Donar',
        pinTray: 'Mantener visible en la bandeja...',
        checkUpdates: 'Buscar actualizaciones...',
        about: 'Acerca de CyberFeeds...',
        help: 'Ayuda'
      }
    }
  }
  const diagnostics = {
    en: 'Copy diagnostic info',
    es: 'Copiar info de diagnóstico',
    de: 'Diagnoseinformationen kopieren',
    fr: 'Copier les informations de diagnostic',
    it: 'Copia informazioni diagnostiche',
    pt: 'Copiar informações de diagnóstico'
  }
  const catalogs = {}
  for (const code of LANGUAGES) {
    catalogs[code] = JSON.parse(read(`src/shared/locales/${code}.json`))
    assert.equal(
      catalogs[code].about.copyDiagnostics,
      diagnostics[code],
      `${code} about.copyDiagnostics`
    )
    for (const section of ['topBar', 'tray']) {
      const source =
        section === 'topBar' ? catalogs[code].topBar.moreMenu : catalogs[code].mainProcess.tray
      for (const key of Object.keys(expected.en[section])) {
        const value = source[key]
        assert.equal(typeof value, 'string', `${code} missing ${section}.${key}`)
        assert.ok(value.trim(), `${code} has an empty ${section}.${key}`)
        assert.ok(!/[\r\n]/.test(value), `${code} ${section}.${key} must stay on one line`)
      }
    }
  }
  for (const [code, sections] of Object.entries(expected)) {
    const top = catalogs[code].topBar.moreMenu
    const tray = catalogs[code].mainProcess.tray
    for (const [key, value] of Object.entries(sections.topBar)) {
      assert.equal(top[key], value, `${code} topBar.moreMenu.${key}`)
    }
    for (const [key, value] of Object.entries(sections.tray)) {
      assert.equal(tray[key], value, `${code} mainProcess.tray.${key}`)
    }
  }
  for (const code of LANGUAGES.filter((item) => item !== 'en')) {
    const top = catalogs[code].topBar.moreMenu
    const tray = catalogs[code].mainProcess.tray
    for (const key of ['docs', 'website', 'reportIssue', 'keepVisibleInTray', 'checkUpdates']) {
      assert.notEqual(
        top[key],
        catalogs.en.topBar.moreMenu[key],
        `${code} More ${key} copies English`
      )
    }
    for (const key of ['docs', 'website', 'issues', 'pinTray', 'checkUpdates', 'faq']) {
      assert.notEqual(
        tray[key],
        catalogs.en.mainProcess.tray[key],
        `${code} tray ${key} copies English`
      )
    }
  }
})

test('Help destinations point at the standard repository resources', () => {
  for (const fragment of [
    "docs: 'https://github.com/CyberGems/CyberFeeds/wiki'",
    "faq: 'https://github.com/CyberGems/CyberFeeds/wiki/FAQ'",
    "changelog: 'https://github.com/CyberGems/CyberFeeds/blob/main/CHANGELOG.md'",
    "website: 'https://cybergems.org'",
    "donate: 'https://github.com/CyberGems/CyberFeeds#%EF%B8%8F-donate'",
    "issues: 'https://github.com/CyberGems/CyberFeeds/issues'"
  ]) {
    assert.ok(traySource.includes(fragment), `TrayMenu.tsx missing ${fragment}`)
  }
  for (const fragment of [
    "const WIKI_URL = 'https://github.com/CyberGems/CyberFeeds/wiki'",
    "const FAQ_URL = 'https://github.com/CyberGems/CyberFeeds/wiki/FAQ'",
    "const CHANGELOG_URL = 'https://github.com/CyberGems/CyberFeeds/blob/main/CHANGELOG.md'",
    "const ISSUES_URL = 'https://github.com/CyberGems/CyberFeeds/issues'",
    "const HOMEPAGE_URL = 'https://cybergems.org'",
    "const DONATE_URL = 'https://github.com/CyberGems/CyberFeeds#%EF%B8%8F-donate'"
  ]) {
    assert.ok(topBarSource.includes(fragment), `TopBar.tsx missing ${fragment}`)
  }
})

test('Help rows cannot clip and the window reserves the wider slot', () => {
  const helpRule = /\.tray-flyout\.tray-flyout-help\s*\{[^}]*\}/.exec(trayCss)?.[0] ?? ''
  assert.match(helpRule, /width:\s*max-content\s*;/, 'Help flyout must size to its longest label')
  assert.match(helpRule, /min-width:\s*268px\s*;/)
  assert.doesNotMatch(helpRule, /max-width\s*:/, 'Help flyout must not cap its width')
  const labelRule = /\.tray-flyout-help\s+\.tray-item-label\s*\{[^}]*\}/.exec(trayCss)?.[0] ?? ''
  assert.match(labelRule, /overflow:\s*visible\s*;/)
  assert.match(labelRule, /text-overflow:\s*clip\s*;/)

  const slotWidth = Number(/\.tray-flyout-slot\s*\{[^}]*width:\s*(\d+)px/.exec(trayCss)?.[1])
  const trayWidth = Number(/const TRAY_MENU_FLYOUT_WIDTH\s*=\s*(\d+)/.exec(trayMain)?.[1])
  assert.equal(trayWidth, slotWidth, 'tray geometry must reserve the same slot width as CSS')
  assert.ok(slotWidth >= 360, 'the flyout slot must fit the longest Help translation')
  const cardWidth = Number(/const TRAY_MENU_CARD_WIDTH\s*=\s*(\d+)/.exec(trayMain)?.[1])
  assert.match(
    trayMain,
    /TRAY_MENU_CARD_WIDTH \+ TRAY_MENU_FLYOUT_SPAN \+ 2 \* TRAY_MENU_SHADOW_PAD/
  )
  assert.match(trayMain, /const TRAY_MENU_FLYOUT_GAP = 4/)
  assert.match(trayMain, /const TRAY_MENU_SHADOW_PAD = 12/)
  assert.ok(cardWidth > 0)
  assert.equal(
    Number(/const width = (\d+)/.exec(traySource)?.[1]),
    cardWidth + slotWidth + 4 + 24,
    'TrayMenu reportSize width must match the geometry formula'
  )

  const menuRule = /\.topbar-dropdown-menu\s*\{[^}]*\}/.exec(globalCss)?.[0] ?? ''
  assert.match(menuRule, /width:\s*max-content\s*;/, 'More menu must size to its content')
  assert.doesNotMatch(menuRule, /max-width\s*:/, 'More menu must not cap its width')
  const itemRule = /\.topbar-menu-item\s*\{[^}]*\}/.exec(globalCss)?.[0] ?? ''
  assert.match(itemRule, /white-space:\s*nowrap\s*;/, 'More menu labels must stay on one line')
  assert.doesNotMatch(
    itemRule,
    /text-overflow|overflow:\s*hidden/,
    'More menu labels must not clip'
  )
  const moreFlyoutRule = /\.topbar-help-flyout\s*\{[^}]*\}/.exec(globalCss)?.[0] ?? ''
  assert.match(moreFlyoutRule, /position:\s*fixed\s*;/, 'More Help flyout must be fixed-position')
  assert.match(moreFlyoutRule, /width:\s*max-content\s*;/)
  assert.match(moreFlyoutRule, /min-width:\s*268px\s*;/)
  assert.doesNotMatch(moreFlyoutRule, /max-width\s*:/, 'More Help flyout must not cap its width')
  assert.match(moreFlyoutRule, /z-index:\s*calc\(var\(--z-floating\)\s*\+\s*10\)\s*;/)
})
