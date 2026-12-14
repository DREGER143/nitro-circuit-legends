// The cars turntable (development only): bundles scripts/cars-turntable/main.ts in memory and serves it, or
// captures pictures of scripted moments in real Chrome (WebGPU) as JPEG.
//   node scripts/cars-turntable.mjs serve [--port 26301]
//   node scripts/cars-turntable.mjs capture <shots.json> <out dir> [--port 26302]
//   node scripts/cars-turntable.mjs audio <sheet directory> [--port 26312] [--watch]
// shots.json: [{ "name": "pack-kart", "query": "scenario=pack&class=kart", "t": 2.5, "w": 1920, "h": 1080 }, ...]
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(root, 'package.json'));
const modules = realpathSync(join(root, 'node_modules'));
const three = join(modules, 'three/src');
const args = process.argv.slice(2);
const mode = args[0] ?? 'serve';
const portArg = args.indexOf('--port');
const port = portArg >= 0 ? Number(args[portArg + 1]) : mode === 'audio' ? 26312 : mode === 'serve' ? 26301 : 26302;

async function bundle() {
  const result = await require('esbuild').build({
    absWorkingDir: root,
    ...(mode === 'audio' ? { stdin: { resolveDir: root, contents: `
      import { createAudio } from './src/audio/index';
      import { frameAt } from './scripts/cars-turntable/scenarios';
      window.audioTurntable = {createAudio, frameAt};
    ` } } : { entryPoints: ['scripts/cars-turntable/main.ts'] }),
    bundle: true, format: 'esm', target: 'es2022', write: false, minify: false, sourcemap: false,
    nodePaths: [modules],
    plugins: [{
      name: 'single-three-runtime',
      setup(builder) {
        const entries = { three: 'Three.js', 'three/webgpu': 'Three.WebGPU.js', 'three/tsl': 'Three.TSL.js' };
        builder.onResolve({ filter: /^three(?:\/(?:webgpu|tsl|src\/.*))?$/ }, ({ path }) => ({
          path: join(three, entries[path] ?? path.slice('three/src/'.length)),
        }));
      },
    }],
  });
  return result.outputFiles[0].text;
}

const page = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Cars turntable</title><style>html,body{margin:0;height:100%;background:#20242b;overflow:hidden}#app{position:fixed;inset:0}</style>
</head><body><div id="app"></div><script type="module" src="main.js"></script></body></html>`;

async function serve() {
  let code = await bundle();
  const server = createServer((req, res) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/' || url.pathname === '/index.html') {
      res.writeHead(200, { 'content-type': 'text/html' }).end(page);
    } else if (url.pathname === '/main.js') {
      res.writeHead(200, { 'content-type': 'text/javascript' }).end(code);
    } else if (url.pathname.startsWith('/avatar/')) {
      const file = join(root, 'assets/avatar', url.pathname.slice('/avatar/'.length).replace(/[^a-z0-9.-]/gi, ''));
      if (existsSync(file)) res.writeHead(200, { 'content-type': 'image/png' }).end(readFileSync(file));
      else res.writeHead(404).end();
    } else res.writeHead(404).end();
  });
  await new Promise(done => server.listen(port, '127.0.0.1', done));
  return { server, rebuild: async () => { code = await bundle(); } };
}

if (mode === 'serve') {
  await serve();
  console.log(`Cars turntable on http://127.0.0.1:${port}/?scenario=pack&class=mix`);
} else if (mode === 'capture') {
  const shots = JSON.parse(readFileSync(args[1], 'utf8'));
  const out = args[2];
  mkdirSync(out, { recursive: true });
  const { server } = await serve();
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--ignore-gpu-blocklist'] });
  const report = [];
  try {
    for (const shot of shots) {
      const context = await browser.newContext({ viewport: { width: shot.w ?? 1920, height: shot.h ?? 1080 }, deviceScaleFactor: 1 });
      if (shot.audit) await context.addInitScript(() => {
        window.shaderAudit = new Set();
        const create = GPUDevice.prototype.createShaderModule;
        GPUDevice.prototype.createShaderModule = function (descriptor) { window.shaderAudit.add(descriptor.code); return create.call(this, descriptor); };
      });
      const tab = await context.newPage();
      const errors = [];
      tab.on('pageerror', e => errors.push(String(e.message ?? e)));
      tab.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
      await tab.goto(`http://127.0.0.1:${port}/?${shot.query}&t=0`);
      await tab.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 120000 }).catch(() => errors.push('not ready'));
      let info = null;
      if (!errors.length) {
        info = await tab.evaluate(t => window.tt.at(t), shot.t ?? 2);
        if (shot.cpu) info.cpuMs = await tab.evaluate(() => window.tt.cpu(120));
        if (shot.split) info.split = await tab.evaluate(() => window.tt.split(120));
        await tab.screenshot({ path: join(out, `${shot.name}.jpg`), type: 'jpeg', quality: 80 });
        if (shot.audit) {
          const { createHash } = await import('node:crypto');
          const city = JSON.parse(readFileSync(join(root, 'scripts/city-shaders.json'), 'utf8')).hashes;
          const texts = await tab.evaluate(() => [...window.shaderAudit]);
          const hashes = texts.map(code => [createHash('sha256').update(code).digest('hex').slice(0, 16), code]);
          info.shaders = { total: hashes.length, notCity: hashes.filter(([h]) => !city.includes(h)).map(([h, code]) => h + ':' + code.length + (code.includes('skin') ? ':skin' : '') + (code.includes('fog') ? ':fog' : '') + (code.includes('nodeUniform') ? '' : '')) };
          if (shot.texts) for (const [h, code] of hashes) if (!city.includes(h)) writeFileSync(join(shot.texts, h + '.wgsl'), code);
        }
      }
      report.push({ name: shot.name, info, errors: errors.slice(0, 3) });
      console.log(JSON.stringify(report.at(-1)));
      await context.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
}

