// Cars stream check in the real race (development only): serves the built game (dist/), opens it in real Chrome,
// starts a solo race, drives seat 0 with a small autopilot through the page's local hooks (`__CORE__`, local pages
// only), and takes JPEG pictures at the moments the cars stream draws: the start, a drift at tier 2 or more in a
// tight bend, the burst, a boost pad, a bump, the finish, the podium. One browser for the whole session.
//   node scripts/cars-race-check.mjs <out dir> [--class kart|regular|scifi] [--port 26303] [--mobile] [--moments a,b]
//   [--dist <built game folder>] [--name prefix] [--query on=ghost (more page options)] [--env circuit]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(root, 'package.json'));
const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const out = args[0];
const kind = opt('class', 'kart');
const port = Number(opt('port', 26303));
const mobile = args.includes('--mobile');
const dist = resolve(opt('dist', join(root, 'dist')));
const name = opt('name', kind + (mobile ? '-phone' : ''));
const wanted = new Set(opt('moments', 'grid,start,drift,burst,pad,bump,finish,podium').split(','));
const laps = opt('laps', '1');
const budget = Number(opt('seconds', 200));
mkdirSync(out, { recursive: true });

const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.css': 'text/css', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = join(dist, path === '/' ? 'index.html' : path);
  if (!file.startsWith(dist)) return res.writeHead(403).end();
  let body;
  try { body = await readFile(file); } catch { return res.writeHead(404).end(); }
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
});
await new Promise(done => server.listen(port, '127.0.0.1', done));

