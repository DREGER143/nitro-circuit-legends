// Hash the exact WGSL passed to Chrome, using the same SHA-256 prefix as the city audit.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { mapOrigins, observeShaders, originPlugin } from './shader-origins.mjs';
import { driveRace } from './drive-race.mjs';
import { outsideShaderBudget } from './shader-budget.mjs';
import { parseArgs } from 'node:util';
import { defaultCase, manifest, playButton, raceCases, runCases } from './gate-cases.mjs';
import { templateDir } from './v2-browser-support.mjs';

const { values } = parseArgs({
  options: { 'city-report': { type: 'string' }, texts: { type: 'boolean' }, trace: { type: 'boolean' } },
});
const reference = JSON.parse(await readFile(new URL('./city-shaders.json', import.meta.url)));
// Optional historical CLI argument can verify the pinned receipt, never widen the gate.
if (values['city-report']) {
  const file = await readFile(values['city-report']);
  if (createHash('sha256').update(file).digest('hex') !== reference.reportSha256)
    throw Error('City report differs from the reviewed reference');
}
const cityIds = reference.hashes.map(hash => hash.slice(0, 16));
const vehicleException = JSON.parse(await readFile(new URL('./vehicle-shaders.json', import.meta.url)));
const pack = JSON.parse(await readFile(new URL('../src/packs/vehicles-kit/pack.json', import.meta.url)));
const cases = await raceCases();
for (const { id, options, default: initial } of manifest.params) {
  if (!['carClass', 'environment', 'time', 'quality'].includes(id)) continue;
  for (const value of options)
    if (value !== initial)
      cases.push({ name: id + '-' + value, config: { ...defaultCase.config, params: { [id]: value } } });
}
for (const [field, axis] of [
  ['style', manifest.skin.styles],
  ['paletteId', manifest.skin.palettes],
]) {
  for (const { id } of axis.items)
    if (id !== axis.default)
      cases.push({ name: field + '-' + id, config: { ...defaultCase.config, skin: { [field]: id } } });
}
const out = join(templateDir, 'evidence/shaders');
await mkdir(out, { recursive: true });
const report = { at: new Date().toISOString(), reference, cases: [] };
const sources = new Map(),
  origins = new Map();
