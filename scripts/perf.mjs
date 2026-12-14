// Five real minutes per tier. --six-places omits the empty canyon. --quick is a ten-second desktop/phone check.
// --restarts drives one race per class on both tiers, then measures five pause restarts.
// TRACK_PORT selects the loopback port. TRACK_TEST_EVIDENCE saves chase views after the timed example runs.
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { cpus, loadavg } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { defaultCase, playButton, raceCases, runCases } from './gate-cases.mjs';
import { acquireChrome } from '../tests/helpers/chrome-lock.mjs';
import { sampleFrames } from './sample-frames.mjs';
import { templateDir } from './v2-browser-support.mjs';

const { values } = parseArgs({
  options: { quick: { type: 'boolean' }, restarts: { type: 'boolean' }, 'six-places': { type: 'boolean' } },
});
const quick = values.quick;
const seconds = quick ? 10 : 300;
const all = await raceCases();
// Keep the busy canyon in the six-place matrix. The extended matrix also measures its empty grid.
const canyonGrid = {
  name: 'canyon-grid', config: { ...defaultCase.config, params: { environment: 'canyon' }, features: { hazards: true } },
};
const restartCases = [defaultCase, ...all.filter(item => ['circuit-race', 'hover-league'].includes(item.name))];
const cases = values.restarts ? restartCases : quick ? [all[0]] : [...all.filter(item => !values['six-places'] || item.name !== 'all-off'), canyonGrid];
const report = {
  at: new Date().toISOString(),
  machine: cpus()[0].model,
  matrix: values.restarts ? 'five restarts' : quick ? 'quick' : values['six-places'] ? 'six places' : 'extended',
  ...(values.restarts ? {
    memoryMethod: 'CDP collected JS heap and renderer counts on a fresh grid and after each of five pause restarts.',
  } : {
    quick: !!quick,
    seconds,
    memoryMethod:
      'Chrome measureUserAgentSpecificMemory (page estimate, excludes driver memory), CDP collected JS heap, renderer resource counts.',
    percentiles: 'Nearest rank. Race.step wall time at every fixed tick. Frame interval between successive rendered scene RAF timestamps. Mean and peak host one-minute load accompany the observed cadence.',
    cpuMethod:
      'Mean wall-clock milliseconds on the main thread inside fixed steps and renderer.render per rendered scene frame.',
  }),
  cases: [],
};
const out = join(templateDir, 'evidence/perf');
await mkdir(out, { recursive: true });
// The simulation's own budget first: an eight-car fixed step, median over 2000 steps (scripts/sim-step-cost.ts).
if (!values.restarts) {
  const line = execFileSync(process.execPath, ['--import', 'tsx', join(templateDir, 'scripts/sim-step-cost.ts')], { cwd: templateDir, encoding: 'utf8' });
  report.simStep = JSON.parse(line.trim().split('\n').pop());
  console.log(`sim step: median ${report.simStep.simStepMedianUs} µs (limit 400), load ${report.simStep.load.toFixed(1)}, pass ${report.simStep.passed}`);
}
const flat = (before, after) =>
  after.heap - before.heap <= Math.max(1048576, 0.05 * before.heap) &&
  after.geometries === before.geometries &&
  after.textures === before.textures;

async function measureRestarts(page, collect) {
  const pause = page.getByRole('button', { name: 'Pause', exact: true });
  // Compare the same grid and camera on a single page, regardless of where the five minutes ended.
  if (await pause.isVisible()) await pause.click();
  if (await page.locator('[data-screen="cup"]').isVisible()) await page.keyboard.press('Escape');
  await page
    .getByRole('button', { name: /^(menu|quit)$/i })
    .first()
    .click();
  await playButton(page).click();
  await page.waitForFunction(
    () => window.__listingCapture.readFrame().trackIndex === 0 && !!document.querySelector('.ru-count:not([hidden])'),
  );
  const end = await collect();
  const restarts = [];
  for (let i = 0; i < 5; i++) {
    const before = await page.evaluate(() => window.__listingCapture.readFrame().generation);
    const restart = page.getByRole('button', { name: /^(restart( race)?|race again|retry)$/i }).first();
    if (!(await restart.isVisible())) {
      const pause = page.getByRole('button', { name: /^pause/i }).first();
      if (await pause.isVisible()) await pause.click();
      else await page.keyboard.press('p');
    }
    await restart.click({ timeout: 5000 });
    await page.waitForFunction((n) => window.__listingCapture.readFrame().generation > n, before);
    await page.waitForFunction(() => !!document.querySelector('.ru-count:not([hidden])'));
    restarts.push(await collect());
  }
  return { end, restarts, restartFlat: restarts.every(sample => flat(end, sample)) };
}

