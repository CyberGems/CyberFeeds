#!/usr/bin/env node
/**
 * Guards the accent of both shipped faces.
 *
 * CyberFeeds used to paint a GitHub blue in the dark theme and a Windows blue
 * in the light one, which read as a different product beside the rest of the
 * suite. Both faces are cyan now, and the light one has to keep clearing
 * 4.5:1 on every surface of its own block, because the accent is set as text
 * on the panel, the sidebar and the raised chips. The smoke run calls this.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const css = fs.readFileSync(path.resolve('src/renderer/src/styles/global.css'), 'utf8');

/** A theme block, which closes at the first `}` at the start of a line. */
const blockOf = (selector) => {
  const start = css.indexOf(`${selector} {`);
  assert.notEqual(start, -1, `global.css has no ${selector} block`);
  return css.slice(start, css.indexOf('\n{', start) === -1 ? css.indexOf('}', start) : css.indexOf('}', start));
};

const hexToRgb = (hex) => [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16));
const luminance = (rgb) => {
  const linear = rgb.map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
};
const contrast = (a, b) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};
const hue = (hex) => {
  const [r, g, b] = hexToRgb(hex).map((channel) => channel / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let degrees;
  if (max === r) degrees = 60 * (((g - b) / delta) % 6);
  else if (max === g) degrees = 60 * ((b - r) / delta + 2);
  else degrees = 60 * ((r - g) / delta + 4);
  if (degrees < 0) degrees += 360;
  return degrees;
};

const themeOf = (selector) => {
  const block = blockOf(selector);
  const accent = /--accent:\s*(#[0-9a-fA-F]{6})/.exec(block);
  const hover = /--accent-hover:\s*(#[0-9a-fA-F]{6})/.exec(block);
  assert.ok(accent, `${selector} has no --accent`);
  assert.ok(hover, `${selector} has no --accent-hover`);
  return { block, accent: accent[1], hover: hover[1] };
};

// Cyan, not blue: a hue in the cyan band keeps both faces in the family the
// rest of the suite uses. Green carries the colour and red is the lowest.
for (const selector of [':root', "[data-theme='light']"]) {
  const { accent, hover } = themeOf(selector);
  for (const [name, hex] of [['accent', accent], ['accent-hover', hover]]) {
    const [r, g, b] = hexToRgb(hex);
    assert.ok(hue(hex) > 180 && hue(hex) < 200, `${selector} --${name} (${hex}) is not a cyan tone`);
    assert.ok(g > r && b > r, `${selector} --${name} (${hex}) is not a cyan tone`);
  }
}

// Every surface the light block defines is painted behind accent text
// somewhere in the app, so each one is measured, not just the card.
const light = themeOf("[data-theme='light']");
const surfaceNames = ['bg-0', 'bg-1', 'bg-2', 'bg-3'];
for (const name of surfaceNames) {
  const decl = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(light.block);
  assert.ok(decl, `the light theme has no --${name}`);
  const ratio = contrast(hexToRgb(light.accent), hexToRgb(decl[1]));
  assert.ok(
    ratio >= 4.5,
    `the light --accent is ${ratio.toFixed(2)}:1 on --${name} (${decl[1]}), which misses 4.5:1`,
  );
}

// A filled accent button carries a white label.
assert.ok(contrast([255, 255, 255], hexToRgb(light.accent)) >= 4.5, 'white text on the light --accent misses 4.5:1');

// The tray and the pin tip keep their own palette, so the accent they copy
// has to match or the menu shows the previous colour.
const tray = fs.readFileSync(path.resolve('src/renderer/tray/tray.css'), 'utf8');
const pin = fs.readFileSync(path.resolve('src/renderer/tray-pin/tray-pin.css'), 'utf8');
const trayLight = tray.slice(tray.indexOf("[data-theme='light'] {"));
const pinLight = pin.slice(pin.indexOf("[data-theme='light'] {"));
for (const [name, source, token] of [
  ['tray', trayLight, '--tray-accent'],
  ['pin tip', pinLight, '--pin-accent'],
]) {
  const match = new RegExp(`${token}:\\s*(#[0-9a-fA-F]{6})`).exec(source);
  assert.ok(match, `the light ${name} has no ${token}`);
  assert.equal(
    match[1].toLowerCase(),
    light.accent.toLowerCase(),
    `the light ${name} paints ${match[1]} instead of the light accent`,
  );
}

const dark = themeOf(':root');
for (const [name, source, token] of [
  ['tray', tray.slice(0, tray.indexOf("[data-theme='grayscale']")), '--tray-accent'],
  ['pin tip', pin.slice(0, pin.indexOf("[data-theme='grayscale']")), '--pin-accent'],
]) {
  const match = new RegExp(`${token}:\\s*(#[0-9a-fA-F]{6})`).exec(source);
  assert.ok(match, `the dark ${name} has no ${token}`);
  assert.equal(
    match[1].toLowerCase(),
    dark.accent.toLowerCase(),
    `the dark ${name} paints ${match[1]} instead of the dark accent`,
  );
}

console.log(
  `Accent checks passed (dark ${dark.accent}, light ${light.accent} cyan and 4.5:1 on bg-0..bg-3, tray and pin tip in sync)`,
);
