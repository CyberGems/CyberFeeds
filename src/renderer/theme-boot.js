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
    pink: { dark: '#ff6a9f', light: '#b2003f' },
    green: { dark: '#a8ff3e', light: '#376300' },
    orange: { dark: '#ffae00', light: '#785200' },
    violet: { dark: '#c47eff', light: '#7d00e5' },
    blue: { dark: '#679dff', light: '#004cd6' },
    red: { dark: '#ff6e7c', light: '#b50011' },
    mint: { dark: '#45e0c0', light: '#116553' }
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
  // The gray face drops the hue on purpose; its grey accent lives in the CSS.
  if (theme !== 'grayscale') {
    document.documentElement.style.setProperty(
      '--accent',
      theme === 'light' ? tints[tintId].light : tints[tintId].dark
    )
  }
})()
