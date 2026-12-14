// Compare the shipped cup to the editable producer, including its CPU-lap check.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { generateTrack, validateTrack } from '../trackgen/index';
import { CAMERAS, SWITCHES, SWITCHES_OFF_BY_DEFAULT } from '../src/seams/ids';
import type { TrackRequest } from '../src/seams/track';

const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
const config = read('game.config.json');
const manifest = read('template.json');
assert.deepEqual(manifest.features.map((f: { id: string }) => f.id), [...SWITCHES]);
for (const feature of manifest.features) {
  assert.equal(feature.default, !SWITCHES_OFF_BY_DEFAULT.includes(feature.id), feature.id);
  assert.equal(typeof config.features[feature.id], 'boolean', feature.id);
}
const camera = manifest.params.find((p: { id: string }) => p.id === 'camera');
assert.deepEqual(camera.options, [...CAMERAS]);
assert.equal(camera.default, 'chase');
assert.ok(CAMERAS.includes(config.params.camera ?? camera.default), 'Unknown driving camera');
const count = config.features.cup ? config.levels.generate.params.races : 1;
const files = Array.from({ length: count }, (_, i) => 'race-' + (i + 1) + '.json');
assert.deepEqual(
  readdirSync('assets/tracks')
    .filter((f) => /^race-\d+\.json$/.test(f))
    .sort(),
  files,
);
for (const [index, file] of files.entries()) {
  const request: TrackRequest = { ...config.params, seed: config.seed, index };
  const expected = generateTrack(request);
  if (!config.features.items) expected.boxes = [];
  if (!config.features.boostPads) expected.pads = [];
  if (!config.features.hazards) expected.hazards = [];
  const stored = read('assets/tracks/' + file);
  // The track is shipped as JSON, whose writer serializes negative zero as zero.
  assert.deepEqual(stored, JSON.parse(JSON.stringify(expected)), file + ' differs from trackgen/index.ts');
  assert.deepEqual(validateTrack(stored), [], file);
  console.log(file, 'seed', stored.seed, 'CPU lap passed');
}
