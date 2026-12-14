// Profile a generated default race from Play. Pass a JSON destination outside the game.
import { SourceMap } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { defaultCase, playButton, runCases } from './gate-cases.mjs';
import { templateDir } from './v2-browser-support.mjs';

const output = process.argv[2];
if (!output) throw Error('Usage: node scripts/heap-sample.mjs OUTPUT.json');

await runCases([defaultCase], { port: 26585, perf: true }, async ({ browser, url, dir }) => {
  // Preserve ordinary names for attribution without instrumenting allocation sites.
  const { buildProject } = await import(pathToFileURL(join(dir, 'build.mjs')));
  const diagnosticPlugin = { name: 'heap-source-map', setup(build) {
    Object.assign(build.initialOptions, { minify: false, minifySyntax: true, minifyWhitespace: true });
  } };
  await buildProject({ dependencyRoot: templateDir, diagnosticPlugin });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const cdp = await page.context().newCDPSession(page);
  const receipt = { browser: browser.version(), seed: defaultCase.config.seed, windows: [] };
  async function collect() {
    await cdp.send('HeapProfiler.collectGarbage');
    return (await cdp.send('Runtime.getHeapUsage')).usedSize;
  }
  async function drive(until = performance.now() + 60000, continueCup = false) {
    let steer, maxSpeed = 0, moving = 0, observations = 0;
    const start = performance.now();
    let nextCheck = 0;
    while (performance.now() < until) {
      if (continueCup && performance.now() >= nextCheck) {
        nextCheck = performance.now() + 750;
        const next = page.getByRole('button', { name: /^(Next|Next race|Podium|Play again|Race again)$/i }).first();
        if (await next.isVisible()) {
          await next.click();
          await page.keyboard.up('ArrowUp');
          await page.keyboard.down('ArrowUp');
        }
      }
      const { result } = await cdp.send('Runtime.evaluate', { expression:
        '({speed:window.__listingCapture.readFrame().speed,error:window.__listingCapture.readFrame().headingError})', returnByValue: true });
      const { speed, error } = result.value;
      const turn = Math.abs(error) < 0.07 ? null : error > 0 ? 'ArrowLeft' : 'ArrowRight';
      if (steer !== turn) {
        if (steer) await page.keyboard.up(steer);
        if (turn) await page.keyboard.down(turn);
        steer = turn;
      }
      maxSpeed = Math.max(speed, maxSpeed);
      moving += Number(speed > 1);
      observations++;
      await new Promise(resolve => setTimeout(resolve, 90));
    }
    if (steer) await page.keyboard.up(steer);
    return { seconds: (performance.now() - start) / 1000, maxSpeed, moving, observations };
  }
  const maps = new Map();
  async function sites(profile) {
    const totals = new Map();
    async function walk(node, parent) {
      const f = node.callFrame;
      let site = parent;
      if (f.url.startsWith(url + 'js/')) {
        const name = basename(f.url);
        if (!maps.has(name)) maps.set(name, new SourceMap(JSON.parse(await readFile(join(dir, 'dist/js', name + '.map')))));
        const entry = maps.get(name).findEntry(f.lineNumber, f.columnNumber);
        const file = entry.originalSource?.replace(/^.*\/node_modules\//, 'node_modules/').replace(/^(\.\.\/)+/, '');
        if (file) site = [file, entry.originalLine + 1, f.functionName || '(anonymous)'].join('|');
      }
      if (node.selfSize) {
        const key = site ?? ['(runtime)', 0, f.functionName || '(anonymous)'].join('|');
        totals.set(key, (totals.get(key) ?? 0) + node.selfSize);
      }
      for (const child of node.children) await walk(child, site);
    }
    await walk(profile.head);
    return [...totals].sort((a, b) => b[1] - a[1]).map(([key, bytes]) => {
      const [file,line,fn] = key.split('|');
      return { file, line: Number(line), fn, bytes };
    });
  }
  try {
    await page.goto(url + '?listingMetrics=1');
    await playButton(page).click();
    await page.keyboard.down('ArrowUp');
    await page.waitForFunction(() => window.__listingCapture.readFrame()?.speed > 8);
    const restart = async () => {
      await page.getByRole('button', { name: 'Pause', exact: true }).click();
      await page.getByRole('button', { name: 'Restart', exact: true }).click();
      await page.waitForFunction(() => !!document.querySelector('.ru-count:not([hidden])'));
    };
    await page.keyboard.up('ArrowUp');
    await restart();
    receipt.firstGrid = await collect();
    const save = () => writeFile(output, JSON.stringify(receipt, null, 2) + '\n');
    await page.keyboard.down('ArrowUp');
    await page.waitForFunction(() => window.__listingCapture.readFrame()?.speed > 8);
    const coldBefore = await collect();
    await cdp.send('HeapProfiler.startSampling', { samplingInterval: 32768,
      includeObjectsCollectedByMinorGC: true, includeObjectsCollectedByMajorGC: true });
    const coldDrive = await drive();
    const { profile } = await cdp.send('HeapProfiler.stopSampling');
    const coldAfter = await collect();
    receipt.sites = await sites(profile);
    await page.keyboard.up('ArrowUp');
    await restart();
    receipt.windows.push({ ...coldDrive, before: coldBefore, after: coldAfter, grid: await collect(), sampled: true });
    await save();

    // The warm 60-second race is also the first minute of the uninterrupted ten-minute run.
    await page.keyboard.down('ArrowUp');
    await page.waitForFunction(() => window.__listingCapture.readFrame()?.speed > 8);
    receipt.minutes = [];
    const started = performance.now();
    for (let minute = 0; minute <= 10; minute++) {
      const driving = minute ? await drive(started + minute * 60000, true) : null;
      const heap = await collect();
      const frame = await page.evaluate(() => window.__listingCapture.readFrame());
      receipt.minutes.push({ minute, seconds: (performance.now() - started) / 1000, heap,
        course: frame.trackIndex + 1, generation: frame.generation, geometries: frame.geometries,
        textures: frame.textures, driving });
      if (minute === 1) receipt.windows.push({ ...driving, before: receipt.minutes[0].heap, after: heap, sampled: false });
      await save();
      console.log('Minute', minute, 'collected', heap, 'bytes, course', frame.trackIndex + 1);
    }
    await page.keyboard.up('ArrowUp');
  } finally { await page.close(); }
});