async function measure(page, context, phone, url, row) {
  const width = phone ? 1280 : 1920,
    height = phone ? 720 : 1080;
  const targetFps = phone ? 30 : 60,
    limitMs = phone ? 33.5 : 16.9;
  const triangleLimit = phone ? 300000 : 600000;
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: phone ? 4 : 1 });
  const collect = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    const { usedSize } = await cdp.send('Runtime.getHeapUsage');
    return {
      heap: usedSize,
      ...(await page.evaluate(() => {
        const { geometries, textures, width, height, webgpu } = window.__listingCapture.readFrame();
        return { geometries, textures, width, height, webgpu };
      })),
    };
  };
  await page.goto(url + '?listingMetrics=1');
  await playButton(page).click();
  await page
    .waitForFunction(() => typeof window.__listingCapture?.readFrame === 'function', null, { timeout: 5000 })
    .catch(() => {
      throw Error('The page must offer window.__listingCapture.readFrame() for local measurements');
    });
  await page.waitForFunction(() => window.__listingCapture.readFrame()?.generation > 0);
  const button = (name) => page.getByRole('button', { name, exact: true });
  await page.waitForFunction(() => window.__listingCapture.readFrame()?.sequence > 2);
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(() => window.__listingCapture.readFrame().speed > 8);
  await page.keyboard.up('ArrowUp');
  if (values.restarts) {
    const series = await measureRestarts(page, collect);
    const { end, restartFlat } = series;
    return { ...series, cpuThrottle: phone ? 4 : 1, passed: restartFlat && end.webgpu && end.width === width && end.height === height };
  }
  await button('Pause').click();
  await button('Restart').click();
  await page.waitForFunction(() => !!document.querySelector('.ru-count:not([hidden])'));
  const baseline = await collect();
  await page.keyboard.down('ArrowUp');
  const loads = [loadavg()[0]];
  const sampling = await page.evaluateHandle(sampleFrames, limitMs);
  let steer,
    maxSpeed = 0,
    lastLoad = 0;
  const started = performance.now();
  while (performance.now() - started < seconds * 1000) {
    const { headingError, speed } = await page.evaluate(() => window.__listingCapture.readFrame());
    const turn = headingError > 0.07 ? 'ArrowLeft' : headingError < -0.07 ? 'ArrowRight' : null;
    maxSpeed = Math.max(maxSpeed, speed);
    if (steer !== turn) {
      if (steer) await page.keyboard.up(steer);
      if (turn) await page.keyboard.down(turn);
      steer = turn;
    }
    if (performance.now() - lastLoad > 1000) {
      loads.push(loadavg()[0]);
      lastLoad = performance.now();
      const again = page.getByRole('button', { name: /^(next|next race|podium|race again|play again)$/i }).first();
      if (await again.isVisible()) {
        await again.click();
        await page.keyboard.up('ArrowUp');
        await page.keyboard.down('ArrowUp');
      }
    }
    await page.waitForTimeout(70);
  }
  if (steer) await page.keyboard.up(steer);
  const frame = await sampling.evaluate((s) => s.stop());
  const elapsed = (performance.now() - started) / 1000;
  await sampling.dispose();
  // Preserve the observed geometry even if a later collection or restart fails.
  const load = Math.max(...loads), averageLoad = loads.reduce((sum, value) => sum + value, 0) / loads.length;
  const measuredFps = frame.frames / elapsed;
  const cadencePass = frame.onTimeShare >= 0.95 && measuredFps <= targetFps + 0.2 && measuredFps >= targetFps * 0.95;
  const timing = cadencePass ? 'pass' : 'fail';
  Object.assign(row, frame, { elapsed, maxSpeed, measuredFps, targetFps, limitMs, triangleLimit, baseline, load, averageLoad, timing });
  await page.keyboard.up('ArrowUp');
  const pageBytes = await page.evaluate(async () => (await performance.measureUserAgentSpecificMemory()).bytes);
  const { end, restarts, restartFlat } = await measureRestarts(page, collect);
  const stable = flat(baseline, end);
  const passed =
    maxSpeed > 1 &&
    frame.intervals > 0 &&
    frame.missed === 0 &&
    frame.ticks > 0 &&
    frame.draws > 0 &&
    frame.triangles > 0 &&
    end.webgpu &&
    end.width === width &&
    end.height === height &&
    frame.triangles <= triangleLimit &&
    (!phone || pageBytes < 1e9) &&
    timing !== 'fail' &&
    stable &&
    restartFlat;
  return {
    targetFps,
    elapsed,
    measuredFps,
    maxSpeed,
    cpuThrottle: phone ? 4 : 1,
    limitMs,
    triangleLimit,
    ...frame,
    load,
    averageLoad,
    timing,
    baseline,
    end,
    pageBytes,
    restarts,
    stable,
    restartFlat,
    passed,
  };
}
// Use the last fresh grid after the memory and restart checks. Photos cannot affect the frame samples.
async function photographRace(page, row, directory) {
  await mkdir(directory, { recursive: true });
  await page.keyboard.down('ArrowUp');
  try {
    for (const seconds of [4, 8, 12]) {
      await page.waitForFunction(t => window.__CORE__.race.time >= t, seconds);
      await page.screenshot({ path: join(directory, row.name + '-' + row.tier + '-' + seconds + '.jpg'), quality: 92 });
    }
  } finally {
    await page.keyboard.up('ArrowUp');
  }
}

