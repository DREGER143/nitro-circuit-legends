// Adapted from gameplay_solo_fps/scripts/legacy-config.mjs. The source config stays editable.
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const { classes } = JSON.parse(readFileSync(new URL('../src/cars/classes.json', import.meta.url), 'utf8'));
const vehicleNames = new Set(['auto', ...Object.values(classes).flatMap(group => Object.keys(group.variants))]);
const circuits = new Set(['harbor-slide', 'riverside-race', 'foundry-race', 'club-race']);
const retiredProfiles = new Set(['courier-run', 'getaway', 'street', 'pursuit']);
const retiredLevel = id => typeof id === 'string' && /^(cross-town|compact-rush)-(street|pursuit)$/.test(id);
const oldParams = ['handling', 'rivalCount', 'trafficDensity', 'policePressure', 'difficulty', 'topSpeedScale'];
const oldFeatures = ['campaign', 'boost', 'controllers', 'traffic', 'damage', 'coachHints', 'records', 'timeLimit'];
const oldShots = new Set(['harbor-finish', 'riverside-finish', 'harbor-portrait']);
export function translate(config) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) return false;
  // The template was gameplay_street_racing until 0.10.2: a config that still names it is this template's.
  const renamed = config.template === 'gameplay_street_racing';
  if (renamed) config.template = 'gameplay_track_racing';
  const oldVehicle = config.params?.playerVehicle === 'estate';
  if (oldVehicle) config.params.playerVehicle = 'tourer';
  if (config.params && Object.hasOwn(config.params, 'playerVehicle') && !vehicleNames.has(config.params.playerVehicle))
    throw Error('Unknown player vehicle "' + config.params.playerVehicle + '". Choose auto or a vehicle from the selected class.');
  const pick = config.levels?.pick;
  const retired = retiredProfiles.has(config.profile) ? config.profile : Array.isArray(pick) && pick.find(retiredLevel);
  if (retired) throw Error('"' + retired + '" needs 0.10.2, the last Street Racing Template version that accepts it. Use the Walk and Drive City Template (gameplay_walk_drive_city).');
  // A 0.10.2 config may name no profile (Grand Prix was its default) and carry only the old settings.
  const oldLaps = ['authored', '1', '2', '3', '4', '5'].includes(config.params?.laps);
  const oldKeys = oldParams.some(key => config.params?.[key] !== undefined) ||
    oldFeatures.some(key => config.features?.[key] !== undefined);
  const grandPrix = config.profile === 'grand-prix' || (config.profile == null && (renamed || oldKeys || oldLaps) && config.levels?.generate?.params?.races === undefined);
  if (!grandPrix && !(Array.isArray(pick) && pick.some(id => circuits.has(id)))) {
    const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
    const request = config.levels?.generate;
    // Preserve explicit multi-course requests from before the cup switch defaulted off.
    if (request?.params?.races > 1 && (config.features === undefined || object(config.features)) && config.features?.cup === undefined) {
      (config.features ??= {}).cup = true;
      return true;
    }
    // An explicit cup with no length used three courses. Leave invalid level shapes for kit validation.
    if (config.features?.cup === true) {
      if (config.levels === undefined) {
        config.levels = { generate: { params: { races: 3 } } };
        return true;
      }
      if (object(request) && (request.params === undefined || object(request.params)) && request.params?.races === undefined) {
        (request.params ??= {}).races = 3;
        return true;
      }
    }
    return renamed || oldVehicle;
  }
  if (pick && (!Array.isArray(pick) || pick.some(id => !circuits.has(id)))) throw Error('levels.pick: unknown 0.10.2 circuit');
  config.profile = 'circuit-race';
  const f = config.features ??= {}, p = config.params ??= {};
  f.party ??= false;
  f.cup ??= f.campaign ?? true;
  if (f.boost !== undefined) f.nitro ??= f.boost;
  for (const key of oldFeatures) delete f[key];
  if (p.handling === 'grip') f.drift = false;
  p.environment ??= 'circuit';
  if (p.difficulty) p.cpuSkill ??= ({ gentle: 'easy', standard: 'normal', demanding: 'hard' })[p.difficulty] ?? p.difficulty;
  if (p.topSpeedScale !== undefined) p.speed ??= p.topSpeedScale < 1 ? 'relaxed' : p.topSpeedScale > 1 ? 'extreme' : 'fast';
  if (p.rivalCount && p.rivalCount !== 'authored') p.grid ??= 1 + Number(p.rivalCount);
  p.laps = !p.laps || p.laps === 'authored' ? 2 : Number(p.laps);
  for (const key of oldParams) delete p[key];
  const gen = config.levels?.generate;
  const races = (pick?.length ?? (gen ? 0 : 4)) + (gen ? gen.count ?? 1 : 0);
  config.levels = { generate: { ...(gen?.seed !== undefined && { seed: gen.seed }), params: { races } } };
  if (gen?.params?.shape) p.length ??= ({ compact: 'short', long: 'long', flowing: 'medium' })[gen.params.shape];
  if (config.skin?.style === 'rounded') config.skin.style = 'arcade';
  if (config.skin?.style === 'square') config.skin.style = 'motorsport';
  if (config.skin?.palette) {
    const colors = config.skin.palette;
    const slots = { uiAccent: 'hudAccent', uiPanel: 'hudPlate', uiBackground: 'hudShade', textPrimary: 'hudInk',
      car: 'hudAccent', rivals: 'hudGold', checkpoint: 'hudGood', hazard: 'hudAlert', boost: 'hudBoost' };
    for (const [old, slot] of Object.entries(slots)) {
      if (Object.hasOwn(colors, old)) { colors[slot] ??= colors[old]; delete colors[old]; }
    }
    for (const slot of ['road', 'ground', 'sky', 'roadside', 'markings', 'traffic', 'police']) delete colors[slot];
  }
  if (config.skin?.images) delete config.skin.images.carDecal;
  if (config.trailer?.shots) {
    const orders = Array.isArray(config.trailer.shots) ? [config.trailer.shots] : Object.values(config.trailer.shots);
    if (orders.every(order => Array.isArray(order) && order.every(shot => oldShots.has(shot?.id ?? shot)))) delete config.trailer.shots;
  }
  return true;
}