if (mode === 'audio') {
  const out = args[1];
  if (!out || out.startsWith('--')) throw new Error('audio requires a sheet directory');
  mkdirSync(out, { recursive: true });
  const { server, rebuild } = await serve();
  const { chromium } = require('playwright');
  let browser;
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-gpu'] });
    const tab = await browser.newPage();
    const check = async () => {
      await tab.goto(`http://127.0.0.1:${port}/`);
      await tab.waitForFunction(() => window.audioTurntable);
      const { rows, jpeg, cpu, failures } = await tab.evaluate(audioCheck);
      console.table(rows);
      console.log('Eight-racer update, ms/frame', cpu);
      writeFileSync(join(out, 'race-sound.jpg'), Buffer.from(jpeg.split(',')[1], 'base64'));
      if (failures.length) throw new Error(failures.join('\n'));
    };
    if (args.includes('--watch')) {
      const { createInterface } = await import('node:readline/promises');
      const input = createInterface({input: process.stdin, output: process.stdout});
      try {
        do {
          try { await rebuild(); await check(); } catch (error) { console.error(error); }
        } while (await input.question('Render again in this Chrome? [r/q] ') === 'r');
      } finally { input.close(); }
    } else await check();
  } finally { await browser?.close(); server.close(); }
}

// Runs in one Chrome tab. Render a matched reference for each change so an engine cannot
// pass the test for a missing cue. Clip checks always inspect the complete stereo mix.
async function audioCheck() {
  const {createAudio, frameAt} = window.audioTurntable;
  const rate = 48000, step = 1 / 60, probes = [], failures = [], cpu = {};
  const add = (name, options = {}) => probes.push({name, ...options});
  for (const digit of [3,2,1]) add('Countdown ' + digit, {event: {type: 'countdown', digit}});
  add('Go', {event: {type: 'go'}});
  for (const [car, variant] of [['kart','classic'], ['regular','coupe'], ['regular','hatch'], ['regular','muscle'], ['regular','saloon'], ['scifi','twin']])
    add(car === 'regular' ? 'Motor · ' + variant : 'Motor · ' + car, {car, variant, feature: 'motor', moving: true, seconds: 1.2});
  add('Kart · throttle brap', {car: 'kart', feature: 'brap', moving: true});
  add('Coupe · upshift', {car: 'regular', feature: 'shift', moving: true});
  add('Turbine · boost roar', {car: 'scifi', feature: 'boost', moving: true});
  for (const [name, feature, car] of [
    ['Tyre slide','slide','kart'], ['Hover slide','slide','scifi'], ['Off-track rumble','rough','regular'],
    ['Wind at speed','wind','kart'], ['Held drift charge','charge','kart'],
    ['Crowd · grid','grid','kart'], ['Crowd · finish','stands','kart'],
    ['Rocket · flight','rocket','kart'], ['Mine · beacon','mine','kart'],
  ]) add(name, {feature, car, moving: true, seconds: feature === 'mine' ? 1.32 : .8});
  add('Drift initiation', {event: {type: 'driftStart'}});
  for (const [label, type] of [['Charge chime','driftTier'], ['Drift burst','driftBurst'], ['Start boost','startBoost']])
    for (const tier of [1,2,3]) add(label + ' ' + tier, {event: {type, tier}});
  for (const [name,type] of [['Boost pad','boostPad'],['Nitro','nitro'],['Slipstream','slipstream'],['Item pickup','itemPickup']])
    add(name, {event: {type}});
  for (const item of ['burst','rocket','mine','shockwave','shield']) add('Use · ' + item, {event: {type: 'itemUse',item}});
  add('Shield block', {event: {type: 'shieldBlock'}});
  for (const [name,type] of [['Explosion','itemHit'],['Wall scrape','wall'],['Body contact','bump'],['Landing','landing']])
    for (const [size,strength] of [['small',.20],['medium',.55],['large',1]]) add(name + ' · ' + size, {event: {type,strength}});
  for (const [name,type] of [['Jump','jump'],['Recovery','recover'],['Overtake','overtake'],['Overtaken','overtaken'],['Lap','lap'],['Final lap','finalLap']])
    add(name, {event: {type}});
  for (let place = 1; place <= 8; place++) add('Finish · P' + place, {event: {type:'finish',place}, seconds: 1.85});
  add('Pack · eight karts', {feature:'pack', tier:'desktop', moving:true, seconds:10});
  add('Pack · split mobile', {feature:'pack', tier:'mobile', moving:true, seconds:10});
  add('Pause and resume', {feature:'pause', moving:true});

  async function render(probe, reference) {
    const {seconds = .8, feature, car = 'kart', tier = 'desktop'} = probe;
    const ctx = new OfflineAudioContext(2, Math.round(rate * seconds), rate);
    const audio = createAudio({context:ctx, output:ctx.destination, tier});
    let updates = 0, elapsed = 0;
    const pack = feature === 'pack';
    function update(t, i) {
      const f = frameAt({scenario:'pack', classes:pack && tier === 'mobile' ? 'mix' : car, variant:0, grid:pack ? 8 : 1}, t, step);
      let event = !reference && i === 0 && probe.event;
      const racers = f.racers.map((r, seat) => {
        const motor = feature === 'motor';
        const shift = feature === 'shift';
        const speedNorm = pack ? .60 + .35 * Math.sin(2*t + seat) : motor ? Math.min(1.05, .10 + .82*t)
          : shift ? (reference ? .407 : .407 + .13*t) : feature ? .75 : .02;
        const slide = feature === 'charge' || (feature === 'slide' && !reference);
        return {...r, variant:probe.variant ?? (car === 'regular' ? 'coupe' : r.variant),
          position:pack ? r.position : [0,0,0], rotation:pack ? r.rotation : [0,0,0,1],
          speedNorm, speed:feature === 'wind' && reference ? 0 : speedNorm * 28,
          throttle:feature === 'brap' ? (!reference && t > .18 ? 1 : .12) : feature ? .77 : .04,
          drift:{dir:slide || (pack && i % 120 < 35) ? 1 : 0, charge:.78, tier:feature === 'charge' && !reference ? 2 : 0},
          boost:{level:feature === 'boost' && !reference ? .94 : 0, kind:'nitro'},
          surface:feature === 'rough' && !reference ? 'rough' : 'road',
        };
      });
      if (pack && i % 23 === 0) event = {type:'itemHit',strength:1,seat:i % 8};
      const events = event ? [{seat:0,at:racers[event.seat ?? 0].position,...event}] : [];
      if (pack && i % 17 === 0) events.push({type:'driftBurst',tier:3,seat:0,at:racers[0].position});
      const projectiles = !reference && (feature === 'mine' || feature === 'rocket' || pack)
        ? [{id:1,kind:feature === 'mine' ? 'mine' : 'rocket',owner:1,age:t,position:pack ? racers[1].position : [2 - 5*t,0,2+t],heading:0,radius:0}] : [];
      const frame = {...f, racers, local:pack ? [0,2,4,6] : [0], events, projectiles,
        phase:feature === 'grid' && !reference ? 'countdown' : feature === 'stands' && !reference ? 'finished' : 'racing'};
      if (feature === 'pause' && i === 12) audio.pause();
      if (feature === 'pause' && i === 29) audio.resume();
      const before = performance.now();
      audio.update(frame, step);
      elapsed += performance.now() - before;
      updates++;
    }
    try {
      update(0, 0);
      const frames = probe.moving ? Math.ceil(seconds * 60) : 1;
      const steps = [];
      for (let i = 1; i < frames; i++) steps.push(ctx.suspend(i / 60));
      const rendered = ctx.startRendering();
      for (const [j, checkpoint] of steps.entries()) {
        await checkpoint;
        update(ctx.currentTime, j + 1);
        await ctx.resume();
      }
      const buffer = await rendered;
      if (pack) cpu[tier] = Number((elapsed / updates).toFixed(4));
      return buffer;
    } finally { audio.dispose(); }
  }

  const columns = 4, tileWidth = 314, tileHeight = 77, margin = 24, header = 88;
  const sheet = document.createElement('canvas');
  sheet.width = columns * tileWidth + 2*margin;
  sheet.height = header + Math.ceil(probes.length / columns) * tileHeight + margin;
  const g = sheet.getContext('2d');
  g.fillStyle = '#111b29'; g.fillRect(0,0,sheet.width,sheet.height);
  g.fillStyle = '#f5f4ed'; g.font = 'bold 26px system-ui'; g.fillText('Track racing  /  sound check', margin, 38);
  g.fillStyle = '#b7ccd1'; g.font = '14px system-ui';
  g.fillText('Stereo envelopes at individual scale   ·   cue change against matched mix   ·   levels in dBFS   ·   Chrome, 48 kHz', margin, 65);
  const rows = [], references = new Map();
  const db = v => 20 * Math.log10(Math.max(1e-9,v));
  for (const [index, probe] of probes.entries()) {
    const mix = await render(probe, false);
    let ref;
    if (!['motor','pack','pause'].includes(probe.feature)) {
      // Event-only cases all have the same engine, seed, controls and listener.
      const key = probe.event ? 'idle-' + mix.length : probe.name;
      if (!references.has(key)) references.set(key, await render(probe, true));
      ref = references.get(key);
    }
    let peak = 0, power = 0, mixPeak = 0, clipped = false;
    const width = tileWidth - 16, envelope = new Float32Array(width);
    for (let c = 0; c < 2; c++) {
      const samples = mix.getChannelData(c), baseline = ref?.getChannelData(c);
      for (let j = 0; j < samples.length; j++) {
        const sample = samples[j], delta = Math.abs(sample - (baseline?.[j] ?? 0));
        const bin = Math.floor(j * width / samples.length);
        envelope[bin] = Math.max(envelope[bin], delta);
        peak = Math.max(peak, delta);
        mixPeak = Math.max(mixPeak, Math.abs(sample));
        power += delta * delta;
        if (!Number.isFinite(sample) || Math.abs(sample) >= 1) clipped = true;
      }
      if (probe.feature === 'pause') {
        const loudest = (a,b) => samples.slice(rate*a,rate*b).reduce((m,s) => Math.max(m,Math.abs(s)),0);
        if (loudest(.25,.46) > .0001 || loudest(.56,.76) < .02) failures.push('Pause gate failed');
      }
    }
    const rms = Math.sqrt(power/(mix.length*2));
    if (clipped || rms < .0006 || !Number.isFinite(rms)) failures.push(probe.name + ': clipped or inaudible');
    const peakDb = Number(db(peak).toFixed(1)), rmsDb = Number(db(rms).toFixed(1));
    rows.push({moment:probe.name, 'peak dBFS':peakDb, 'RMS dBFS':rmsDb, 'mix peak dBFS':Number(db(mixPeak).toFixed(1)), clipped});
    const x = margin + (index % columns)*tileWidth, y = header + Math.floor(index/columns)*tileHeight;
    g.fillStyle = '#eaf2f0'; g.font = 'bold 13px system-ui'; g.fillText(probe.name, x, y+13);
    g.fillStyle = '#afc4cd'; g.font = '11px monospace'; g.textAlign = 'right';
    g.fillText(peakDb.toFixed(1) + ' / ' + rmsDb.toFixed(1), x+width, y+13); g.textAlign = 'left';
    g.fillStyle = '#1c3041'; g.fillRect(x, y+21, width, 43);
    g.fillStyle = probe.feature === 'pack' ? '#ffba72' : probe.event ? '#63dbc3' : '#90bfff';
    for (let j = 0; j < width; j++) {
      const h = Math.max(1, envelope[j]/Math.max(.0001,peak)*39);
      g.fillRect(x+j, y+42-h/2, 1, h);
    }
  }
  for (const [tier,ms] of Object.entries(cpu)) if (ms >= .3) failures.push(tier + ' update exceeded 0.3 ms: ' + ms);
  return {rows, cpu, failures, jpeg:sheet.toDataURL('image/jpeg',.91)};
}