// The autopilot and the moment tap, injected into the page.
const pilot = () => {
  const w = window;
  w.__cars = { events: [], drive: true, bumpInto: 0 };
  const tick = () => {
    requestAnimationFrame(tick);
    const core = w.__CORE__;
    if (!core?.race || !w.__cars.drive) return;
    const race = core.race;
    if (race !== w.__cars.race) {
      // Tap the moments of each new race.
      w.__cars.race = race;
      const drain = race.drain.bind(race);
      race.drain = () => { const ev = drain(); for (const e of ev) w.__cars.events.push({ ...e, t: performance.now() }); return ev; };
    }
    if (race.phase !== 'racing') return;
    const c = race.car(0), tr = race.setup.track, wh = c.where;
    // The glide side view: set here, in the frame the glide is seen, so the picture is not late.
    if (w.__cars.glideSide && !w.__cars.glideReady && c.gliding && c.air > 0.3) {
      w.__cars.follow = { seat: 0, back: 1.5, up: 0.9, side: 5.5 };
      w.__cars.glideReady = true;
    }
    const speed = Math.max(0, c.fwd);
    const look = Math.min(26, Math.max(7, 4 + speed * 0.42));
    const s = (wh.s + look) % tr.length;
    let side = tr.line(s);
    if (w.__cars.bumpInto > performance.now()) {
      // Lean into the nearest rival for a bump.
      let best = null, bd = 1e9;
      for (const o of race.cars) { if (o === c) continue; const d = Math.hypot(o.x - c.x, o.z - c.z); if (d < bd) { bd = d; best = o; } }
      if (best && bd < 20) side = best.where.offset;
    }
    const p = tr.pointAt(s, side);
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
    const dx = p.x - c.x, dz = p.z - c.z;
    const ang = Math.atan2(rx * dx + rz * dz, fx * dx + fz * dz);
    let steer = Math.max(-1, Math.min(1, ang * 2.4));
    let k = 0;
    for (let a = 5; a <= 25 + speed; a += 5) k = Math.max(k, Math.abs(tr.curvature((wh.s + a) % tr.length)));
    const kHere = Math.abs(tr.curvature((wh.s + 6) % tr.length));
    const limit = Math.sqrt(16 / Math.max(1e-3, k));
    const brake = speed > limit * 1.05 && !c.driftDir;
    // Drift through tight bends: hold while the bend lasts, release after for the burst.
    // Hold through the whole bend so the charge reaches its higher tiers.
    let kNear = 0;
    for (let a = 0; a <= 14; a += 3.5) kNear = Math.max(kNear, Math.abs(tr.curvature((wh.s + a) % tr.length)));
    // A craft holds the drift button in the air: that is the glide.
    // (--slope-drift 1: a short slide, at most 0.9 s, while climbing to a crest and away from the road's edges.)
    // Started while climbing, held over the top until the nose is down, at most 1.6 s.
    const climbing = (c.pitch ?? 0) > 0.03, over = (w.__cars.slopeT ?? 0) > 0 && (c.pitch ?? 0) > -0.02;
    if (w.__cars.slopeDrift && (climbing || over) && speed > 9 && !c.airborne && Math.abs(wh.offset ?? 0) < 2.5) w.__cars.slopeT = (w.__cars.slopeT ?? 0) + 1 / 60;
    else w.__cars.slopeT = 0;
    const slope = w.__cars.slopeT > 0 && w.__cars.slopeT < 1.6;
    const drift = (c.airborne && c.carClass === 'scifi') || ((c.driftDir ? kNear > 1 / 70 : kHere > 1 / 38) && speed > 9 && !c.airborne) || slope;
    core.input.control(0, 'steer', steer);
    core.input.control(0, 'brake', brake ? 1 : 0);
    core.input.control(0, 'drift', drift ? 1 : 0);
    // Use an item as soon as the slot stops spinning (release next frame).
    const use = !!c.item && !(c.itemRoll > 0) && !w.__cars.used;
    core.input.control(0, 'item', use ? 1 : 0);
    w.__cars.used = use;
  };
  requestAnimationFrame(tick);
  // A still from a drone over the grid, for the picture of all eight at the start: the renderer's camera is moved
  // just before the frame is drawn, only while __cars.drone is set.
  const hook = () => {
    const r = w.__CORE__?.frame?.renderer;
    if (!r || r.__carsHook) return requestAnimationFrame(hook);
    r.__carsHook = true;
    const render = r.render.bind(r);
    r.render = (scene, cam) => {
      w.__cars.scene = scene;
      // Follow mode: a drone that keeps its place beside a moving car, recomputed every frame.
      const f = w.__cars.follow;
      if (f) {
        const c = w.__CORE__.race.car(f.seat);
        const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
        w.__cars.drone = [c.x - fx * f.back + rx * f.side, c.y + f.up, c.z - fz * f.back + rz * f.side, c.x + fx * 1.5, c.y + 0.6, c.z + fz * 1.5];
      }
      const d = w.__cars.drone;
      if (d && cam?.isPerspectiveCamera) {
        cam.position.set(d[0], d[1], d[2]); cam.lookAt(d[3], d[4], d[5]); cam.updateMatrixWorld();
        // The effects face their camera: lay them out again for the drone's eye.
        w.__CORE__.fx?.beforeRender?.(cam, 0);
      }
      return render(scene, cam);
    };
  };
  requestAnimationFrame(hook);
};

const { chromium, devices } = require('playwright');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const contextOptions = mobile
  ? { ...devices['Pixel 7'], viewport: args.includes('--portrait') ? { width: 390, height: 844 } : { width: 844, height: 390 }, deviceScaleFactor: 2 }
  : { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 };
