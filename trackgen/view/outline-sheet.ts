// Outline sheets of generated tracks (development only): seeds a..b of one layout as a grid of plans, with the
// start line, corners coloured by kind, pads and box rows. Drawn as SVG and photographed by one Chrome page.
//   node --import tsx trackgen/view/outline-sheet.ts --out <file.jpg> [--layout mixed] [--length medium] [--class kart] [--seeds 0-19]
import { chromium } from 'playwright';
import { generateTrack } from '../index';
import type { CornerKind, TrackData } from '../../src/seams/track';

const args = process.argv.slice(2);
const opt = (name: string, fallback: string) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : fallback; };
const [a, b] = opt('seeds', '0-19').split('-').map(Number);
const layout = opt('layout', 'mixed') as TrackData['layout'];
const length = opt('length', 'medium') as TrackData['length'];
const carClass = opt('class', 'kart') as TrackData['carClass'];
const elevation = opt('elevation', 'auto') as 'auto' | 'gentle' | 'rolling' | 'wild';
const out = opt('out', 'sheet.jpg');
const COLOUR: Record<CornerKind, string> = { kink: '#9ad1ff', sweeper: '#4fa3ff', bend: '#ffd04f', hairpin: '#ff5a4f', chicane: '#ff9f2e', esses: '#7dff8a', double: '#d47dff', carousel: '#ff7dd9' };

function plan(t: TrackData, size: number): string {
  const { x, z, halfWidth, y } = t.centre;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < x.length; i++) { minX = Math.min(minX, x[i]); maxX = Math.max(maxX, x[i]); minZ = Math.min(minZ, z[i]); maxZ = Math.max(maxZ, z[i]); }
  const span = Math.max(maxX - minX, maxZ - minZ) * 1.12, k = size / span;
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const px = (i: number) => ((x[i] - cx) * k + size / 2).toFixed(1), pz = (i: number) => ((z[i] - cz) * k + size / 2).toFixed(1);
  const road = x.map((_, i) => `${i ? 'L' : 'M'}${px(i)},${pz(i)}`).join('') + 'Z';
  const at = (d: number) => Math.round(d / t.step) % x.length;
  let svg = `<path d="${road}" fill="none" stroke="#2a2d36" stroke-width="${(halfWidth[0] * 2 * k + 3).toFixed(1)}" stroke-linejoin="round"/>`;
  svg += `<path d="${road}" fill="none" stroke="#5b606e" stroke-width="${(halfWidth[0] * 2 * k).toFixed(1)}" stroke-linejoin="round"/>`;
  // Height as a tint on the centre line: low blue, high orange.
  const ys = y.length ? y : x.map(() => 0);
  const lo = Math.min(...ys), hi = Math.max(...ys);
  for (let i = 0; i < x.length; i += 2) {
    const f = hi - lo > 0.5 ? (ys[i] - lo) / (hi - lo) : 0.5;
    const j = (i + 2) % x.length;
    svg += `<line x1="${px(i)}" y1="${pz(i)}" x2="${px(j)}" y2="${pz(j)}" stroke="hsl(${220 - 190 * f},80%,60%)" stroke-width="1.6"/>`;
  }
  for (const c of t.corners) {
    const i = at(c.apex);
    svg += `<circle cx="${px(i)}" cy="${pz(i)}" r="5" fill="${COLOUR[c.kind]}" stroke="#000" stroke-width="1"/>`;
  }
  for (const p of t.pads) { const i = at(p.distance); svg += `<rect x="${+px(i) - 3}" y="${+pz(i) - 3}" width="6" height="6" fill="#3cf0ff"/>`; }
  for (const r of t.ramps) { const i = at(r.distance + r.length); svg += `<path d="M${px(i)},${+pz(i) - 7}l6,10h-12z" fill="#fff" stroke="#000"/>`; }
  svg += `<circle cx="${px(0)}" cy="${pz(0)}" r="6" fill="#fff" stroke="#000" stroke-width="2"/>`;
  return svg;
}

const tile = 300, cols = 5;
const tracks = Array.from({ length: b - a + 1 }, (_, n) => generateTrack({ seed: a + n, index: 0, environment: 'circuit', length, layout, carClass, elevation }));
const cells = tracks.map(t => {
  const kinds = t.corners.map(c => c.kind[0]).join('');
  const rise = Math.max(...t.centre.y) - Math.min(...t.centre.y);
  // The height along the lap under the plan: start line at the left, ramps as white ticks.
  const ph = 70, ys = t.centre.y, lo = Math.min(...ys), hi = Math.max(...ys), span = Math.max(1, hi - lo);
  const prof = ys.map((v, i) => `${i ? 'L' : 'M'}${(8 + (i / ys.length) * (tile - 16)).toFixed(1)},${(ph - 6 - ((v - lo) / span) * (ph - 14)).toFixed(1)}`).join('');
  const ticks = t.ramps.map(r => { const x = 8 + ((r.distance + r.length) / t.lap) * (tile - 16); return `<line x1="${x}" y1="4" x2="${x}" y2="${ph - 4}" stroke="#fff" stroke-dasharray="2 2"/>`; }).join('');
  const profile = `<svg width="${tile}" height="${ph}"><rect x="0" y="0" width="${tile}" height="${ph}" fill="#1d2027"/>${ticks}<path d="${prof}" fill="none" stroke="#ffb547" stroke-width="2"/><text x="10" y="14" fill="#aaa" font-size="11">${span.toFixed(0)} m rise</text></svg>`;
  return `<div style="width:${tile}px"><svg width="${tile}" height="${tile}">${plan(t, tile)}</svg>${profile}<div class="l">seed ${t.seed} · ${Math.round(t.lap)} m · ${t.corners.length} corners · ${kinds}${rise > 0.5 ? ` · rise ${rise.toFixed(0)} m` : ''}${t.ramps.length ? ` · ${t.ramps.length} jump` : ''}</div></div>`;
}).join('');
const legend = Object.entries(COLOUR).map(([k, c]) => `<span style="color:${c}">● ${k}</span>`).join(' ');
const html = `<body style="margin:0;background:#15171c;font:12px sans-serif;color:#ddd"><div style="padding:8px 10px;font-size:15px">${layout} · ${length} · ${carClass} · elevation ${elevation} · seeds ${a}-${b} &nbsp; ${legend} <span style="color:#3cf0ff">■ pad</span> △ jump ○ start</div><div style="display:grid;grid-template-columns:repeat(${cols},${tile}px)">${cells}</div><style>.l{padding:2px 8px 8px;height:30px;overflow:hidden}</style></body>`;
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: cols * tile, height: 400 } });
  await page.setContent(html);
  await page.screenshot({ path: out, type: 'jpeg', quality: 80, fullPage: true });
} finally { await browser.close(); }
console.log('wrote', out);
