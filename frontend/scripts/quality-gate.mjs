/*
 * Quality gate: loads every view at 390, 1024 and 1440 against a running dev server (web :3000,
 * API :8000) and reports overflow, text contrast, off-contract typography, glyph icons, small touch
 * targets and console errors. Screenshots land in test-results/quality-gate.
 *
 *   node scripts/quality-gate.mjs            # all views
 *   WEB=http://localhost:3100 node scripts/quality-gate.mjs
 */
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const WEB = process.env.WEB ?? 'http://localhost:3000';
const OUT = 'test-results/quality-gate';
const RUN = process.env.RUN ?? 'run-0003';
const PAIR = process.env.PAIR ?? 'run-0004';
const ARENA = `/?run=${RUN}&pair=${PAIR}`;

const VIEWS = [
  ['landing', '/'],
  ['arena-story', ARENA],
  ['arena-map', `${ARENA}&view=map`],
  ['arena-ledger', `${ARENA}&panel=ledger`],
  ['arena-faults', `${ARENA}&panel=faults`],
  ['designer', '/designer'],
  ['diff', `/diff?run=${RUN}&pair=${PAIR}`],
];
const WIDTHS = [
  [390, 844],
  [1024, 768],
  [1440, 900],
];

/** Runs inside the page. */
function inspect() {
  const vw = document.documentElement.clientWidth;
  const out = { overflow: [], contrast: [], fonts: [], glyphs: [], small: [], upper: [] };

  const parse = (c) => {
    const m = c.match(/rgba?\(([^)]+)\)/) || c.match(/color\(srgb ([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    if (c.startsWith('color(')) return [p[0] * 255, p[1] * 255, p[2] * 255, p[3] ?? 1];
    return [p[0], p[1], p[2], p[3] ?? 1];
  };
  const over = (top, bottom) => {
    const a = top[3] + bottom[3] * (1 - top[3]);
    if (a === 0) return [0, 0, 0, 0];
    return [0, 1, 2].map((i) => (top[i] * top[3] + bottom[i] * bottom[3] * (1 - top[3])) / a).concat(a);
  };
  const lum = ([r, g, b]) => {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const label = (el) => {
    const cls = typeof el.className === 'string' ? el.className.split(/\s+/).slice(0, 4).join('.') : '';
    return `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''} "${(el.textContent || '').trim().slice(0, 40)}"`;
  };
  const clipped = (el) => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (/(hidden|auto|scroll|clip)/.test(s.overflowX)) {
        const r = p.getBoundingClientRect();
        if (r.right <= vw + 1 && r.left >= -1) return true;
      }
    }
    return false;
  };

  const de = document.documentElement;
  if (de.scrollWidth > de.clientWidth + 1) out.overflow.push(`PAGE scrollWidth ${de.scrollWidth} > ${de.clientWidth}`);

  const seen = new Set();
  for (const el of document.querySelectorAll('body *')) {
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (el.closest('[aria-hidden="true"], nextjs-portal, svg, canvas, .sr-only')) {
      continue;
    }
    if ((r.right > vw + 1 || r.left < -1) && !clipped(el) && s.position !== 'fixed') {
      out.overflow.push(`${label(el)} ${Math.round(r.left)}..${Math.round(r.right)}`);
    }

    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own) continue;
    const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
    if (r.bottom < 0 || r.top > 20000) continue;

    // Contrast: composite backgrounds up the tree.
    let bg = [255, 255, 255, 0];
    let unknown = false;
    for (let p = el; p; p = p.parentElement) {
      const ps = getComputedStyle(p);
      if (ps.backgroundImage !== 'none' && /gradient|url/.test(ps.backgroundImage)) {
        unknown = true;
      }
      const c = parse(ps.backgroundColor);
      if (c && c[3] > 0) bg = over(bg, c);
      if (bg[3] >= 0.999) break;
    }
    if (bg[3] < 0.999) bg = over(bg, [247, 248, 252, 1]);
    const fg = parse(s.color);
    if (fg) {
      const eff = over([fg[0], fg[1], fg[2], fg[3] * Number(s.opacity)], bg);
      const px = parseFloat(s.fontSize);
      const large = px >= 24 || (px >= 18.66 && Number(s.fontWeight) >= 700);
      const need = large ? 3 : 4.5;
      const cr = ratio(eff, bg);
      const key = `${label(el)}|${cr.toFixed(2)}`;
      // Gradient fills are checked by hand, not composited here.
      if (cr < need && !unknown && !seen.has(key) && !el.closest('[disabled], [aria-disabled="true"]')) {
        seen.add(key);
        out.contrast.push(`${cr.toFixed(2)}:1 (need ${need}${unknown ? ', over gradient' : ''}) ${label(el)} ${s.color}`);
      }
    }

    const fam = s.fontFamily.toLowerCase();
    const mono = /jetbrains|mono/.test(fam);
    if (!/jakarta|jetbrains/.test(fam)) out.fonts.push(`${s.fontFamily.slice(0, 50)} :: ${label(el)}`);
    if (mono && !/\d/.test(text) && /[A-Za-z]{5,}/.test(text) && text.split(/\s+/).length > 3) out.fonts.push(`mono used for prose :: ${label(el)}`);
    if (s.textTransform === 'uppercase') out.upper.push(`${label(el)} ls=${s.letterSpacing} ${s.fontSize}`);
    if (/[\u25A0-\u25FF\u2726-\u2733\u2715\u2716\u2192\u2190\u25BE\u25B8\u25BC\u2022\u2713\u2717]/.test(text)) {
      out.glyphs.push(`${JSON.stringify(text.slice(0, 40))} :: ${label(el)}`);
    }
    if (/\uFFFD/.test(text)) out.glyphs.push(`REPLACEMENT CHAR :: ${label(el)}`);
    if (parseFloat(s.fontSize) < 11.5) out.fonts.push(`tiny ${s.fontSize} :: ${label(el)}`);
  }

  if (matchMedia('(pointer: coarse)').matches || vw < 500) {
    for (const el of document.querySelectorAll('a[href], button, [role="radio"], [role="tab"], input, select')) {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden' || r.width === 0) continue;
      if (el.closest('.sr-only, nextjs-portal, .react-flow__attribution')) continue;
      if (r.height < 36 || r.width < 36) out.small.push(`${Math.round(r.width)}x${Math.round(r.height)} ${label(el)}`);
    }
  }
  return out;
}

const browser = await chromium.launch({ channel: 'chrome' });
mkdirSync(OUT, { recursive: true });
let total = 0;
for (const [w, h] of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500, deviceScaleFactor: 1 });
  for (const [name, path] of VIEWS) {
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 160)));
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
    page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
    await page.goto(WEB + path, { waitUntil: 'load' });
    await page.waitForTimeout(2500);
    const res = await page.evaluate(inspect);
    await page.screenshot({ path: `${OUT}/${name}-${w}.png`, fullPage: true });
    const lines = [];
    for (const [k, v] of Object.entries({ ...res, console: errors })) {
      if (v.length) lines.push(`  ${k} (${v.length})\n${v.slice(0, 12).map((x) => '    - ' + x).join('\n')}`);
    }
    total += lines.length;
    console.log(`${lines.length ? 'FAIL' : 'ok  '} ${name} @${w}${lines.length ? '\n' + lines.join('\n') : ''}`);
    await page.close();
  }
  await ctx.close();
}
await browser.close();
console.log(total ? `\n${total} finding groups` : '\nclean');
process.exitCode = total ? 1 : 0;
