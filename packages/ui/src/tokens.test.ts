import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const tokensPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'tokens.css');
const css = readFileSync(tokensPath, 'utf8');

type Declarations = Record<string, string>;

function parseDeclarations(block: string): Declarations {
  const declarations: Declarations = {};
  for (const entry of block.split(';')) {
    const separator = entry.indexOf(':');
    if (separator === -1) continue;
    const name = entry.slice(0, separator).trim();
    const value = entry.slice(separator + 1).trim();
    if (name.startsWith('--')) {
      declarations[name] = value;
    }
  }
  return declarations;
}

function token(declarations: Declarations, name: string): string {
  const value = declarations[name];
  if (value === undefined) {
    throw new Error(`token ${name} is not defined`);
  }
  return value;
}

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function parseHexColor(value: string): Rgb {
  const hex = value.trim().replace(/^#/, '');
  const full = hex.length === 3 ? hex.replace(/./g, '$&$&') : hex;
  if (!/^[0-9a-f]{6}$/i.test(full)) {
    throw new Error(`expected a hex color, got ${value}`);
  }
  return {
    r: Number.parseInt(full.slice(0, 2), 16),
    g: Number.parseInt(full.slice(2, 4), 16),
    b: Number.parseInt(full.slice(4, 6), 16),
  };
}

function channelLuminance(channel: number): number {
  const c = channel / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(color: Rgb): number {
  return (
    0.2126 * channelLuminance(color.r) +
    0.7152 * channelLuminance(color.g) +
    0.0722 * channelLuminance(color.b)
  );
}

function contrast(foreground: string, background: string): number {
  const light = relativeLuminance(parseHexColor(foreground));
  const dark = relativeLuminance(parseHexColor(background));
  const [brighter, dimmer] = light >= dark ? [light, dark] : [dark, light];
  return (brighter + 0.05) / (dimmer + 0.05);
}

function blockFor(selector: RegExp): string {
  const match = selector.exec(css);
  if (match === null) {
    throw new Error(`tokens.css must define a block matching ${selector.source}`);
  }
  return match[1] ?? '';
}

const rootBlock = blockFor(/:root\s*\{([^}]*)\}/);

const light: Declarations = {};
const dark: Declarations = {};
for (const [name, value] of Object.entries(parseDeclarations(rootBlock))) {
  const pair = /^light-dark\(\s*(#[0-9a-f]+)\s*,\s*(#[0-9a-f]+)\s*\)$/i.exec(value);
  if (pair === null) {
    throw new Error(`${name} must be light-dark(<hex>, <hex>), got ${value}`);
  }
  light[name] = pair[1] ?? '';
  dark[name] = pair[2] ?? '';
}

const REQUIRED_TOKENS = [
  'background',
  'foreground',
  'primary',
  'muted',
  'destructive',
  'border',
  'ring',
] as const;

const CONTRAST_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['foreground', 'background'],
  ['primary-foreground', 'primary'],
  ['secondary-foreground', 'secondary'],
  ['muted-foreground', 'muted'],
  ['destructive-foreground', 'destructive'],
  ['card-foreground', 'card'],
  ['destructive', 'background'],
  ['destructive', 'card'],
  ['primary', 'background'],
  ['muted-foreground', 'background'],
  ['muted-foreground', 'card'],
];

describe('tokens.css', () => {
  it('defines every required token in both themes', () => {
    for (const name of REQUIRED_TOKENS) {
      expect(light, `light --${name}`).toHaveProperty(`--${name}`);
      expect(dark, `dark --${name}`).toHaveProperty(`--${name}`);
    }
  });

  it('flips the background token in dark mode (AC-M07.4)', () => {
    expect(token(dark, '--background')).not.toBe(token(light, '--background'));
  });

  it('follows the system scheme unless data-theme pins one', () => {
    expect(rootBlock).toMatch(/color-scheme:\s*light dark;/);
    for (const theme of ['light', 'dark']) {
      const block = blockFor(
        new RegExp(String.raw`:root\[data-theme=['"]${theme}['"]\]\s*\{([^}]*)\}`),
      );
      expect(block.trim()).toBe(`color-scheme: ${theme};`);
    }
  });

  it('meets WCAG AA contrast (4.5:1) for every pair in both themes (AC-M07.7)', () => {
    for (const [foreground, background] of CONTRAST_PAIRS) {
      for (const theme of [light, dark]) {
        const ratio = contrast(token(theme, `--${foreground}`), token(theme, `--${background}`));
        expect(ratio, `${foreground}/${background} contrast`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('keeps the ring token visible against the background (>= 3:1)', () => {
    for (const theme of [light, dark]) {
      const ratio = contrast(token(theme, '--ring'), token(theme, '--background'));
      expect(ratio, 'ring/background contrast').toBeGreaterThanOrEqual(3);
    }
  });
});
