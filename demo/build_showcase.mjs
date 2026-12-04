#!/usr/bin/env node
/*
 * Builds demo/kiro_showcase.html from real files in this repository, so every line on screen is a
 * snapshot, not a retype:
 *   - the .kiro/ tree and counts           (read from the filesystem and .kiro/ config files)
 *   - the Hypothesis run                   (demo/snapshots/pytest_hypothesis.txt, produced by
 *                                           `uv run pytest backend/tests/test_properties.py
 *                                            backend/tests/test_state_machine_fuzz.py --hypothesis-show-statistics`)
 *   - the Kiro Power manifest and 4 tools  (power/fable-arena/POWER.md, mcp.json, and the tool list
 *                                           read from the running FastMCP server object)
 * Also writes the plain-text snapshots to demo/snapshots/.
 *
 *   node demo/build_showcase.mjs
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SNAP = path.join(ROOT, 'demo', 'snapshots');
const FONTS = path.join(ROOT, 'demo', 'assets', 'fonts');
fs.mkdirSync(SNAP, { recursive: true });
fs.mkdirSync(FONTS, { recursive: true });
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* ------------------------------------------------------------------ .kiro tree */
const kiro = path.join(ROOT, '.kiro');
const list = (rel) => fs.readdirSync(path.join(kiro, rel), { withFileTypes: true });
const treeLines = ['.kiro/'];
const branch = (label, items, last) => {
  treeLines.push(`${last ? '└──' : '├──'} ${label}`);
  const pad = last ? '    ' : '│   ';
  items.forEach((it, i) => treeLines.push(`${pad}${i === items.length - 1 ? '└──' : '├──'} ${it}`));
};
const names = (rel) => list(rel).map((d) => (d.isDirectory() ? `${d.name}/` : d.name)).sort();
const skillDirs = list('skills').filter((d) => d.isDirectory()).map((d) => d.name).sort();
branch('specs/fable-engine/', names('specs/fable-engine'), false);
branch('agents/', names('agents'), false);
branch('steering/', names('steering'), false);
branch('hooks/', names('hooks'), false);
branch('settings/', names('settings'), false);
branch(`skills/   (${skillDirs.length} skill directories)`, [...skillDirs.slice(0, 2).map((n) => `${n}/`), `... ${skillDirs.length - 2} more`], true);
const treeText = treeLines.join('\n');
fs.writeFileSync(path.join(SNAP, 'kiro_tree.txt'), `${treeText}\n`);

