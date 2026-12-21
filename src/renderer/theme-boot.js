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
    blue: { dark: '#7db0ff', light: '#004cd6' },
    violet: { dark: '#d096ff', light: '#7d00e5' },
    pink: { dark: '#ef8fc7', light: '#7e2559' },
    rose: { dark: '#fdbece', light: '#4f1725' },
    red: { dark: '#f6918e', light: '#630603' },
    coral: { dark: '#ff9061', light: '#9b3408' },
    amber: { dark: '#ffae00', light: '#785200' },
    green: { dark: '#a8ff3e', light: '#376300' },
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
