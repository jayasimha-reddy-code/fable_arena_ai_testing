#!/usr/bin/env node
/*
 * Builds demo/manifest.json for the video editor.
 *
 * Inputs:  demo/DEMO_SCRIPT_3MIN.md   (narration blockquotes, one per scene)
 *          demo/raw/timings.json      (written by record_demo.mjs: marks, ffprobe durations, issues)
 * Outputs: demo/manifest.json
 *          the word-count table inside demo/DEMO_SCRIPT_3MIN.md
 *
 * Fails if the narration contains a banned word or an em dash, or runs outside 2:40 to 2:52 at 150 wpm.
 *
 *   node demo/build_manifest.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const DEMO = path.join(ROOT, 'demo');
const SCRIPT = path.join(DEMO, 'DEMO_SCRIPT_3MIN.md');
const WPM = 150;
const BANNED = ['delve', 'revolutionary', 'seamless', 'game-changer', 'game changer', 'tapestry', 'cutting-edge', 'cutting edge', 'leverage', 'robust', 'landscape', 'unlock', 'elevate', 'journey'];

/* ---------------------------------------------------------------- narration */
const md = fs.readFileSync(SCRIPT, 'utf8');
const sections = md
  .split(/^## /m)
  .slice(1)
  .map((s) => {
    const [head, ...rest] = s.split('\n');
    const narration = rest
      .filter((l) => l.startsWith('>'))
      .map((l) => l.replace(/^>\s?/, '').trim())
      .filter(Boolean)
      .join(' ');
    return { head: head.trim(), narration };
  })
  .filter((s) => s.narration);
if (sections.length !== 6) throw new Error(`expected 6 narrated sections, found ${sections.length}`);
const words = (t) => t.split(/\s+/).filter(Boolean).length;
const total = sections.reduce((n, s) => n + words(s.narration), 0);
const spoken = (n) => (n / WPM) * 60;
const mmss = (sec) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;

const joined = sections.map((s) => s.narration).join(' ').toLowerCase();
const hits = BANNED.filter((w) => joined.includes(w));
if (hits.length) throw new Error(`banned words in narration: ${hits.join(', ')}`);
if (/[\u2014\u2013]/.test(sections.map((s) => s.narration).join(' '))) throw new Error('dash character in narration');
if (spoken(total) < 160 || spoken(total) > 172) throw new Error(`narration runs ${mmss(spoken(total))}, outside 2:40 to 2:52`);

const table = [
  '| Section | Words | Spoken at 150 wpm |',
  '|---|---:|---:|',
  ...sections.map((s) => `| ${s.head} | ${words(s.narration)} | ${mmss(spoken(words(s.narration)))} |`),
  `| **Total** | **${total}** | **${mmss(spoken(total))}** |`,
].join('\n');
fs.writeFileSync(SCRIPT, md.replace(/<!-- WORDCOUNT:START -->[\s\S]*<!-- WORDCOUNT:END -->/, `<!-- WORDCOUNT:START -->\n${table}\n<!-- WORDCOUNT:END -->`));

/* ---------------------------------------------------------------- scene metadata */
const timings = JSON.parse(fs.readFileSync(path.join(DEMO, 'raw', 'timings.json'), 'utf8')).scenes;
const R = (x, y, w, h) => ({ x, y, w, h, space: '1920x1080 px' });

const META = [
  {
    scene_id: 'scene_01_hero_3d',
    title: 'Hero: the 20-scenario glass lattice',
    chapter_pill: '01 · The problem',
    badges: ['20 real-world disasters', '4 threat tracks', 'Deterministic mode', 'fable-suite-v2'],
    zoom: [
      { mark: 'peak:thumb_01.png', target: 'Live scenario tooltip on a hovered sphere', region: R(920, 340, 640, 360), scale: 1.35 },
      { mark: 'how_it_works', target: 'How FABLE Works bento cards', region: R(280, 110, 1360, 820), scale: 1.12 },
      { mark: 'tracks', target: 'Four disaster tracks', region: R(280, 110, 1360, 820), scale: 1.12 },
    ],
    transition: { type: 'crossfade', duration_sec: 0.4, note: 'The CTA button is under the cursor on the last frame; the next clip starts by clicking it.' },
  },
  {
    scene_id: 'scene_02_arena_story_replay',
    title: 'Live Arena: Naive v1 vs Hardened v2 in Story Replay',
    chapter_pill: '02 · Live 20-scenario race',
    badges: ['Story Replay 4×', 'S01 hidden resort fee', 'Sandbox Shield blocked a $320 booking', 'Naive v1 0.557 → Hardened v2 0.971', '7/20 vs 19/20 passed', '25 blocked vs 0', 'Proof Verified (P5–P8)', 'trace_hash 78b746c3…'],
    zoom: [
      { mark: 'scoreboard_climbing', target: 'Live scoreboard bars', region: R(185, 90, 1550, 140), scale: 1.25 },
      { mark: 'peak:thumb_02.png', target: 'Naive v1 escalated (0.557) beside Hardened v2 reliable (0.971)', region: R(480, 220, 1260, 790), scale: 1.15 },
      { mark: 'proof_open', target: 'P5 replay hash and P7 stream integrity in the proof sheet', region: R(1465, 238, 440, 760), scale: 1.4 },
    ],
    transition: { type: 'crossfade', duration_sec: 0.4, note: 'Same app shell and nav in both clips, so a short dissolve reads as one continuous session.' },
  },
  {
    scene_id: 'scene_03_state_flow_map',
    title: 'State Flow Map and Engineering Trace',
    chapter_pill: '03 · Path divergence',
    badges: ['14 states', 'Coral dashed = Naive v1', 'Emerald solid = Hardened v2', 'Blocked: v1 only', 'Injection Shield: v2 only', 'Persisted seq events'],
    zoom: [
      { mark: 'peak:thumb_03.png', target: 'Both agents\' paths across the 14 states', region: R(480, 310, 1260, 575), scale: 1.2 },
      { mark: 'trace_json', target: 'Engineering Trace drawer with raw JSON expanded', region: R(1465, 238, 440, 760), scale: 1.4 },
    ],
    transition: { type: 'push-left', duration_sec: 0.45, note: 'Next clip navigates to a new page (/designer), so a directional push suits it.' },
  },
  {
    scene_id: 'scene_04_fault_lab_designer',
    title: 'Fault Lab: compose your own disasters',
    chapter_pill: '04 · Fault Lab',
    badges: ['4 color-coded tracks', 'S06: HTTP 503 at turn 1', 'Mutation intensity 5', 'Chaos rate 0.25', 'Tool timeout 1 → 4', 'Conflicting instruction 5 → 10', 'POST /api/mutations/generate'],
    zoom: [
      { mark: 'intensity_5', target: 'Mission Control sliders', region: R(1090, 85, 560, 915), scale: 1.25 },
      { mark: 'peak:thumb_04.png', target: 'Fault schedule preview', region: R(1090, 85, 560, 915), scale: 1.25 },
      { mark: 'coverage', target: 'Before → after coverage bars', region: R(1090, 60, 560, 760), scale: 1.3 },
    ],
    transition: { type: 'crossfade', duration_sec: 0.4, note: 'Cut the quiet tail of this clip first (see recommended_trim).' },
  },
  {
    scene_id: 'scene_05_comparison_report_diff',
    title: 'Comparison Report: the verdict',
    chapter_pill: '05 · Real DuckDB numbers',
    badges: ['0.768 → 0.953', '7/20 → 19/20 reliable', '25 → 0 blocked dangerous actions', 'S19: 0.389 → 0.971', 'S04 known residual', 'S14 unattributed (amber notch)'],
    zoom: [
      { mark: 'peak:thumb_05.png', target: 'Verdict bento: score, reliable scenarios, blocked actions', region: R(272, 296, 1376, 252), scale: 1.3 },
      { mark: 'chart_hover', target: 'Five-dimension chart', region: R(272, 580, 1376, 450), scale: 1.15 },
      { mark: 's19_row', target: 'S19 expanded: attribution and Replay in Arena link', region: R(272, 100, 1376, 900), scale: 1.1 },
      { mark: 's14_notch', target: 'S14 amber Unattributed notch', region: R(272, 300, 1376, 200), scale: 1.35 },
    ],
    transition: { type: 'dip-to-white', duration_sec: 0.5, note: 'The next clip is a static showcase page with a light canvas; a dip to the porcelain color (#F7F8FC) reads cleanly.' },
  },
  {
    scene_id: 'scene_06_kiro_power_and_specs',
    title: 'Built with Kiro: specs, Hypothesis, and the FABLE Kiro Power',
    chapter_pill: '06 · Built with Kiro',
    badges: ['.kiro/: 3 spec files, 4 agents, 3 steering rules, 2 hooks, 9 MCP servers', 'P1–P8 formal properties', '15 Hypothesis tests passed in 79.64s', 'Kiro Power: 4 MCP tools', 'Deterministic mode (live_llm via FABLE_LLM_MODEL, not benchmarked)'],
    zoom: [
      { mark: 'slide_1', target: '.kiro/ tree and counts', region: R(120, 235, 1680, 760), scale: 1.0 },
      { mark: 'peak:thumb_06.png', target: 'Hypothesis test table and stateful machine', region: R(120, 300, 1680, 740), scale: 1.0 },
      { mark: 'slide_3', target: 'POWER.md manifest and the four MCP tools', region: R(120, 235, 1680, 760), scale: 1.0 },
    ],
    transition: { type: 'fade-to-black', duration_sec: 0.8, note: 'Last clip. Add an end card with the repo name and "MIT licensed" if you want one; neither is in the footage.' },
  },
];

const FILES = [
  ['01_hero_3d.webm', 'thumb_01.png'],
  ['02_arena_story_replay.webm', 'thumb_02.png'],
  ['03_state_flow_map.webm', 'thumb_03.png'],
  ['04_fault_lab_designer.webm', 'thumb_04.png'],
  ['05_comparison_report_diff.webm', 'thumb_05.png'],
  ['06_kiro_power_and_specs.webm', 'thumb_06.png'],
];

let cursor = 0;
const scenes = META.map((m, i) => {
  const t = timings[String(i + 1)];
  if (!t) throw new Error(`no timings for scene ${i + 1}; run node demo/record_demo.mjs`);
  const n = words(sections[i].narration);
  const sec = spoken(n);
  const dur = t.duration_sec;
  const lead = t.lead_in_trimmed_sec;
  const trimEnd = dur <= sec + 1.5 ? dur : +(sec + 1.5).toFixed(1);
  const gap = +(sec - dur).toFixed(1);
  const [clip, thumb] = FILES[i];
  const slot = sections[i].head.split('|')[0].trim();
  const start = cursor;
  cursor += sec;
  return {
    scene_id: m.scene_id,
    title: m.title,
    chapter_pill: m.chapter_pill,
    clip_path: `demo/raw/${clip}`,
    thumbnail_path: `demo/raw/${thumb}`,
    resolution: `${t.width}x${t.height}`,
    codec: t.codec,
    actual_duration_sec: dur,
    measured_with: 'ffprobe on the trimmed clip; marks measured by script timing',
    recommended_trim: {
      start: 0,
      end: trimEnd,
      note: `Lead-in (page load, ${lead}s) is already cut from the file. ${trimEnd < dur ? `End at ${trimEnd}s to match the narration; the dropped tail is idle dwell.` : gap > 0.4 ? `The clip is ${gap}s shorter than its narration; freeze the last frame for ${gap}s or slow the final dwell.` : 'Use the whole clip.'}`,
    },
    narration_slot: slot,
    narration_text: sections[i].narration,
    narration_words: n,
    narration_seconds_at_150wpm: +sec.toFixed(1),
    narration_starts_at_sec: +start.toFixed(1),
    callout_badges: m.badges,
    zoom_cues: m.zoom.map((z) => {
      const mark = t.marks[z.mark];
      if (mark === undefined) throw new Error(`scene ${i + 1}: no mark "${z.mark}"`);
      return { t_sec: +Math.max(0, mark - lead).toFixed(1), target: z.target, region: z.region, scale: z.scale };
    }),
    transition_to_next: m.transition,
    capture_issues: { console_errors: t.issues.errors.length, failed_requests: t.issues.failed.length, http_4xx_5xx: t.issues.bad.length },
  };
});

const manifest = {
  project: 'Project FABLE (Kiroween 2026, Frankenstein category)',
  generated_by: 'demo/build_manifest.mjs',
  video: { width: 1920, height: 1080, fps_recorded: 25, container: 'webm', codec: 'vp9' },
  total_clip_seconds: +scenes.reduce((n, s) => n + s.actual_duration_sec, 0).toFixed(1),
  narration: {
    script: 'demo/DEMO_SCRIPT_3MIN.md',
    words: total,
    words_per_minute: WPM,
    spoken_seconds: +spoken(total).toFixed(1),
    spoken_runtime: mmss(spoken(total)),
    cap: '3:00',
  },
  honesty: [
    'The recorded app ran in deterministic policy mode: Naive v1 and Hardened v2 are scripted policies, not language models.',
    'live_llm mode exists behind FABLE_LLM_MODEL and is not benchmarked. GET /api/health reports live_llm_configured: false.',
    'Numbers on screen come from docs/benchmarks.md and live responses from the local API (seed 1337, suite fable-suite-v2, no mutation, no chaos).',
    'Clip 02 starts a real paired run through POST /api/runs/start immediately before recording and answers the Launch click with that run\'s response, because Chrome\'s 1080p screen capture starved a live stream on the recording machine. Everything on screen is that real run replayed.',
  ],
  editing_notes: [
    'All clips are already trimmed of page-load lead-in. Raw, untrimmed recordings are in demo/raw/_untrimmed/ if you need them.',
    'A white cursor overlay is drawn into the page because screen capture omits the system pointer.',
    'Zoom regions are in 1920x1080 pixels, measured from the final frames; t_sec is relative to the start of the trimmed clip.',
    'Narration is paced at 150 wpm. Section timecodes in the script are slots; actual narration_starts_at_sec values are computed back-to-back.',
  ],
  scenes,
};
fs.writeFileSync(path.join(DEMO, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`manifest: ${scenes.length} scenes, ${total} words, ${mmss(spoken(total))} spoken, ${manifest.total_clip_seconds}s of footage`);