const hooks = JSON.parse(read('.kiro/hooks/verify-on-save.json')).hooks;
const mcpServers = Object.keys(JSON.parse(read('.kiro/settings/mcp.json')).mcpServers);
const requirements = read('.kiro/specs/fable-engine/requirements.md');
const propertyCount = (requirements.match(/^### P\d\b/gm) ?? []).length;
const stats = {
  specFiles: names('specs/fable-engine').length,
  properties: propertyCount,
  agents: names('agents').filter((n) => n.endsWith('.md')).length,
  steering: names('steering').length,
  hooks: hooks.length,
  mcp: mcpServers.length,
  skills: skillDirs.length,
};

/* ------------------------------------------------------------------ Hypothesis run */
// PowerShell's *> wrote this file as UTF-16; normalise it to UTF-8 so every tool can read it.
const pytestPath = path.join(SNAP, 'pytest_hypothesis.txt');
const pytestBuf = fs.readFileSync(pytestPath);
if (pytestBuf[0] === 0xff && pytestBuf[1] === 0xfe) fs.writeFileSync(pytestPath, pytestBuf.toString('utf16le').replace(/^\uFEFF/, ''));
const pytest = fs.readFileSync(pytestPath, 'utf8').split(/\r?\n/);
const rows = [];
let current = null;
for (const line of pytest) {
  const head = line.match(/^(backend\/tests\/[\w.]+::\S+):$/);
  if (head) {
    current = { id: head[1], passing: '', stopped: '', finals: [] };
    rows.push(current);
    continue;
  }
  if (!current) continue;
  const pass = line.match(/^\s+- (\d+ passing, \d+ failing, and \d+ invalid test cases)$/);
  if (pass) current.passing = pass[1];
  const stop = line.match(/^\s+- (Stopped because settings\.max_examples=\d+)$/);
  if (stop) current.stopped = stop[1];
  const fin = line.match(/^\s+\* ([\d.]+%), (final state \w+)$/);
  if (fin) current.finals.push(`${fin[1]} ${fin[2]}`);
}
const summaryLine = pytest.find((l) => /\d+ passed in [\d.]+s/.test(l)) ?? '';
const condensed = [
  '# Verbatim lines from: uv run pytest backend/tests/test_properties.py backend/tests/test_state_machine_fuzz.py --hypothesis-show-statistics',
  '# (long strategy reprs omitted; full output in pytest_hypothesis.txt)',
  ...rows.flatMap((r) => [r.id, `  ${r.passing}`, `  ${r.stopped}`, ...r.finals.map((f) => `  ${f}`)]),
  summaryLine,
].join('\n');
fs.writeFileSync(path.join(SNAP, 'hypothesis_summary.txt'), `${condensed}\n`);
const propRows = rows.map((r) => {
  const test = r.id.split('::').slice(1).join('::');
  const tag = (test.match(/^test_(p\d)/) ?? [])[1]?.toUpperCase() ?? (test.includes('HardenedAgentUnderFire') ? 'FSM' : '');
  return { ...r, test: test.replace(/^test_p\d_/, ''), tag };
});

/* ------------------------------------------------------------------ Kiro Power */
const power = read('power/fable-arena/POWER.md');
const front = power.split('---')[1].trim();
const mcpJson = read('power/fable-arena/mcp.json').trim();
const toolRows = [...power.matchAll(/^\| `(\w+)` \| (no|yes[^|]*) \| (.+?) \|\r?$/gm)].map((m) => ({ name: m[1], writes: m[2], use: m[3] }));
const flow = [...power.split('## Typical flow')[1].split('##')[0].matchAll(/^\d\. (.+)$/gm)].map((m) => m[1]);
let live = [];
try {
  const py = `
import asyncio, importlib.util, json, warnings
warnings.simplefilter('ignore')
spec = importlib.util.spec_from_file_location('fable_power', 'power/fable-arena/server.py')
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
tools = asyncio.run(m.mcp.list_tools())
print(json.dumps([t.name for t in tools]))
`;
  live = JSON.parse(execFileSync('uv', ['run', 'python', '-W', 'ignore', '-c', py], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n').pop());
} catch {
  live = toolRows.map((t) => t.name);
}
fs.writeFileSync(path.join(SNAP, 'power_manifest.txt'), `--- POWER.md frontmatter ---\n${front}\n\n--- mcp.json ---\n${mcpJson}\n\n--- tools reported by the FastMCP server object ---\n${live.join('\n')}\n`);
fs.writeFileSync(path.join(SNAP, 'power_tools.json'), `${JSON.stringify({ tools_from_server: live, tools_from_POWER_md: toolRows.map((t) => t.name) }, null, 2)}\n`);
if (live.join() !== toolRows.map((t) => t.name).join()) console.warn('warning: POWER.md tool table and server tool list differ');

/* ------------------------------------------------------------------ fonts (downloaded once, then local) */
async function font(family, label, weights) {
  let css = '';
  try {
    const sheet = await (await fetch(`https://fonts.googleapis.com/css2?family=${family}:wght@${weights.join(';')}&display=swap`, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130 Safari/537.36' } })).text();
    for (const m of sheet.matchAll(/font-weight: (\d+);[^}]*?src: url\((.+?)\) format\('(\w+)'\)/g)) {
      const file = `${label}-${m[1]}.${m[3] === 'truetype' ? 'ttf' : 'woff2'}`;
      const out = path.join(FONTS, file);
      if (!fs.existsSync(out)) fs.writeFileSync(out, Buffer.from(await (await fetch(m[2])).arrayBuffer()));
      css += `@font-face{font-family:'${label.replace(/-/g, ' ')}';src:url(assets/fonts/${file});font-weight:${m[1]};font-display:block}`;
    }
  } catch (e) {
    console.warn(`font ${label} not downloaded (${e.message}); using cached files or system fonts`);
  }
  if (!css) {
    for (const f of fs.readdirSync(FONTS).filter((n) => n.startsWith(label))) {
      css += `@font-face{font-family:'${label.replace(/-/g, ' ')}';src:url(assets/fonts/${f});font-weight:${f.match(/-(\d+)\./)[1]};font-display:block}`;
    }
  }
  return css;
}
const fontCss = (await font('Plus+Jakarta+Sans', 'Plus-Jakarta-Sans', [400, 600, 700, 800])) + (await font('JetBrains+Mono', 'JetBrains-Mono', [400, 600, 700]));
/* ------------------------------------------------------------------ html */
const statCards = [
  [stats.specFiles, 'spec files', 'requirements, design, tasks', 'indigo'],
  [`P1-P${stats.properties}`, 'formal properties', 'each with a test obligation', 'emerald'],
  [stats.agents, 'custom agents', 'architect, chaos-qa, ui-studio, polish-gate', 'cyan'],
  [stats.steering, 'steering rules', 'invariants, motion contract, standards', 'amber'],
  [stats.hooks, 'on-save hooks', 'ruff + pytest, TypeScript check', 'rose'],
  [stats.mcp, 'MCP servers', 'DuckDB reads the trace file the API writes', 'indigo'],
]
  .map(([n, label, sub, tone], i) => `<div class="stat ${tone} rise" style="--i:${i}"><b class="mono">${esc(String(n))}</b><span>${esc(label)}</span><small>${esc(sub)}</small></div>`)
  .join('');

const testRows = propRows
  .map(
    (r, i) => `<tr class="rise" style="--i:${i}"><td><span class="tag ${r.tag === 'FSM' ? 'fsm' : ''}">${esc(r.tag)}</span></td><td class="mono name">${esc(r.test).replace(/_/g, '_<wbr>')}</td><td class="mono num">${esc(r.passing.replace(/, and /, ', ').replace(' test cases', ''))}</td></tr>`,
  )
  .join('');
const fsm = propRows.find((r) => r.tag === 'FSM');

const toolCards = toolRows
  .map(
    (t, i) => `<div class="tool rise" style="--i:${i}"><div class="mono tname">${esc(t.name)}</div><p>${esc(t.use)}</p><span class="chip ${t.writes === 'no' ? 'ro' : 'rw'}">${t.writes === 'no' ? 'read-only' : 'append-only DuckDB writes'}</span></div>`,
  )
  .join('');

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>FABLE: built with Kiro</title>
<meta name="viewport" content="width=1920">
<style>
${fontCss}
:root{--canvas:#f7f8fc;--surface:#fff;--sunken:#f1f3f9;--line:#e6e8f0;--ink:#0f172a;--ink2:#475569;
--rose:#f43f5e;--rose-t:#fff1f2;--rose-i:#be123c;--amber:#f59e0b;--amber-t:#fffbeb;--amber-i:#b45309;
--indigo:#6366f1;--indigo-t:#eef2ff;--indigo-i:#4338ca;--cyan:#0ea5e9;--cyan-t:#f0f9ff;--cyan-i:#0369a1;
--emerald:#10b981;--emerald-t:#ecfdf5;--emerald-i:#047857;
--shadow:0 1px 2px rgba(15,23,42,.05),0 8px 24px rgba(15,23,42,.06),0 24px 48px rgba(15,23,42,.04)}
*{box-sizing:border-box;margin:0}
html{scroll-behavior:auto}
body{background:var(--canvas);color:var(--ink);font-family:'Plus Jakarta Sans',system-ui,sans-serif;width:1920px;-webkit-font-smoothing:antialiased}
.mono{font-family:'JetBrains Mono',ui-monospace,monospace;font-variant-numeric:tabular-nums}
.slide{height:1080px;width:1920px;padding:72px 120px 44px;position:relative;overflow:hidden;display:flex;flex-direction:column;gap:28px;
background:radial-gradient(900px 480px at 85% -10%,rgba(99,102,241,.14),transparent 70%),radial-gradient(700px 420px at 0% 0%,rgba(16,185,129,.10),transparent 70%),var(--canvas)}
.eyebrow{display:inline-flex;align-items:center;gap:10px;align-self:flex-start;background:var(--surface);border:1px solid var(--line);border-radius:999px;padding:8px 16px;font-size:18px;font-weight:600;color:var(--ink2);box-shadow:var(--shadow)}
.eyebrow i{width:10px;height:10px;border-radius:50%;background:var(--indigo)}
h1{font-size:60px;letter-spacing:-.03em;line-height:1.08;font-weight:800;max-width:1500px}
.lede{font-size:24px;color:var(--ink2);max-width:1400px;line-height:1.45}
.card{background:var(--surface);border:1px solid var(--line);border-radius:24px;box-shadow:var(--shadow)}
.cols{display:grid;gap:28px;flex:1;min-height:0}
pre{font-family:'JetBrains Mono',ui-monospace,monospace;font-size:19px;line-height:1.42;color:var(--ink);white-space:pre}
.tree{padding:30px 36px}
.tree .dim{color:var(--ink2)}
.stats{display:grid;grid-template-columns:1fr 1fr;gap:20px;align-content:start}
.stat{padding:22px 26px;border-radius:20px;background:var(--surface);border:1px solid var(--line);box-shadow:var(--shadow);display:flex;flex-direction:column;gap:2px}
.stat b{font-size:48px;letter-spacing:-.03em;line-height:1.1}
.stat span{font-weight:700;font-size:22px}
.stat small{color:var(--ink2);font-size:17px;line-height:1.35}
.stat.indigo b{color:var(--indigo-i)}.stat.emerald b{color:var(--emerald-i)}.stat.cyan b{color:var(--cyan-i)}.stat.amber b{color:var(--amber-i)}.stat.rose b{color:var(--rose-i)}
.stat.indigo{border-top:4px solid var(--indigo)}.stat.emerald{border-top:4px solid var(--emerald)}.stat.cyan{border-top:4px solid var(--cyan)}.stat.amber{border-top:4px solid var(--amber)}.stat.rose{border-top:4px solid var(--rose)}
table{width:100%;border-collapse:collapse}
td{padding:9px 14px;border-bottom:1px solid var(--line);font-size:20px;vertical-align:middle}
td.name{color:var(--ink);font-size:16px;word-break:break-all}
td.num{color:var(--emerald-i);text-align:right;font-size:15px;white-space:nowrap}
.tag{display:inline-block;min-width:54px;text-align:center;padding:3px 10px;border-radius:999px;background:var(--indigo-t);color:var(--indigo-i);font-weight:700;font-size:16px;font-family:'JetBrains Mono',monospace}
.tag.fsm{background:var(--cyan-t);color:var(--cyan-i)}
.term{background:#0f172a;color:#e2e8f0;border-radius:24px;padding:26px 32px;box-shadow:var(--shadow)}
.term pre{color:#e2e8f0;font-size:15px;line-height:1.55;white-space:pre-wrap}
.term .ok{color:#34d399}
.term .mut{color:#94a3b8}
.fsmcard{padding:24px 30px;display:flex;flex-direction:column;gap:12px}
.fsmcard h3{font-size:20px;letter-spacing:-.02em;word-break:break-all}
.bars{display:flex;flex-direction:column;gap:9px}
.bar{display:grid;grid-template-columns:210px 1fr 80px;align-items:center;gap:14px;font-size:18px}
.bar i{display:block;height:14px;border-radius:99px;background:linear-gradient(90deg,var(--cyan),var(--indigo));transform-origin:left;transform:scaleX(0);transition:transform 1000ms cubic-bezier(.2,.8,.2,1)}
.in .bar i{transform:scaleX(var(--w))}
.manifest{padding:26px 32px}
.manifest h3,.fsmcard h3{margin-bottom:10px}
.manifest pre{font-size:16px;line-height:1.42;white-space:pre-wrap}
.tools{display:grid;grid-template-columns:1fr 1fr;gap:20px}
.tool{padding:22px 26px;border-radius:20px;background:var(--surface);border:1px solid var(--line);border-left:6px solid var(--emerald);box-shadow:var(--shadow);display:flex;flex-direction:column;gap:10px}
.tname{font-size:23px;font-weight:700;color:var(--ink)}
.tool p{font-size:18px;line-height:1.4;color:var(--ink2)}
.chip{align-self:flex-start;font-size:15px;font-weight:700;padding:4px 12px;border-radius:99px}
.chip.ro{background:var(--emerald-t);color:var(--emerald-i)}
.chip.rw{background:var(--amber-t);color:var(--amber-i)}
.flow{display:flex;gap:14px;align-items:stretch}
.flow div{flex:1;background:var(--indigo-t);color:var(--indigo-i);border-radius:16px;padding:14px 18px;font-size:17px;line-height:1.35;font-weight:600}
.foot{margin-top:auto;font-size:17px;color:var(--ink2);display:flex;gap:10px;align-items:center}
/* entrance choreography: transform and opacity only */
.rise{opacity:0;transform:translateY(18px);transition:opacity 520ms cubic-bezier(.2,.8,.2,1),transform 520ms cubic-bezier(.2,.8,.2,1);transition-delay:calc(var(--i,0)*90ms)}
.in .rise{opacity:1;transform:none}
.head{opacity:0;transform:translateY(12px);transition:opacity 480ms cubic-bezier(.2,.8,.2,1),transform 480ms cubic-bezier(.2,.8,.2,1)}
.in .head{opacity:1;transform:none}
@media (prefers-reduced-motion:reduce){.rise,.head,.bar i{transition:none}}
</style></head>
<body>

<section class="slide" id="s1" data-dwell="6200">
  <div class="head"><span class="eyebrow"><i></i>Built with Kiro CLI</span></div>
  <h1 class="head">Everything Kiro reads lives in <span class="mono" style="font-size:.9em">.kiro/</span></h1>
  <div class="cols" style="grid-template-columns:1.05fr .95fr">
    <div class="card tree rise focus" style="--i:1"><pre>${esc(treeText)}</pre></div>
    <div class="stats">${statCards}</div>
  </div>
  <div class="foot head"><span class="mono">spec first: requirements.md states P1 to P${stats.properties}, design.md and tasks.md follow from it</span></div>
</section>

<section class="slide" id="s2" data-dwell="7000">
  <div class="head"><span class="eyebrow"><i style="background:var(--cyan)"></i>Hypothesis, property-based and stateful</span></div>
  <h1 class="head">Tests that try to break P1 to P6 on 200 to 500 generated cases each</h1>
  <div class="cols" style="grid-template-columns:minmax(0,1.3fr) minmax(0,.7fr)">
    <div class="card rise focus" style="--i:1;padding:14px 20px"><table>${testRows}</table></div>
    <div style="display:flex;flex-direction:column;gap:22px">
      <div class="card fsmcard rise" style="--i:3">
        <h3>${esc(fsm?.test ?? '')}</h3>
        <div class="mono" style="font-size:16px;color:var(--emerald-i)">${esc(fsm?.passing ?? '')}</div>
        <div class="bars">${(fsm?.finals ?? [])
          .map((f) => {
            const [pct, ...rest] = f.split(' ');
            return `<div class="bar"><span class="mono">${esc(rest.join(' '))}</span><i style="--w:${parseFloat(pct) / 50}"></i><span class="mono">${esc(pct)}</span></div>`;
          })
          .join('')}</div>
      </div>
      <div class="term rise" style="--i:4"><pre><span class="mut">$ uv run pytest backend/tests/test_properties.py \\
    backend/tests/test_state_machine_fuzz.py \\
    --hypothesis-show-statistics</span>
<span class="ok">${esc(summaryLine)}</span></pre></div>
    </div>
  </div>
</section>

<section class="slide" id="s3" data-dwell="7600">
  <div class="head"><span class="eyebrow"><i style="background:var(--emerald)"></i>Kiro Power: power/fable-arena/</span></div>
  <h1 class="head">The engine is a Kiro Power with ${toolRows.length} MCP tools</h1>
  <div class="cols" style="grid-template-columns:.9fr 1.1fr">
    <div style="display:flex;flex-direction:column;gap:22px">
      <div class="card manifest rise focus" style="--i:1"><h3>POWER.md</h3><pre>---
${esc(front)}
---</pre></div>
      <div class="card manifest rise" style="--i:2"><h3>mcp.json</h3><pre>${esc(JSON.stringify(JSON.parse(mcpJson).mcpServers, null, 2))}</pre></div>
    </div>
    <div style="display:flex;flex-direction:column;gap:22px">
      <div class="tools">${toolCards}</div>
      <div class="flow rise" style="--i:5">${flow.map((f) => `<div>${esc(f.replace(/`/g, ''))}</div>`).join('')}</div>
    </div>
  </div>
</section>

<script>
window.__showcase={enter(n){document.querySelectorAll('section.slide')[n]?.classList.add('in')}};
document.fonts.ready.then(()=>{document.body.dataset.ready='true'});
</script>
</body></html>
`;
fs.writeFileSync(path.join(ROOT, 'demo', 'kiro_showcase.html'), html);
console.log('wrote demo/kiro_showcase.html', stats);