const context = await browser.newContext(contextOptions);
await context.addInitScript(pilot);
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e.message ?? e).slice(0, 200)));
page.on('console', m => { if (/index count of 0/.test(m.text())) report.emptyDraws = (report.emptyDraws ?? 0) + 1; });
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 200)); });
const report = { name, shots: {}, errors, frames: [] };
try {
  const more = opt('query', '');
  await page.goto(`http://127.0.0.1:${port}/?class=${kind}&laps=${laps}&races=1${more ? '&' + more : ''}`);
  await page.waitForFunction(() => window.__CORE__?.race, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  // Until core passes the track's light to the effects, the check does it (headlamp pools at dusk and night).
  const light = opt('time', null);
  if (light) await page.evaluate(t => window.__CORE__.fx.setTime?.(t), light);
  // Until core passes the track's environment to the effects (a hazard hit's burst), the check does it.
  const env = opt('env', null);
  if (env) await page.evaluate(v => window.__CORE__.fx.setEnvironment?.(v), env);
  await page.evaluate(() => window.__CORE__.act({ type: 'play' }));
  const shot = async (moment, extra = {}) => {
    if (!wanted.has(moment) || report.shots[moment]) return;
    const file = join(out, `${name}-${moment}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 80 });
    const stats = await page.evaluate(() => {
      const core = window.__CORE__, info = core.frame?.renderer?.info?.render ?? {};
      return { calls: info.drawCalls ?? info.calls ?? 0, triangles: info.triangles ?? 0, cars: core.cars?.stats?.(), fx: core.fx?.stats?.(), sim: core.cost?.sim, draw: core.cost?.draw };
    });
    report.shots[moment] = { file, ...extra, ...stats };
    console.log(JSON.stringify({ moment, ...report.shots[moment] }));
  };
  const t0 = Date.now();
  let finishedAt = 0, podiumAt = 0, bumped = false, lastPitch = 0, lastDriftAt = 0;
  if (opt('slope-drift', null)) await page.evaluate(() => { window.__cars.slopeDrift = true; });
  while (Date.now() - t0 < budget * 1000) {
    const st = await page.evaluate(() => {
      const core = window.__CORE__, race = core.race, c = race.car(0);
      const ev = window.__cars.events.splice(0);
      return {
        phase: race.phase, clock: race.time, tier: c.driftTier, drift: c.driftDir, boost: c.boostSource, boostTime: c.boostTime,
        k: Math.abs(race.setup.track.curvature((c.where.s + 4) % race.setup.track.length)), finished: c.finishTime !== null,
        bank: Math.abs(c.roll ?? c.where?.bank ?? 0), pitch: c.pitch ?? c.where?.pitch ?? 0, air: c.air ?? 0,
        lap: c.lap, closed: race.closed, events: ev.map(e => ({ type: e.type, seat: e.seat, item: e.item, tier: e.type === 'driftTier' ? e.value : undefined })),
        hits: ev.filter(e => e.type === 'itemHit').length,
      };
    }).catch(() => null);
    if (!st) break;
    if (st.phase === 'countdown' && st.clock > -0.9) await shot('start');
    // The own craft's glide from the side (vanes open, ribbons): the page sets the view itself.
    if (wanted.has('glide-side') && !report.shots['glide-side']) {
      const ready = await page.evaluate(() => { window.__cars.glideSide = true; return !!window.__cars.glideReady; });
      if (ready) {
        await page.waitForTimeout(40);
        await shot('glide-side');
        await page.evaluate(() => { window.__cars.follow = null; window.__cars.drone = null; });
      }
    }
    // The ghost (switch on with --query on=ghost): on the second lap, once the own best lap's faded car is 3 to
    // 20 m from the car, a drone beside the pair (and the chase view).
    if (wanted.has('ghost') && !report.shots.ghost && st.phase === 'racing' && st.lap >= 2) {
      const pair = await page.evaluate(() => {
        const g = window.__cars.scene?.getObjectByName('ghosts')?.children.find(m => m.visible);
        if (!g) return null;
        const c = window.__CORE__.race.car(0);
        const d = Math.hypot(g.position.x - c.x, g.position.z - c.z);
        if (d > 20 || d < 3) return { d: undefined };
        const mx = (g.position.x + c.x) / 2, my = (g.position.y + c.y) / 2, mz = (g.position.z + c.z) / 2;
        const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
        const away = 5 + d * 0.5;
        window.__cars.drone = [mx - fx * away * 0.7 + rx * away * 0.7, my + 2.6, mz - fz * away * 0.7 + rz * away * 0.7, mx, my + 0.5, mz];
        return { d: Math.round(d * 10) / 10 };
      });
      if (pair && pair.d !== undefined) {
        await page.waitForTimeout(40);
        await shot('ghost', pair);
        await page.evaluate(() => { window.__cars.drone = null; });
        await shot('ghost-chase', pair);
      }
    }
    // A shield bubble on anyone (own or rival), from a drone that follows the car.
    if (wanted.has('shield-any') && !report.shots['shield-any'] && st.phase === 'racing') {
      const seat = await page.evaluate(() => window.__CORE__.race.cars.find(c => c.shield > 0.5)?.seat ?? -1);
      if (seat >= 0) {
        await page.evaluate(s => { window.__cars.follow = { seat: s, back: 5.5, up: 2, side: 2.6 }; }, seat);
        await page.waitForTimeout(80);
        await shot('shield-any', { seat });
        await page.evaluate(() => { window.__cars.follow = null; window.__cars.drone = null; });
      }
    }
    // Moments of anyone, seen from a drone beside them: a rocket in flight, a glide, a shield block.
    if (st.phase === 'racing' && (wanted.has('rocket-fly') && !report.shots['rocket-fly'] || wanted.has('glide-any') && !report.shots['glide-any'])) {
      const target = await page.evaluate(() => {
        const race = window.__CORE__.race;
        const rocket = (race.items?.shots ?? []).find(s => s.view.kind === 'rocket' && s.view.age > 0.25);
        if (rocket) return { what: 'rocket-fly', x: rocket.view.x, y: rocket.view.y, z: rocket.view.z, yaw: rocket.view.yaw, back: 5.5, up: 1.6, side: 1.8 };
        const glider = race.cars.find(c => c.gliding && c.air > 0.4 && !(c.shield > 0));
        if (glider) return { what: 'glide-any', seat: glider.seat, x: glider.x, y: glider.y, z: glider.z, yaw: glider.yaw, back: 5.5, up: 1.4, side: 3 };
        return null;
      });
      if (target && target.seat !== undefined && wanted.has(target.what) && !report.shots[target.what]) {
        await page.evaluate(t => { window.__cars.follow = { seat: t.seat, back: t.back, up: t.up, side: t.side }; }, target);
        await page.waitForTimeout(120);
        await shot(target.what);
        await page.evaluate(() => { window.__cars.follow = null; window.__cars.drone = null; });
      } else if (target && wanted.has(target.what) && !report.shots[target.what]) {
        await page.evaluate(t => {
          const fx = -Math.sin(t.yaw), fz = -Math.cos(t.yaw), rx = Math.cos(t.yaw), rz = -Math.sin(t.yaw);
          window.__cars.drone = [t.x - fx * t.back + rx * t.side, t.y + t.up, t.z - fz * t.back + rz * t.side, t.x + fx * 2, t.y + 0.5, t.z + fz * 2];
        }, target);
        await page.waitForTimeout(90);
        await shot(target.what);
        await page.evaluate(() => { window.__cars.drone = null; });
      }
    }
    // A burst's plume 0.43 s in, on whoever released it, from where a chase camera stands (boost-<variant 0..3>).
    for (const e of st.events) {
      if (e.type !== 'driftBurst') continue;
      const variant = await page.evaluate(seat => window.__CORE__.race.car(seat).variant ?? 0, e.seat);
      const name = 'boost-' + variant;
      if (!wanted.has(name) || report.shots[name]) continue;
      await page.evaluate(seat => { window.__cars.follow = { seat, back: 4.6, up: 2.1, side: 0 }; }, e.seat);
      await page.waitForTimeout(430);
      await shot(name, { seat: e.seat });
      await page.evaluate(() => { window.__cars.follow = null; window.__cars.drone = null; });
    }
    // A page away (--moments away): at 8 s the own car brakes to a stop and its page is marked away (as a hidden
    // friend's car is on everyone else's screen); 2 s later a drone beside it takes the picture, then it comes back.
    if (wanted.has('away') && !report.shots.away && st.phase === 'racing' && st.clock > 8) {
      await page.evaluate(() => {
        window.__cars.drive = false;
        const core = window.__CORE__;
        core.input.control(0, 'steer', 0); core.input.control(0, 'drift', 0); core.input.control(0, 'brake', 1);
      });
      await page.waitForTimeout(2500);
      await page.evaluate(() => { window.__CORE__.race.car(0).away = true; window.__cars.follow = { seat: 0, back: 4.5, up: 2.2, side: 3 }; });
      await page.waitForTimeout(1500);
      await shot('away');
      await page.evaluate(() => {
        window.__CORE__.race.car(0).away = false; window.__cars.follow = null; window.__cars.drone = null;
        window.__CORE__.input.control(0, 'brake', 0); window.__cars.drive = true;
      });
    }
    // Knockout laps and hazards (--query on=elimination,hazards): the warning, the knockout and a hazard hit, on
    // whoever it happens to, from a drone that follows the car.
    for (const e of st.events) {
      const name = { lastWarning: 'warning', eliminated: 'knockout', hazardHit: 'hazard' }[e.type];
      if (!name || !wanted.has(name) || report.shots[name]) continue;
      await page.evaluate(seat => { window.__cars.follow = { seat, back: 6, up: 2.4, side: 3.2 }; }, e.seat);
      await page.waitForTimeout(name === 'knockout' ? 700 : name === 'warning' ? 260 : 110);
      await shot(name, { seat: e.seat });
      await page.evaluate(() => { window.__cars.follow = null; window.__cars.drone = null; });
    }
    // Each item hit's ride, on whoever was hit, from a drone behind and to the side.
    for (const e of st.events) {
      if (e.type !== 'itemHit' || !e.item) continue;
      const name = 'hit-' + e.item;
      if (!wanted.has(name) || report.shots[name]) continue;
      await page.evaluate(seat => { window.__cars.follow = { seat, back: 6, up: 2.4, side: 3.5 }; }, e.seat);
      await page.waitForTimeout(e.item === 'shockwave' ? 300 : 380);
      await shot(name);
      await page.evaluate(() => { window.__cars.follow = null; window.__cars.drone = null; });
    }
    if (wanted.has('block-any') && !report.shots['block-any']) {
      const blocked = st.events.find(e => e.type === 'shieldBlock');
      if (blocked) {
        await page.evaluate(seat => { window.__cars.follow = { seat, back: 5, up: 2, side: 3 }; }, blocked.seat);
        await shot('block-any');
        await page.evaluate(() => { window.__cars.follow = null; window.__cars.drone = null; });
      }
    }
    if (st.phase === 'racing' && st.clock > 4 && wanted.has('rival') && !report.shots.rival) {
      // A rival close up: the nearest other car, from behind and to its side, 5 m away.
      const ok = await page.evaluate(() => {
        const race = window.__CORE__.race, me = race.car(0);
        let best = null, bd = 1e9;
        for (const o of race.cars) { if (o === me) continue; const d = Math.hypot(o.x - me.x, o.z - me.z); if (d < bd) { bd = d; best = o; } }
        if (!best || bd > 40) return false;
        const fx = -Math.sin(best.yaw), fz = -Math.cos(best.yaw), rx = Math.cos(best.yaw), rz = -Math.sin(best.yaw);
        window.__cars.drone = [best.x - fx * 4.2 + rx * 2.2, best.y + 1.9, best.z - fz * 4.2 + rz * 2.2, best.x + fx * 0.8, best.y + 0.8, best.z + fz * 0.8];
        return true;
      });
      if (ok) {
        await page.waitForTimeout(120);
        await shot('rival');
        await page.evaluate(() => { window.__cars.drone = null; });
      }
    }
    if (st.phase === 'countdown' && st.clock > -2.2 && wanted.has('grid-behind') && !report.shots['grid-behind']) {
      // The grid from just behind its last row, low: every car's rear, its shape and its paint scheme.
      await page.evaluate(() => {
        const g = window.__CORE__.race.setup.track.grid;
        const fx = -Math.sin(g[0].yaw), fz = -Math.cos(g[0].yaw);
        let back = g[0], cx = 0, cz = 0;
        for (const s of g) { cx += s.x / g.length; cz += s.z / g.length; if ((s.x - g[0].x) * fx + (s.z - g[0].z) * fz < (back.x - g[0].x) * fx + (back.z - g[0].z) * fz) back = s; }
        const along = (back.x - cx) * fx + (back.z - cz) * fz;
        const bx = cx + fx * along, bz = cz + fz * along;
        const y = window.__CORE__.race.car(0).y;
        window.__cars.drone = [bx - fx * 9, y + 4.6, bz - fz * 9, bx + fx * 16, y + 0.2, bz + fz * 16];
      });
      await page.waitForTimeout(250);
      await shot('grid-behind');
      await page.evaluate(() => { window.__cars.drone = null; });
    }
    if (st.phase === 'countdown' && st.clock > -2.6 && wanted.has('grid') && !report.shots.grid) {
      await page.evaluate(() => {
        const g = window.__CORE__.race.setup.track.grid;
        const cx = g.reduce((a, s) => a + s.x, 0) / g.length, cz = g.reduce((a, s) => a + s.z, 0) / g.length;
        const fx = -Math.sin(g[0].yaw), fz = -Math.cos(g[0].yaw);
        const y = window.__CORE__.race.car(0).y;
        window.__cars.drone = [cx - fx * 22 + fz * 7, y + 11, cz - fz * 22 - fx * 7, cx + fx * 3, y, cz + fz * 3];
      });
      await page.waitForTimeout(250);
      await shot('grid');
      await page.evaluate(() => { window.__cars.drone = null; });
    }
    for (const e of st.events) {
      if (e.type === 'itemHit' || e.type === 'itemUse') report.items = (report.items ?? []).concat(e.type + ':' + e.seat + ':' + (e.item ?? ''));
      if (e.type === 'itemHit' && e.seat === 0) { await page.waitForTimeout(100); await shot('hit'); }
      if ((e.type === 'shieldBlock' || e.type === 'itemHit') && e.seat !== 0 && wanted.has('rival-' + e.type)) { await page.waitForTimeout(40); await shot('rival-' + e.type); }
      if (e.type === 'jump' && e.seat === 0) { await page.waitForTimeout(350); await shot('air'); }
      // Each drift tier reached, a moment after (the tyre glows, the trail and the sparks in the new colour).
      if (e.type === 'driftTier' && e.seat === 0) { await page.waitForTimeout(160); await shot('tier' + (e.tier ?? 1)); }
      if (e.type === 'landing' && e.seat === 0) { await page.waitForTimeout(60); await shot('landing'); }
      if (e.type === 'glide' && e.seat === 0) { await page.waitForTimeout(500); await shot('glide'); }
      if (e.seat !== 0) continue;
      if (e.type === 'driftBurst') { await page.waitForTimeout(120); await shot('burst'); }
      if (e.type === 'driftBurst' && wanted.has('skids') && !report.shots.skids) {
        // The marks just laid through the bend, from high behind the car.
        await page.waitForTimeout(500);
        await page.evaluate(() => {
          const c = window.__CORE__.race.car(0);
          const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
          window.__cars.drone = [c.x - fx * 9, c.y + 9, c.z - fz * 9, c.x - fx * 18, c.y, c.z - fz * 18];
        });
        await page.waitForTimeout(40);
        await shot('skids');
        await page.evaluate(() => { window.__cars.drone = null; });
      }
      if (e.type === 'boostPad') { await page.waitForTimeout(150); await shot('pad'); }
      if (e.type === 'bump') { await page.waitForTimeout(40); await shot('bump'); }
      if (e.type === 'itemUse') { await page.waitForTimeout(e.item === 'rocket' ? 380 : 250); await shot(e.item === 'rocket' ? 'rocket' : 'use-' + e.item); }
      if (e.type === 'itemPickup') { await page.waitForTimeout(60); await shot('pickup'); }
      if (e.type === 'shieldBlock') { await page.waitForTimeout(40); await shot('block'); }
    }
    if (st.drift && st.tier >= 2 && st.k > 1 / 60) await shot('drift', { tier: st.tier });
    if (st.phase === 'racing' && st.bank > 0.33 && st.air === 0) await shot('bank', { bank: st.bank });
    // Over a crest (the nose goes from up to down) and through a dip (down to up), seen from the side.
    if (st.phase === 'racing' && st.air === 0 && (wanted.has('crest') || wanted.has('dip'))) {
      const name = lastPitch > 0.05 && st.pitch < -0.03 ? 'crest' : lastPitch < -0.05 && st.pitch > 0.03 ? 'dip' : null;
      if (name && wanted.has(name) && !report.shots[name]) {
        await page.evaluate(() => {
          const c = window.__CORE__.race.car(0);
          const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
          window.__cars.drone = [c.x + rx * 7 + fx * 1.5, c.y + 1.3, c.z + rz * 7 + fz * 1.5, c.x, c.y + 0.7, c.z];
        });
        await page.waitForTimeout(40);
        await shot(name, { pitch: st.pitch });
        await page.evaluate(() => { window.__cars.drone = null; });
      }
    }
    // Skid marks seen from high beside the car, looking back along them: through a banked corner, and over a crest.
    if (st.drift) lastDriftAt = Date.now();
    const sliding = Date.now() - lastDriftAt < 1500;
    const marksAt = async (name) => {
      await page.waitForTimeout(250);
      await page.evaluate(() => {
        // Along the car's travel (a sliding car's nose points elsewhere): beside and above it, looking back at the
        // marks just laid with the car in the frame.
        const c = window.__CORE__.race.car(0);
        const v = Math.hypot(c.vx, c.vz) || 1, fx = c.vx / v, fz = c.vz / v, rx = -fz, rz = fx;
        window.__cars.drone = [c.x + fx * 1.5 + rx * 4.5, c.y + 3.4, c.z + fz * 1.5 + rz * 4.5, c.x - fx * 3, c.y, c.z - fz * 3];
      });
      await page.waitForTimeout(40);
      await shot(name, { bank: st.bank, pitch: st.pitch });
      await page.evaluate(() => { window.__cars.drone = null; });
    };
    if (st.phase === 'racing' && wanted.has('skids-bank') && !report.shots['skids-bank'] && st.bank > 0.25 && st.drift && st.air === 0) await marksAt('skids-bank');
    if (st.phase === 'racing' && wanted.has('skids-crest') && !report.shots['skids-crest'] && sliding && st.air === 0 && lastPitch > 0.01 && st.pitch < -0.005 && st.bank < 0.6) await marksAt('skids-crest');
    lastPitch = st.pitch;
    if (st.phase === 'racing' && st.pitch < -0.16 && st.air === 0) await shot('plunge', { pitch: st.pitch });
    if (st.phase === 'racing' && st.pitch > 0.12 && st.air === 0 && wanted.has('climb')) await shot('climb', { pitch: st.pitch });
    if (!bumped && st.phase === 'racing' && Date.now() - t0 > 9000 && wanted.has('bump')) {
      bumped = true;
      await page.evaluate(() => { window.__cars.bumpInto = performance.now() + 6000; });
    }
    if (st.finished && !finishedAt) finishedAt = Date.now();
    if (finishedAt && Date.now() - finishedAt > 900) await shot('finish');
    if (st.closed && !podiumAt && wanted.has('podium')) {
      podiumAt = Date.now();
      await page.evaluate(() => window.__CORE__.act({ type: 'next' }));
    }
    // The podium's three camera shots (core cuts between them): one picture of each when podium2/podium3 are asked.
    if (podiumAt && Date.now() - podiumAt > 2600) {
      await shot('podium');
      // Core cuts every 3.2 s (SHOT in src/main.ts).
      if (wanted.has('podium2')) { await page.waitForTimeout(3200); await shot('podium2'); }
      if (wanted.has('podium3')) { await page.waitForTimeout(3200); await shot('podium3'); }
      break;
    }
    if (st.closed && !wanted.has('podium') && report.shots.finish) break;
    await page.waitForTimeout(60);
  }
  report.frames = await page.evaluate(() => ({ sim: window.__CORE__.cost?.sim, draw: window.__CORE__.cost?.draw })).catch(() => null);
} finally {
  console.log(JSON.stringify({ name, items: (report.items ?? []).slice(0, 12), missing: [...wanted].filter(m => !report.shots[m]), errors: errors.slice(0, 4), emptyDraws: report.emptyDraws ?? 0, cost: report.frames }));
  await browser.close();
  server.close();
}
