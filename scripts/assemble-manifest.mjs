import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateManifest } from '../template-kit.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const controlsBySeam = { carClass: 'CAR_CLASSES', camera: 'CAMERAS', environment: 'ENVIRONMENTS', length: 'TRACK_LENGTHS',
  layout: 'TRACK_LAYOUTS', elevation: 'ELEVATIONS', speed: 'SPEEDS', steering: 'STEERINGS', cpuSkill: 'CPU_SKILLS', time: 'TIMES' };

function sameIds(label, actual, expected) {
  if (!Array.isArray(actual) || JSON.stringify([...actual].sort()) !== JSON.stringify([...expected].sort()))
    throw Error(label + ' must contain exactly ' + expected.join(', '));
}

function mergeControls(defaults, fragment, label) {
  const controls = new Map(defaults.map(item => [item.id, item]));
  const seen = new Set();
  for (const item of fragment ?? []) {
    if (!controls.has(item.id) || seen.has(item.id)) throw Error(label + ': unexpected or repeated id ' + item.id);
    seen.add(item.id);
    controls.set(item.id, { ...controls.get(item.id), ...item });
  }
  return [...controls.values()];
}

export function assembleManifest(directory = root) {
  const read = file => JSON.parse(readFileSync(join(directory, file), 'utf8'));
  const fragment = file => existsSync(join(directory, file)) ? read(file) : {};
  const manifest = read('scripts/manifest-defaults.json');
  const controls = fragment('src/sim/manifest.json');
  const world = fragment('src/world/descriptors.json');
  const cars = fragment('src/cars/classes.json');
  const ui = fragment('src/ui/skin.json');
  const seam = readFileSync(join(directory, 'src/seams/ids.ts'), 'utf8');
  function ids(name) {
    const block = seam.match(new RegExp('export const ' + name + ' = \\[([^\\]]+)\\] as const'));
    if (!block) throw Error('Missing ' + name + ' in src/seams/ids.ts');
    return [...block[1].matchAll(/'([^']+)'/g)].map(match => match[1]);
  }
  manifest.features = mergeControls(manifest.features, controls.features, 'features');
  manifest.params = mergeControls(manifest.params, controls.params, 'params');
  sameIds('features', manifest.features.map(f => f.id), ids('SWITCHES'));
  const descriptors = { carClass: cars.classes ?? (Array.isArray(cars) ? cars : undefined), environment: world.environments };
  for (const [id, name] of Object.entries(controlsBySeam)) {
    const param = manifest.params.find(p => p.id === id);
    const expected = ids(name);
    sameIds(id, param.options, expected);
    if (descriptors[id]) {
      const entries = descriptors[id];
      param.options = Array.isArray(entries) ? entries.map(entry => typeof entry === 'string' ? entry : entry.id) : Object.keys(entries);
      sameIds(id, param.options, expected);
    }
  }
  if (world.generator) manifest.levels.generator = world.generator;
  manifest.skin = { ...manifest.skin, ...(ui.skin ?? ui) };
  const errors = validateManifest(manifest);
  if (errors.length) throw Error(errors.join('\n'));
  return manifest;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const target = join(root, 'template.json'), bytes = JSON.stringify(assembleManifest(), null, 2) + '\n';
  if (process.argv.includes('--check')) {
    if (readFileSync(target, 'utf8') !== bytes) throw Error('Run node scripts/assemble-manifest.mjs');
  } else writeFileSync(target, bytes);
}
