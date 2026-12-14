// Run after node build.mjs with node scripts/party-proof.mjs. Uses one Chrome and the real loopback launcher.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../', import.meta.url));
const pictures = process.env.RACE_PROOF_PICS || resolve(root, '../../../../notes/core/pics/net3');
const log = (step, fields) => console.log(JSON.stringify({ step, ...fields }));
const driver = await build({ absWorkingDir: root, entryPoints: ['tests/helpers/key-driver.ts'],
  bundle: true, format: 'iife', globalName: 'proofDriver', footer: { js: 'window.proofDriver = proofDriver;' }, write: false });
await mkdir(pictures, { recursive: true });
const server = spawn(process.execPath, ['--import', 'tsx', 'server/run.ts'], {
  cwd: root, env: { ...process.env, RACE_PORT_RANGE: '26140-26159', PORT: '26141', PARTY_RELAY_PORT: '26150' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const exited = once(server, 'exit');
let browser;
const errors = [];
let racingMs = 0;
const base = 'http://127.0.0.1:26141/';
const button = (p, name) => p.getByRole('button', { name, exact: true });

async function page(id, launch, seats, signedOut = false) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript({ content: driver.outputFiles[0].text });
  if (signedOut) await ctx.addInitScript(() => {
    const observe = () => () => {};
    window.partyCalls = [];
    window.playdrop = { init: async () => ({
      host: { phase: 'play', onPhaseChange: observe, onResume: observe, onPause: observe,
        onAudioAllowedChange: observe, onReservedCornersChange: observe, ready() {} },
      me: { isLoggedIn: false, onAuthChange: observe },
      social: { onPartyChange: cb => { cb(null); return () => {}; }, openParty: opts => window.partyCalls.push(opts) },
    }) };
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  p.on('pageerror', e => {
    if (errors.length < 8) { errors.push(id + ': ' + e.message); console.error(id, e.stack); }
  });
  const url = new URL(base);
  url.search = new URLSearchParams({ laps: '1', races: '1', off: 'cup',
    ...(signedOut ? {} : { localSeat: id, launch, seats: String(seats), relayPort: '26150' }) }).toString();
  await p.goto(url.href);
  await p.waitForFunction(() => window.__CORE__?.cost.frames > 0);
  if (!signedOut) await p.evaluate(() => {
    const { keyDriver } = window.proofDriver;
    const down = new Set();
    let race, drive;
    setInterval(() => {
      const core = window.__CORE__, r = core.race, party = core.party;
      if (r !== race) { race = r; drive = keyDriver(); }
      const c = r.car(party.seat);
      const live = core.link && !document.hidden && !r.closed && r.entrants.some(e => e.owner === 'local');
      const k = live && c.finishTime === null ? drive(c, r.setup.track, r.time) : {};
      for (const [code, on] of Object.entries({ KeyW: k.throttle, KeyS: k.brake, KeyD: k.steer > 0,
        KeyA: k.steer < 0, Space: k.drift })) {
        if (!on && !down.has(code)) continue;
        dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, repeat: Boolean(on) && down.has(code) }));
        if (on) down.add(code); else down.delete(code);
      }
    }, 24);
  });
  return p;
}

async function shot(p, name) {
  const path = resolve(pictures, name + '.jpg');
  await p.screenshot({ path, type: 'jpeg', quality: 70 });
  return path;
}

async function state(p) {
  return p.evaluate(() => {
    const { party, race } = window.__CORE__;
    return { seat: party.seat, authority: party.authority, epoch: party.epoch, round: party.round,
      phase: race.phase, state: party.state, cpu: race.runsCpu, owners: race.entrants.map(e => e.owner),
      progress: race.cars.map(c => c.progress), results: race.results.map(r => r.seat),
      pose: race.cars.map(c => [c.x, c.y, c.z, Math.hypot(c.vx, c.vz)]) };
  });
}

async function lobby(p, n) {
  await p.waitForFunction(n => {
    const { party } = window.__CORE__;
    return party.state === 'lobby' && party.members.length === n && party.members.every(m => m.loaded);
  }, n);
  await p.locator('[data-screen=lobby]').getByRole('button', { name: 'Play', exact: true }).waitFor();
}

async function racing(p, round = 1) {
  await p.waitForFunction(n => window.__CORE__.party.round === n && window.__CORE__.race.phase === 'racing', round);
}

async function quit(p) {
  // Exercise the game's pause menu and its own Quit command.
  await button(p, 'Pause').click();
  await button(p, 'Quit').click();
  await p.waitForFunction(() => window.__CORE__.party.mode === 'solo');
  await p.context().close();
}

async function two() {
  const players = await Promise.all(['host', 'guest'].map(id => page(id, 'local:1', 2)));
  const [host, guest] = players;
  await Promise.all(players.map(p => lobby(p, 2)));
  await button(host, 'Play').click();
  await button(host, 'Ready 1/2').waitFor();
  log('two-lobby', { label: 'Ready 1/2', pictures: [await shot(host, 'host-lobby'), await shot(guest, 'guest-lobby')] });
  const started = Date.now();
  await button(guest, 'Play').click();
  await Promise.all(players.map(p => racing(p)));
  await Promise.all(players.map(p => p.waitForFunction(() => {
    const { race, party } = window.__CORE__, c = race.car(party.seat);
    return c.progress > 45 && c.recover <= 0 && c.fwd > 12;
  })));
  const [a, b] = await Promise.all(players.map(state));
  const agreement = [0, 1].map(i => {
    const owner = (i ? b : a).pose[i], copy = (i ? a : b).pose[i];
    const distance = Math.hypot(...owner.slice(0, 3).map((v, j) => v - copy[j]));
    const limit = owner[3] * 0.15 + 0.5;
    assert.ok(distance <= limit, 'seat ' + i + ': ' + distance + ' > ' + limit);
    return [Number(distance.toFixed(2)), Number(limit.toFixed(2))];
  });
  log('two-racing', { round: a.round, agreement, pictures: [await shot(host, 'host-race'), await shot(guest, 'guest-race')] });
  await Promise.all(players.map(p => p.context().close()));
  racingMs += Date.now() - started;
}

async function four() {
  const [host, guest, third] = await Promise.all(['host', 'guest', 'third'].map(id => page(id, 'local:2', 3)));
  const starters = [host, guest, third];
  await Promise.all(starters.map(p => lobby(p, 3)));
  const started = Date.now();
  await Promise.all(starters.map(p => button(p, 'Play').click()));
  await Promise.all(starters.map(p => racing(p)));
  let baseline = await state(host);
  const step = async (name, observer, authority, extra = {}) => {
    await observer.waitForFunction(a => {
      const { race, party } = window.__CORE__;
      return party.authority === a && race.runsCpu === (a === party.seat);
    }, authority);
    await delay(750);
    const s = await state(observer);
    assert.equal(s.authority, authority);
    const gain = s.progress.map((m, i) => Math.round(m - baseline.progress[i]));
    log(name, { authority, epoch: s.epoch, gain, ...extra });
    baseline = s;
    return s;
  };
  await host.waitForFunction(() => window.__CORE__.race.cars.slice(0, 3).every(c => c.progress > 0));
  await step('three-racing', host, 0);
  const fourth = await page('fourth', 'local:2', 3);
  await fourth.waitForFunction(() => window.__CORE__.party.state === 'watching' && window.__CORE__.link);
  assert.ok(!(await state(fourth)).owners.includes('local'));
  await step('fourth-watching', host, 0);
  await quit(third);
  await host.waitForFunction(() => window.__CORE__.race.entrants.find(e => e.seat === 2)?.owner === 'cpu');
  await step('third-quit', host, 0, { cpuSeat: 2 });
  // Chrome automation keeps its contexts visible. Deliver the browser visibility event, then freeze the hidden tab.
  const visible = (hidden) => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: hidden ? 'hidden' : 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  };
  const session = await host.context().newCDPSession(host);
  await host.evaluate(visible, true);
  await session.send('Page.setWebLifecycleState', { state: 'frozen' });
  const hidden = await step('leader-hidden', guest, 1);
  await session.send('Page.setWebLifecycleState', { state: 'active' });
  await host.evaluate(visible, false);
  const returned = await step('leader-returned', host, 0);
  assert.ok(returned.epoch > hidden.epoch);
  await quit(host);
  await guest.waitForFunction(() => window.__CORE__.race.entrants.find(e => e.seat === 0)?.owner === 'cpu');
  await step('leader-quit', guest, 1, { cpuSeat: 0 });
  const remaining = [guest, fourth];
  // Report the actual field if a finisher or a watcher stops receiving frames.
  const deadline = started + 113000 - racingMs;
  while (!(await Promise.all(remaining.map(state))).every(s => s.results.length === 8)) {
    if (Date.now() >= deadline) throw Error('Unfinished race: ' + JSON.stringify(await Promise.all(remaining.map(state))));
    await delay(250);
  }
  const [a, b] = await Promise.all(remaining.map(state));
  assert.equal(a.results.length, 8);
  assert.deepEqual(a.results, b.results);
  await step('results', guest, 1, { guest: a.results, fourth: b.results });
  await Promise.all(remaining.map(p => button(p, 'Race again').click()));
  await fourth.waitForFunction(() => window.__CORE__.party.round === 2);
  const grid = await state(fourth);
  await Promise.all(remaining.map(p => racing(p, 2)));
  await fourth.waitForFunction(() => window.__CORE__.race.car(3).progress > 0);
  const seated = await state(fourth);
  assert.equal(seated.state, 'racing');
  assert.equal(seated.owners[3], 'local');
  log('fourth-seated', { authority: seated.authority, epoch: seated.epoch, round: seated.round, seat: seated.seat,
    gain: seated.progress.map((m, i) => Math.round(m - grid.progress[i])) });
  await Promise.all(remaining.map(p => p.context().close()));
  racingMs += Date.now() - started;
}

try {
  let stdout = '';
  server.stdout.on('data', chunk => { stdout += chunk; });
  for (const until = Date.now() + 15000; !stdout.includes('localSeat=fourth'); ) {
    assert.ok(server.exitCode === null && Date.now() < until, 'launcher unavailable: ' + stdout);
    await delay(50);
  }
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
  const signed = await page('signed-out', '', 0, true);
  await button(signed, 'Play').waitFor();
  await button(signed, 'Party').click();
  const calls = await signed.evaluate(() => window.partyCalls);
  assert.deepEqual(calls, [{ mode: 'online' }]);
  log('signed-out', { play: true, party: true, calls });
  await signed.context().close();
  await two();
  await four();
  assert.deepEqual(errors, []);
  assert.ok(racingMs < 120000, 'racing exceeded two minutes');
  log('complete', { racingSeconds: Math.round(racingMs / 1000), pageErrors: errors });
} finally {
  await browser?.close();
  server.kill('SIGTERM');
  await exited;
}
