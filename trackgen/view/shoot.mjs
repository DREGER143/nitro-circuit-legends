// Pictures of generated tracks through the game's own world code (development only, never shipped).
//   node trackgen/view/shoot.mjs --out <dir> [--env circuit,canyon] [--seeds 0-3] [--length medium] [--layout mixed]
//        [--class kart] [--views chase,aerial,top,start] [--tier desktop|mobile] [--size 1920x1080] [--sheet 0-19]
// One Chrome for the whole session (the shader cache grows with every launch), one page, every picture in it.
// Views: start (behind the grid), chase (three places round the lap), pad and box (just before the first pad and box row),
// aerial (70 m back, 45 m up), top (the whole track). --sheet a-b makes one contact sheet per environment of the top views of seeds a..b (JPEG).
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const template = resolve(here, '../..');
const repo = resolve(template, '../../..');
const modules = join(template, 'node_modules');
const three = join(modules, 'three/src');
const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : fallback; };
const out = resolve(opt('out', join(repo, '../notes/tracks/shots')));
const envs = opt('env', 'circuit,canyon').split(',');
const span = s => { const [a, b] = s.split('-').map(Number); return Array.from({ length: (b ?? a) - a + 1 }, (_, i) => a + i); };
const seeds = span(opt('seeds', '0'));
const length = opt('length', 'medium'), layout = opt('layout', 'mixed'), carClass = opt('class', 'kart');
const views = opt('views', 'start,chase,aerial,top').split(',');
const tier = opt('tier', 'desktop');
const [W, H] = opt('size', '1920x1080').split('x').map(Number);
// A free port in the tracks stream's range, so two sessions can run side by side.
const PORT = 26200 + Math.floor(Math.random() * 90);
const sheet = args.includes('--sheet') ? span(opt('sheet', '0-19')) : null;
mkdirSync(out, { recursive: true });

const packDirs = ['track-kit', 'wilds-kit', 'sky-kit'].map(id => join(repo, 'packs', id, 'src/assets'));
const registry = {
  name: 'track-registry',
  setup(b) {
    b.onResolve({ filter: /^track-registry$/ }, () => ({ path: 'track-registry', namespace: 'registry' }));
    b.onLoad({ filter: /.*/, namespace: 'registry' }, () => {
      const files = packDirs.flatMap(dir => readdirSync(dir).filter(f => f.endsWith('.ts')).map(f => join(dir, f)));
      const lines = files.map((f, i) => `import * as m${i} from ${JSON.stringify(f)};`);
      lines.push(`export const MODULES = Object.fromEntries([${files.map((_, i) => `m${i}`).join(',')}].map(m => [m.info.id, m]));`);
      return { contents: lines.join('\n'), resolveDir: template, loader: 'ts' };
    });
  },
};
const bundle = await build({
  entryPoints: [join(here, 'view.ts')], bundle: true, format: 'esm', target: 'es2022', write: false, nodePaths: [modules],
  plugins: [registry, { name: 'single-three', setup(b) {
    const entries = { three: 'Three.js', 'three/webgpu': 'Three.WebGPU.js', 'three/tsl': 'Three.TSL.js' };
    b.onResolve({ filter: /^three(?:\/(?:webgpu|tsl|src\/.*))?$/ }, ({ path }) => ({ path: join(three, entries[path] ?? path.slice('three/src/'.length)) }));
  } }],
  logLevel: 'error',
});
const js = bundle.outputFiles[0].text;
const html = `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#000;overflow:hidden}#app{width:100vw;height:100vh}</style><div id="app"></div><script type="module" src="/view.js"></script>`;
const server = createServer((req, res) => {
  if (req.url === '/view.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); res.end(js); }
  else { res.writeHead(200, { 'content-type': 'text/html' }); res.end(html); }
}).listen(PORT);

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--ignore-gpu-blocklist'] });
const results = [];
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', e => console.log('pageerror', e.message));
  await page.goto(`http://127.0.0.1:${PORT}/`);
  await page.waitForFunction(() => document.title === 'ready', null, { timeout: 60000 });
  await page.evaluate(([w, h]) => window.trackView.size(w, h), [W, H]);
  if (args.includes('--restarts')) {
    const counts = await page.evaluate(r => window.trackView.restarts(r, 6), { seed: seeds[0], index: 0, environment: envs[0], length, layout, carClass });
    console.log('restarts', JSON.stringify(counts));
  } else if (!sheet) {
    for (const environment of envs) for (const seed of seeds) {
      const info = await page.evaluate(r => window.trackView.load(r.request, r.tier), { request: { seed, index: Number(opt('index', '0')), environment, length, layout, carClass }, tier });
      for (const view of views) {
        const shots = view === 'chase' ? [0.18, 0.47, 0.73] : [0.0];
        for (const [k, f] of shots.entries()) {
          const distance = view === 'start' ? -9 : view === 'top' ? 0 : info.lap * f;
          if (opt('lights', '')) await page.evaluate(n => window.trackView.lights(n), Number(opt('lights', '0')));
          const stats = await page.evaluate(s => window.trackView.show(s), { view, distance });
          const name = `${environment}-${carClass}-${length}-${layout}-s${seed}${opt('index', '0') !== '0' ? 'i' + opt('index', '0') : ''}-${view}${shots.length > 1 ? k : ''}-${tier}.jpg`;
          await page.screenshot({ path: join(out, name), type: 'jpeg', quality: 78 });
          results.push({ name, ...stats });
        }
      }
      results.push({ environment, seed, info });
    }
  } else {
    for (const environment of envs) {
      const tile = 400;
      await page.setViewportSize({ width: tile, height: tile });
      await page.evaluate(() => window.trackView.size(400, 400));
      const tiles = [];
      for (const seed of sheet) {
        const info = await page.evaluate(r => window.trackView.load(r.request, 'desktop'), { request: { seed, index: 0, environment, length, layout, carClass } });
        await page.evaluate(() => window.trackView.show({ view: 'top' }));
        tiles.push({ seed, data: (await page.screenshot({ type: 'jpeg', quality: 78 })).toString('base64'), fingerprint: info.fingerprint, lap: info.lap });
      }
      const cols = 5, rows = Math.ceil(tiles.length / cols);
      await page.setViewportSize({ width: cols * tile, height: rows * (tile + 28) });
      await page.setContent(`<body style="margin:0;background:#111;font:14px sans-serif;color:#eee;display:grid;grid-template-columns:repeat(${cols},${tile}px)">${tiles.map(t => `<div><img src="data:image/jpeg;base64,${t.data}" width="${tile}" height="${tile}"><div style="height:28px;padding:4px 8px;box-sizing:border-box">seed ${t.seed} · ${Math.round(t.lap)} m · ${t.fingerprint.split('.').length} corners</div></div>`).join('')}</body>`);
      const name = `sheet-${environment}-${carClass}-${length}-${layout}-seeds${sheet[0]}-${sheet[sheet.length - 1]}.jpg`;
      await page.screenshot({ path: join(out, name), type: 'jpeg', quality: 66, fullPage: true });
      results.push({ name });
      await page.goto(`http://127.0.0.1:${PORT}/`);
      await page.waitForFunction(() => document.title === 'ready', null, { timeout: 60000 });
    }
  }
} finally {
  await browser.close();
  server.close();
}
writeFileSync(join(out, 'shots.json'), JSON.stringify(results, null, 1));
for (const r of results) console.log(JSON.stringify(r));
