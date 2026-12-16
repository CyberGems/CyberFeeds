;(function () {
  // Runs before the first paint, so the accent is already in place when the
  // document draws. The tint is mirrored to localStorage for the same reason
  // the theme is: the settings live in the main process, and asking for them
  // here would paint the cyan default first.
  var bgs = {
    dark: '#0d1117',
    grayscale: '#18181b',
    light: '#f6f8fa'
  }
  // Keep in sync with TINTS in src/shared/tints.ts. A copy, not the source:
  // this file runs before any module loads, so it cannot import.
  var tints = {
    cyan: { dark: '#22d3ee', light: '#096178' },
    pink: { dark: '#ff86b1', light: '#b2003f' },
    green: { dark: '#a8ff3e', light: '#376300' },
    orange: { dark: '#ffae00', light: '#785200' },
    violet: { dark: '#d096ff', light: '#7d00e5' },
    blue: { dark: '#7db0ff', light: '#004cd6' },
    red: { dark: '#ff8a96', light: '#b50011' },
    mint: { dark: '#45e0c0', light: '#116553' },
    silver: { dark: '#d4d4d8', light: '#4b5563' }
  }
  var theme = 'dark'
  var tintId = 'cyan'
  try {
    theme = localStorage.getItem('cyberfeeds-theme') || 'dark'
    tintId = localStorage.getItem('cyberfeeds-tint') || 'cyan'
  } catch {
    /* ignore */
  }
  if (!bgs[theme]) {
    theme = 'dark'
  }
  if (!tints[tintId]) {
    tintId = 'cyan'
  }
  var bg = bgs[theme]
  document.documentElement.setAttribute('data-theme', theme)
  document.documentElement.style.backgroundColor = bg
  document.documentElement.style.colorScheme = theme === 'light' ? 'light' : 'dark'
  document.documentElement.style.setProperty(
    '--accent',
    theme === 'light' ? tints[tintId].light : tints[tintId].dark
  )
})()