export async function withPublicConfig(root, argv, run) {
  if (argv.includes('--schema')) return run(argv);
  const at = flag => argv.findIndex(arg => arg === flag || arg.startsWith(flag + '='));
  const value = i => argv[i].includes('=') ? argv[i].slice(argv[i].indexOf('=') + 1) : argv[i + 1];
  const input = at('--config'), out = at('--out');
  if (input < 0 && out >= 0 && resolve(value(out) || '.') !== root) return run(argv);
  const file = input >= 0 ? value(input) : join(root, 'game.config.json');
  let config;
  try { config = JSON.parse(await readFile(file, 'utf8')); } catch { return run(argv); }
  try {
    let changed = translate(config);
    // Old configs put the cup length on the level generator. The Studio control takes
    // precedence when supplied. Keep the original field for schema validation and old readers.
    const count = config?.levels?.generate?.params?.races;
    if (count !== undefined && (config.params === undefined ||
      (config.params !== null && typeof config.params === 'object' && !Array.isArray(config.params))) &&
      !Object.hasOwn(config.params ?? {}, 'races')) {
      (config.params ??= {}).races = count;
      changed = true;
    }
    if (!changed && (await stat(file)).isFile()) return run(argv);
  } catch (error) {
    console.log('error: ' + error.message);
    process.exitCode = 2;
    return { ok: false, errors: [error.message] };
  }
  const scratch = await mkdtemp(join(tmpdir(), 'racing-legacy-'));
  try {
    for (const [slot, path] of Object.entries(config.skin?.images ?? {})) {
      if (typeof path === 'string' && path) config.skin.images[slot] = resolve(dirname(file), path);
    }
    const translated = join(scratch, 'config.json');
    await writeFile(translated, JSON.stringify(config));
    const args = [...argv];
    args.splice(input < 0 ? args.length : input, input < 0 ? 0 : argv[input] === '--config' ? 2 : 1, '--config', translated);
    return await run(args);
  } finally { await rm(scratch, { recursive: true, force: true }); }
}
