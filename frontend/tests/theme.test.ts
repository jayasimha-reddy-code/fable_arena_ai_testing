import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const css = read('app/globals.css');
const design = read('DESIGN.md');

const TOKENS = [
  'obsidian-0',
  'obsidian-1',
  'slate-2',
  'slate-3',
  'hairline',
  'hairline-strong',
  'control-edge',
  'ink-primary',
  'ink-bright',
  'ink-secondary',
  'ink-tertiary',
  'fault-amber',
  'fault-crimson',
  'fault-crimson-ink',
  'recovery-emerald',
  'amber-wash',
  'crimson-wash',
  'emerald-wash',
] as const;

/** Body of the first block that starts with `opener`, brace-matched. */
function block(source: string, opener: string): string {
  const start = source.indexOf(opener);
  if (start < 0) throw new Error(`missing ${opener}`);
  let depth = 0;
  for (let i = source.indexOf('{', start); i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    if (source[i] === '}') depth -= 1;
    if (depth === 0) return source.slice(source.indexOf('{', start) + 1, i);
  }
  throw new Error(`unterminated ${opener}`);
}

function declarations(body: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const match of body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    map.set(match[1]!, match[2]!.trim());
  }
  return map;
}

const root$ = declarations(block(css, ':root'));
const themeInline = declarations(block(css, '@theme inline'));

function hue(hex: string): { h: number; s: number; l: number } {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h =
    max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (['node_modules', '.next', 'tests', 'generated'].includes(name)) return [];
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

describe('Task 3.1 design tokens', () => {
  it('declares the xyflow layer order first, so Tailwind utilities beat React Flow base styles', () => {
    const firstStatement = css.replace(/\/\*[\s\S]*?\*\//g, '').trim().split(/[;{]/)[0];
    expect(firstStatement).toBe('@layer theme, base, xyflow, components, utilities');
    expect(css).toMatch(/@import ['"]@xyflow\/react\/dist\/style\.css['"] layer\(xyflow\)/);
    expect(css).toMatch(/@import ['"]tailwindcss\/utilities\.css['"] layer\(utilities\)/);
  });

  it('defines all 18 color tokens on :root', () => {
    expect(TOKENS).toHaveLength(18);
    for (const token of TOKENS) expect(root$.get(`--${token}`), token).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('exposes --fault-amber, --fault-crimson and --recovery-emerald', () => {
    expect(root$.get('--fault-amber')).toBe('#f2a93b');
    expect(root$.get('--fault-crimson')).toBe('#e8384a');
    expect(root$.get('--recovery-emerald')).toBe('#34c98a');
  });

  it('matches the hex values in frontend/DESIGN.md', () => {
    for (const token of TOKENS) {
      const spec = new RegExp(`^\\s+${token}:\\s*"(#[0-9A-Fa-f]{6})"`, 'm').exec(design)?.[1];
      expect(spec, `${token} in DESIGN.md`).toBeDefined();
      expect(root$.get(`--${token}`)?.toLowerCase(), token).toBe(spec!.toLowerCase());
    }
  });

  it('maps every token into @theme inline as a var() reference', () => {
    for (const token of TOKENS) {
      expect(themeInline.get(`--color-${token}`), token).toBe(`var(--${token})`);
    }
  });

  it('contains no purple: no hue in the 255-320 degree band, no purple keywords', () => {
    for (const token of TOKENS) {
      const { h, s } = hue(root$.get(`--${token}`)!);
      const purple = s > 0.12 && h >= 255 && h <= 320;
      expect(purple, `${token} hue ${h.toFixed(0)}`).toBe(false);
    }
    expect(css).not.toMatch(/purple|violet|indigo|fuchsia|magenta/i);
  });

  it('keeps raw hex out of components, routes, hooks and lib', () => {
    const offenders: string[] = [];
    for (const dir of ['app', 'components', 'hooks', 'lib']) {
      for (const file of walk(join(root, dir))) {
        if (!/\.(tsx?|css)$/.test(file) || file.endsWith('globals.css')) continue;
        if (/#[0-9a-fA-F]{3,8}\b/.test(readFileSync(file, 'utf8').replace(/\/\/ GENERATED.*/g, ''))) {
          offenders.push(relative(root, file));
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('sets tabular, slashed-zero figures on the mono font', () => {
    expect(css).toMatch(/font-feature-settings:\s*'tnum' 1,\s*'zero' 1/);
    expect(themeInline.get('--font-mono--font-feature-settings')).toBe("'tnum' 1, 'zero' 1");
  });

  it('pads scroll for the sticky stacks at sm', () => {
    expect(css).toContain('scroll-padding-top: calc(92px + 42svh + 36px)');
    expect(css).toContain('scroll-padding-bottom: calc(92px + env(safe-area-inset-bottom))');
  });

  it('keeps spacing on a 4px grid so px sizes in DESIGN.md hold under the 14px root', () => {
    expect(declarations(block(css, '@theme {')).get('--spacing')).toBe('4px');
  });

  it('uses the sm/md/lg breakpoints from DESIGN.md', () => {
    const theme = declarations(block(css, '@theme {'));
    expect(theme.get('--breakpoint-md')).toBe('48rem');
    expect(theme.get('--breakpoint-lg')).toBe('80rem');
  });
});

describe('layout.tsx', () => {
  const layout = read('app/layout.tsx');
  const providers = read('app/providers.tsx');

  it('loads the three fonts through next/font/google with display swap', () => {
    expect(layout).toMatch(/from 'next\/font\/google'/);
    expect(layout).toMatch(/Barlow_Condensed\(\{[^}]*weight: '600'/s);
    expect(layout).toMatch(/Inter\(\{/);
    expect(layout).toMatch(/JetBrains_Mono\(\{[^}]*weight: \['400', '500'\]/s);
    expect(layout.match(/display: 'swap'/g)).toHaveLength(3);
  });

  it('sets viewport-fit=cover', () => {
    expect(layout).toMatch(/viewportFit: 'cover'/);
  });

  it('wraps the app in LazyMotion and MotionConfig reducedMotion="user"', () => {
    expect(providers).toMatch(/<LazyMotion features=\{domAnimation\}>/);
    expect(providers).toMatch(/<MotionConfig reducedMotion="user">/);
    expect(layout).toMatch(/<Providers>/);
  });
});