await runCases(cases, {}, async ({ browser, url, item, dir }) => {
  report.browser = browser.version();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const row = { name: item.name, hashes: [], errors: [] };
  page.on('pageerror', (error) => row.errors.push(error.message));
  try {
    if (values.trace) {
      const { buildProject } = await import(pathToFileURL(join(dir, 'build.mjs')));
      await buildProject({ dependencyRoot: templateDir, diagnosticPlugin: originPlugin });
    }
    await page.addInitScript(
      values.trace
        ? observeShaders
        : () => {
            window.shaderAudit = { modules: 0, texts: new Set() };
            const create = GPUDevice.prototype.createShaderModule;
            GPUDevice.prototype.createShaderModule = function (descriptor) {
              window.shaderAudit.modules++;
              window.shaderAudit.texts.add(descriptor.code);
              return create.call(this, descriptor);
            };
          },
    );
    const config = JSON.parse(await readFile(join(dir, 'game.config.json')));
    if (config.features.ghost) await page.clock.install();
    await page.goto(url + '?listingMetrics=1');
    await playButton(page).click();
    if (config.features.ghost) {
      // A fresh page has no ghost. Keep observing after the first lap and through results.
      await page.waitForFunction(() => window.__listingCapture.readFrame()?.sequence > 0);
      await driveRace(page, { name: item.name, driftEnabled: config.features.drift, deadline: Date.now() + 90000 });
      row.reachedResults = true;
      row.savedLap = await page.evaluate(() => Object.keys(localStorage).some(key => key.startsWith('track-racing-ghost:')));
      if (!config.features.elimination && !row.savedLap) throw Error('Finished without saving a ghost lap');
    } else {
      await page.keyboard.down('ArrowUp');
      await page.waitForFunction(() => window.__listingCapture.readFrame()?.speed > 10);
      await page.keyboard.down('ArrowLeft');
      await page.waitForFunction(() => Math.abs(window.__listingCapture.readFrame()?.headingError) > 0.2);
    }
    const { modules, texts } = await page.evaluate(() => ({
      modules: window.shaderAudit.modules,
      texts: [...window.shaderAudit.texts],
    }));
    if (values.trace) {
      const resolve = mapOrigins(dir);
      const stacks = await page.evaluate(() =>
        [...window.shaderAudit.texts].map((code) => [
          code,
          [
            ...(window.shaderAudit.origins.get(code) ?? [
              JSON.stringify([window.shaderAudit.api.get(code), null, 'direct WebGPU module', '']),
            ]),
          ],
        ]),
      );
      for (const [code, rows] of stacks) {
        const hash = createHash('sha256').update(code).digest('hex').slice(0, 16);
        if (cityIds.includes(hash)) continue;
        const seen = origins.get(hash) ?? new Set();
        for (const site of await resolve(rows)) seen.add(JSON.stringify(site));
        origins.set(hash, seen);
      }
    }
    if (!modules) throw Error('No WebGPU shader modules observed');
    row.modules = modules;
    row.hashes = texts
      .map((code) => {
        const hash = createHash('sha256').update(code).digest('hex').slice(0, 16);
        if (sources.has(hash) && sources.get(hash) !== code) throw Error('Shader hash collision ' + hash);
        sources.set(hash, code);
        return hash;
      })
      .sort();
  } catch (error) {
    row.errors.push(error.message);
  } finally {
    await page.close();
  }
  report.cases.push(row);
  console.log(
    `${row.name}: ${row.hashes.length} distinct WGSL texts, ${row.modules ?? 0} modules, ${row.errors.length} errors`,
  );
});
const difference = (a, b) => a.filter((hash) => !b.includes(hash));
const base = report.cases[0].hashes;
for (const row of report.cases) {
  row.extraVsDefault = difference(row.hashes, base);
  row.missingVsDefault = difference(base, row.hashes);
  row.extraVsCity = difference(row.hashes, cityIds);
  row.missingVsCity = difference(cityIds, row.hashes);
}
const union = [...sources.keys()].sort();
const shared = union.filter((hash) => report.cases.every((row) => row.hashes.includes(hash)));
const clean = report.cases.every((row) => row.hashes.length && !row.errors.length);
const identical = clean && shared.length === union.length;
const extra = difference(union, cityIds),
  missing = difference(cityIds, union);
const fullHashes = [...sources.values()].map(code => createHash('sha256').update(code).digest('hex')).sort();
const rejected = outsideShaderBudget(fullHashes, reference.hashes, vehicleException, pack);
report.vehicleException = vehicleException;
report.summary = {
  cases: cases.length,
  union,
  fullHashes,
  shared,
  identical,
  extra,
  missing,
  rejected,
  passed: clean && rejected.length === 0,
};
console.log(
  `${cases.length} cases: ${union.length} distinct, ${shared.length} shared, identical ${identical}; city ${reference.hashes.length}, ${union.length - extra.length} match, ${extra.length} extra, ${missing.length} missing; ${rejected.length} outside budget; pass ${report.summary.passed}`,
);
if (values.trace)
  report.origins = Object.fromEntries([...origins].map(([hash, rows]) => [hash, [...rows].map((s) => JSON.parse(s))]));
await writeFile(join(out, values.trace ? 'origins.json' : 'report.json'), JSON.stringify(report, null, 2) + '\n');
if (values.texts) {
  await mkdir(join(out, 'texts'), { recursive: true });
  for (const [hash, code] of sources) await writeFile(join(out, 'texts', hash + '.wgsl'), code);
}
export { report };
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url && !report.summary.passed) process.exitCode = 1;