const releaseChrome = acquireChrome();
await runCases(cases, { perf: true, port: Number(process.env.TRACK_PORT ?? 26582) }, async ({ browser, url, item, dir }) => {
  const config = JSON.parse(await readFile(join(dir, 'game.config.json')));
  report.browser = browser.version();
  for (const phone of [false, true]) {
    const tier = phone ? 'phone' : 'desktop';
    const context = await browser.newContext({
      viewport: phone ? { width: 1280, height: 720 } : { width: 1920, height: 1080 },
      deviceScaleFactor: 1,
      isMobile: phone,
      hasTouch: phone,
    });
    const row = { name: item.name, environment: config.params.environment, carClass: config.params.carClass, grid: config.params.grid, features: config.features, tier, errors: [] };
    try {
      const page = await context.newPage();
      page.on('pageerror', (e) => row.errors.push(e.message));
      Object.assign(row, await measure(page, context, phone, url, row));
      if (!values.restarts && item.file && process.env.TRACK_TEST_EVIDENCE) await photographRace(page, row, process.env.TRACK_TEST_EVIDENCE);
      row.passed &&= !row.errors.length;
      if (values.restarts) {
        console.log(`${row.name}/${tier}: five restarts flat ${row.restartFlat}, fifth heap delta ${row.restarts[4].heap - row.end.heap} B, pass ${row.passed}`);
      } else {
        console.log(
          `${row.name}/${tier}: ${row.triangles}/${row.triangleLimit} triangles, ${row.draws} draws, ${(100 * row.onTimeShare).toFixed(1)}% on time (${row.timing}), sim/render ${row.simMs.toFixed(2)}/${row.renderMs.toFixed(2)} ms, page ${(row.pageBytes / 1048576).toFixed(1)} MiB, heap delta ${row.end.heap - row.baseline.heap} B, 5 restarts flat ${row.restartFlat}, pass ${row.passed}`,
        );
      }
    } catch (error) {
      row.errors.push(error.message);
      row.passed = false;
      console.error(item.name, tier, row.errors);
    } finally {
      await context.close();
    }
    report.cases.push(row);
    await writeFile(join(out, values.restarts ? 'five-restarts.json' : quick ? 'quick.json' : 'report.json'), JSON.stringify(report, null, 2) + '\n');
  }
});
releaseChrome();
const peaks = report.cases.filter((row) => row.peak).sort((a, b) => b.triangles - a.triangles);
for (const [label, row] of [
  ['Overall', peaks[0]],
  ['Example', peaks.find(row => all.some(item => item.file && item.name === row.name))],
]) {
  if (row) console.log(label + ' peak:', row.name, row.tier, row.triangles, JSON.stringify(row.peak));
}
if (report.cases.some((row) => !row.passed) || report.simStep?.passed === false) process.exitCode = 1;
