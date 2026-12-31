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
  var INTENSITY_FLOOR = 0.35

  function parseHex(hex) {
    return [1, 3, 5].map(function (index) {
      return parseInt(hex.slice(index, index + 2), 16)
    })
  }

  function rgbToHsl(rgb) {
    var red = rgb[0] / 255
    var green = rgb[1] / 255
    var blue = rgb[2] / 255
    var max = Math.max(red, green, blue)
    var min = Math.min(red, green, blue)
    var light = (max + min) / 2
    if (max === min) return { h: 0, s: 0, l: light * 100 }
    var delta = max - min
    var sat = light > 0.5 ? delta / (2 - max - min) : delta / (max + min)
    var hue
    if (max === red) hue = ((green - blue) / delta + (green < blue ? 6 : 0)) * 60
    else if (max === green) hue = ((blue - red) / delta + 2) * 60
    else hue = ((red - green) / delta + 4) * 60
    return { h: hue, s: sat * 100, l: light * 100 }
  }

  function hslToRgb(hue, sat, light) {
    var h = (((hue % 360) + 360) % 360) / 360
    var s = Math.max(0, Math.min(100, sat)) / 100
    var l = Math.max(0, Math.min(100, light)) / 100
    if (s === 0) {
      var grey = Math.round(l * 255)
      return [grey, grey, grey]
    }
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s
    var p = 2 * l - q
    function channel(t) {
      if (t < 0) t += 1
      if (t > 1) t -= 1
      if (t < 1 / 6) return p + (q - p) * 6 * t
      if (t < 0.5) return q
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
      return p
    }
    return [
      Math.round(channel(h + 1 / 3) * 255),
      Math.round(channel(h) * 255),
      Math.round(channel(h - 1 / 3) * 255)
    ]
  }

  function luminance(rgb) {
    var linear = rgb.map(function (byte) {
      var value = byte / 255
      return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4)
    })
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
  }

  function muteHex(hex, intensity, side) {
    var parsed = parseInt(String(intensity), 10)
    if (!isFinite(parsed)) parsed = 100
    var value = Math.max(0, Math.min(100, Math.round(parsed / 5) * 5))
    if (value === 100) return hex
    var rgb = parseHex(hex)
    var hsl = rgbToHsl(rgb)
    if (hsl.s === 0) return hex
    var multiplier = INTENSITY_FLOOR + (value / 100) * (1 - INTENSITY_FLOOR)
    var newS = Math.max(5, Math.min(100, Math.round(hsl.s * multiplier)))
    var target = luminance(rgb)
    var low = 0
    var high = 100
    for (var step = 0; step < 24; step += 1) {
      var middle = (low + high) / 2
      if (luminance(hslToRgb(hsl.h, newS, middle)) < target) low = middle
      else high = middle
    }
    var lightness = (low + high) / 2
    function acceptable(candidate) {
      var l = luminance(candidate)
      return side === 'below' ? l <= target : l >= target
    }
    var muted = hslToRgb(hsl.h, newS, lightness)
    if (!acceptable(muted)) {
      var direction = side === 'below' ? -0.05 : 0.05
      for (var nudge = 1; nudge <= 40; nudge += 1) {
        var candidate = hslToRgb(hsl.h, newS, lightness + direction * nudge)
        if (acceptable(candidate)) {
          muted = candidate
          break
        }
      }
    }
    return (
      '#' +
      muted
        .map(function (channel) {
          return Math.max(0, Math.min(255, Math.round(channel)))
            .toString(16)
            .padStart(2, '0')
        })
        .join('')
    )
  }

  var theme = 'dark'
  var tintId = 'cyan'
  var intensity = 100
  try {
    theme = localStorage.getItem('cyberfeeds-theme') || 'dark'
    tintId = localStorage.getItem('cyberfeeds-tint') || 'cyan'
    intensity = localStorage.getItem('cyberfeeds-intensity') || 100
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
  var face = theme === 'light' ? 'light' : 'dark'
  document.documentElement.setAttribute('data-theme', theme)
  document.documentElement.style.backgroundColor = bg
  document.documentElement.style.colorScheme = theme === 'light' ? 'light' : 'dark'
  document.documentElement.style.setProperty(
    '--accent',
    muteHex(tints[tintId][face], intensity, face === 'light' ? 'below' : 'above')
  )
})()
