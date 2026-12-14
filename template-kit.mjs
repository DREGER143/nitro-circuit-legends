// PlayDrop gameplay template v2 kit. Canonical copy: contract/kit/template-kit.mjs.
// Zero dependencies. Every v2 template vendors this file and seeded-random.mjs byte-identical beside its
// generate.mjs (`node contract/sync-kit.mjs`), so a copied template stays self-contained.
// Contract: docs/gameplay-template-v2.md.
import { readFile, writeFile, mkdir, mkdtemp, cp, copyFile, readdir, rename, rm, rmdir, lstat, stat, symlink } from 'node:fs/promises';
import { constants, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, basename, dirname, extname, isAbsolute, relative, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { isDeepStrictEqual, parseArgs } from 'node:util';

// Browser code imports seededRandom from './seeded-random.mjs' directly: this file needs Node.
export { seededRandom } from './seeded-random.mjs';

export const PROTOCOL = 'playdrop-gameplay-template@2';
// Owner, 2026-11-21: video generation is paused (the swarm is at capacity). The capability stays in the template; nothing triggers it for now. Do not switch this on without the owner's word.
export const FILM_ENABLED = false;
export const FILM_PAUSED_REASON = 'paused: films are not being made';
export const MAINTAINER_FILM_FLAG = '--maintainer-film';
export const filmRequested = argv => FILM_ENABLED || argv.includes(MAINTAINER_FILM_FLAG);

export const KIT_VERSION = '2.4.2';
const LEGACY_KIT_VERSION = '2.1.2';
const REVISION = '2026-11-20';
export const adoptsRevision = manifest => manifest.contractRevision === REVISION;
export const hasFollowUpTools = manifest => manifest?.followUps !== undefined || list(manifest?.params).some(p => p?.tunable === true);
export const behaviorVersion = manifest => hasFollowUpTools(manifest) ? KIT_VERSION : adoptsRevision(manifest) ? '2.3.0' : LEGACY_KIT_VERSION;

export function checkTrailerLink(value) {
  if (typeof value !== 'string' || !/^https:\/\/[^/\s?#]/i.test(value) || /[\s\\]/.test(value) || !URL.canParse(value)) {
    throw new ConfigError('link: expected an absolute HTTPS URL');
  }
}

// Readers can inspect the build while the film runs. Replace the report in one rename.
export async function writeGenerateReport(dir, report) {
  const file = resolve(dir, 'generate-report.json');
  const pending = file + '.' + randomUUID();
  const state = ['2.4.0', '2.4.1', KIT_VERSION].includes(report.kit) ? await readState(dir) : null;
  if (state) await checkOutputs(dir, state, ['generate-report.json']);
  try {
    await writeFile(pending, JSON.stringify(report, null, 2) + '\n');
    await rename(pending, file);
    if (state) {
      state.files['generate-report.json'] = await fileHash(dir, 'generate-report.json');
      await saveState(dir, state);
    }
  } finally { await rm(pending, { force: true }); }
}

const ID = /^[a-z][a-zA-Z0-9]*(?:[-_][a-zA-Z0-9]+)*$/;
const COLOR = /^#[0-9a-fA-F]{6}$/;
const GAME_NAME = /^[a-z0-9][a-z0-9-]{1,62}$/;
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg']);
const CONTROL_TYPES = new Set(['number', 'boolean', 'color', 'select', 'text']);
const PLAYERS = new Set(['solo', 'local', 'online']);
const SURFACES = new Set(['desktop', 'mobileLandscape', 'mobilePortrait']);
const DIFFICULTIES = new Set(['easy', 'normal', 'hard']);
const MAX_SEED = 2147483647;
const ORIENTATIONS = ['landscape', 'portrait'];
// A planner sets a handful of colours and images. More slots than this means tints belong in code.
const MAX_PALETTE = 16;
const MAX_IMAGES = 12;
// Not copied into a generated project: installed and built files, and the template's own review evidence.
const COPY_SKIP = new Set(['node_modules', 'dist', '.git', 'output', 'evidence']);

/** Throw this from a template's `apply` when the config is valid for the kit but not for the template. */
export class ConfigError extends Error {}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value, max = 240) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const isTextList = (value, min = 0) => Array.isArray(value) && value.length >= min && value.every(item => isText(item, 80));
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const list = value => (Array.isArray(value) ? value : []);

function unknownKeys(value, allowed, path, errors) {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) errors.push(`${path}.${key}: unknown key; allowed: ${allowed.join(', ')}`);
  }
}

function checkIds(items, path, errors) {
  const seen = new Set();
  list(items).forEach((item, index) => {
    if (!isObject(item) || typeof item.id !== 'string' || !ID.test(item.id)) {
      errors.push(`${path}[${index}].id: must match ${ID}`);
    } else if (seen.has(item.id)) errors.push(`${path}[${index}].id: duplicate "${item.id}"`);
    else seen.add(item.id);
  });
  return seen;
}

/** Returns a message when `value` is not valid for `control`, otherwise null. */
export function checkValue(control, value) {
  switch (control.type) {
    case 'number': {
      if (typeof value !== 'number' || !Number.isFinite(value)) return 'must be a number';
      if (value < control.min || value > control.max) return `must be between ${control.min} and ${control.max}`;
      if (control.step) {
        const steps = (value - control.min) / control.step;
        if (Math.abs(steps - Math.round(steps)) > 1e-9) return `must be ${control.min} plus a multiple of ${control.step}`;
      }
      return null;
    }
    case 'boolean': return typeof value === 'boolean' ? null : 'must be true or false';
    case 'color': return typeof value === 'string' && COLOR.test(value) ? null : 'must be a colour like #1a2b3c';
    case 'select': return control.options.includes(value) ? null : `must be one of: ${control.options.join(', ')}`;
    case 'text': {
      const max = control.maxLength ?? 80;
      if (typeof value !== 'string') return 'must be text';
      if (value.length > max) return `must be at most ${max} characters`;
      // eslint-disable-next-line no-control-regex
      return /[\u0000-\u001f]/.test(value) ? 'must not contain control characters' : null;
    }
    default: return `unknown control type "${control.type}"`;
  }
}

function checkControls(controls, path, errors, featureIds) {
  if (!Array.isArray(controls)) { errors.push(`${path}: must be an array`); return; }
  checkIds(controls, path, errors);
  controls.forEach((control, index) => {
    const at = `${path}[${index}]`;
    if (!isObject(control)) return;
    if (!CONTROL_TYPES.has(control.type)) { errors.push(`${at}.type: must be one of ${[...CONTROL_TYPES].join(', ')}`); return; }
    const before = errors.length;
    const extras = path === 'params' ? ['tunable', 'unit'] : [];
    if ('tunable' in control || 'unit' in control) {
      if (control.tunable !== true || control.type !== 'number') errors.push(`${at}.tunable: requires true on a number param`);
      if (!shortText(control.label, 40)) errors.push(`${at}.label: trimmed text up to 40 characters`);
      if (typeof control.unit !== 'string' || control.unit.length > 16 || control.unit.trim() !== control.unit || /[\r\n]/.test(control.unit)) errors.push(`${at}.unit: at most 16 characters`);
      if (control.step === undefined) errors.push(`${at}.step: required for a tunable number`);
    }
    unknownKeys(control, [...extras, 'id', 'type', 'label', 'default', 'min', 'max', 'step', 'options', 'maxLength', 'feature'], at, errors);
    if (!isText(control.label, 60)) errors.push(`${at}.label: required text`);
    if (control.type === 'number') {
      if (![control.min, control.max].every(Number.isFinite) || control.min >= control.max) errors.push(`${at}: number needs min < max`);
      if (control.step !== undefined && !(Number.isFinite(control.step) && control.step > 0)) errors.push(`${at}.step: must be > 0`);
    }
    if (control.type === 'select' && !isTextList(control.options, 2)) errors.push(`${at}.options: at least two text options`);
    if (control.feature !== undefined && featureIds && !featureIds.has(control.feature)) {
      errors.push(`${at}.feature: unknown feature "${control.feature}"`);
    }
    if (control.maxLength !== undefined && !(Number.isInteger(control.maxLength) && control.maxLength > 0)) errors.push(`${at}.maxLength: integer of 1 or more`);
    if (!own(control, 'default')) errors.push(`${at}.default: required`);
    else if (errors.length === before) {
      const problem = checkValue(control, control.default);
      if (problem) errors.push(`${at}.default: ${problem}`);
    }
  });
}

function checkRequires(requires, path, featureIds, errors) {
  if (requires === undefined) return;
  if (!Array.isArray(requires) || requires.length === 0) { errors.push(`${path}: non-empty list of feature ids`); return; }
  for (const id of requires) if (!featureIds.has(id)) errors.push(`${path}: unknown feature "${id}"`);
}

function featureProblems(manifest, state) {
  const problems = [];
  for (const feature of manifest.features) {
    if (!state[feature.id]) continue;
    for (const needed of list(feature.requires)) {
      if (!state[needed]) problems.push(`features.${feature.id}: requires "${needed}" to be on`);
    }
    for (const other of list(feature.conflicts)) {
      if (state[other]) problems.push(`features.${feature.id}: cannot be on together with "${other}"`);
    }
  }
  return problems;
}

function checkShotOrder(value, shotIds, path, errors) {
  if (!Array.isArray(value) || value.length === 0) {
    errors.push(`${path}: non-empty list of shot ids`);
    return;
  }
  value.forEach((id, index) => {
    if (!shotIds.has(id)) errors.push(`${path}[${index}]: unknown shot "${id}"; allowed: ${[...shotIds].join(', ')}`);
  });
}

function checkShotSettings(value, levelIds, path, errors, { requireSeconds, requireLevel } = {}) {
  if (requireSeconds || value.seconds !== undefined) {
    if (!Number.isFinite(value.seconds) || value.seconds <= 0) errors.push(`${path}.seconds: finite number greater than 0`);
  }
  // A config may give level null: the director films the game's first level it can verify (kit 2.1.2).
  if ((requireLevel || value.level != null) && !levelIds.has(value.level)) {
    errors.push(`${path}.level: unknown level "${value.level}"; allowed: ${[...levelIds].join(', ')}`);
  }
}

function checkTrailer(trailer, levelIds, errors, adopter) {
  if (!isObject(trailer)) { errors.push('trailer: must be an object'); return; }
  unknownKeys(trailer, ['shots', 'default'], 'trailer', errors);
  if (!Array.isArray(trailer.shots) || trailer.shots.length === 0) errors.push('trailer.shots: at least one shot');
  const shotIds = checkIds(trailer.shots, 'trailer.shots', errors);
  list(trailer.shots).forEach((shot, index) => {
    if (!isObject(shot)) return;
    const at = `trailer.shots[${index}]`;
    unknownKeys(shot, ['id', 'label', 'summary', 'seconds', 'level'], at, errors);
    if (!isText(shot.label, 60)) errors.push(`${at}.label: required text, at most 60 characters`);
    if (!isText(shot.summary, 240)) errors.push(`${at}.summary: required text, at most 240 characters`);
    checkShotSettings(shot, levelIds, at, errors, { requireSeconds: true, requireLevel: !adopter });
  });
  if (!isObject(trailer.default)) errors.push('trailer.default: required object');
  else {
    unknownKeys(trailer.default, ORIENTATIONS, 'trailer.default', errors);
    const lengths = new Map(list(trailer.shots).map(shot => [shot?.id, shot?.seconds]));
    for (const orientation of ORIENTATIONS) {
      const path = `trailer.default.${orientation}`;
      const order = trailer.default[orientation];
      checkShotOrder(order, shotIds, path, errors);
      if (adopter && Array.isArray(order)) {
        const total = order.reduce((sum, id) => sum + lengths.get(id), 0);
        if (Math.abs(total - 30) > 0.5) errors.push(`${path}: shots must total 30 seconds within 0.5; got ${total}`);
      }
    }
  }
}

function checkChoices(group, path, extraKeys, errors, visit) {
  if (!isObject(group)) { errors.push(`${path}: required object`); return new Set(); }
  unknownKeys(group, ['default', 'items'], path, errors);
  const namedLook = path.startsWith('skin.');
  if (!Array.isArray(group.items) || group.items.length < 2 || (namedLook && group.items.length > 3)) {
    errors.push(`${path}.items: ${namedLook ? 'two or three items' : 'at least two modes'}`);
  }
  const ids = checkIds(group.items, `${path}.items`, errors);
  if (!ids.has(group.default)) errors.push(`${path}.default: must be a declared id`);
  list(group.items).forEach((item, index) => {
    if (!isObject(item)) return;
    const at = `${path}.items[${index}]`;
    unknownKeys(item, ['id', 'label', 'summary', ...extraKeys], at, errors);
    if (!isText(item.label, 60)) errors.push(`${at}.label: required text`);
    if (!isText(item.summary, 240)) errors.push(`${at}.summary: required text`);
    visit?.(item, at);
  });
  return ids;
}

function checkGenerator(generator, path, errors, { mode, featureIds, adopter = true }) {
  if (!isObject(generator)) { errors.push(`${path}: must be an object`); return; }
  const keys = ['summary', 'maxCount', 'params', 'requires'];
  unknownKeys(generator, mode ? ['id', ...keys] : keys, path, errors);
  if (mode && !(typeof generator.id === 'string' && ID.test(generator.id))) errors.push(`${path}.id: must match ${ID}`);
  if (!isText(generator.summary, 240)) errors.push(`${path}.summary: required text`);
  checkRequires(generator.requires, `${path}.requires`, featureIds, errors);
  if ((!mode || generator.maxCount !== undefined) && !(Number.isInteger(generator.maxCount) && generator.maxCount > 0)) {
    errors.push(`${path}.maxCount: integer of 1 or more`);
  }
  checkControls(mode ? generator.params : generator.params ?? [], `${path}.params`, errors, adopter ? featureIds : undefined);
}

function checkModes(modes, errors, featureIds) {
  return checkChoices(modes, 'modes', ['party', 'generator'], errors, (item, at) => {
    if (item.party !== undefined) {
      if (!isObject(item.party)) errors.push(`${at}.party: must be an object`);
      else {
        unknownKeys(item.party, ['min', 'max'], `${at}.party`, errors);
        for (const key of ['min', 'max']) {
          if (!Number.isInteger(item.party[key]) || item.party[key] < 1) errors.push(`${at}.party.${key}: positive integer`);
        }
        if (item.party.max < item.party.min) errors.push(`${at}.party.max: must be at least min`);
      }
    }
    if (item.generator !== undefined) checkGenerator(item.generator, `${at}.generator`, errors, { mode: true, featureIds });
  });
}

function checkColors(colors, slots, path, errors, complete) {
  if (!isObject(colors)) { errors.push(`${path}: must be an object`); return; }
  for (const [key, value] of Object.entries(colors)) {
    if (!slots.has(key)) errors.push(`${path}.${key}: unknown colour slot`);
    else if (typeof value !== 'string' || !COLOR.test(value)) errors.push(`${path}.${key}: colour like #1a2b3c`);
  }
  if (complete) for (const id of slots) {
    if (!own(colors, id)) errors.push(`${path}.${id}: missing colour`);
  }
}

function checkFidelity(fidelity, dimension, errors) {
  if (dimension !== '3d') errors.push('fidelity: only available in 3D');
  if (!isObject(fidelity)) { errors.push('fidelity: must be an object'); return; }
  unknownKeys(fidelity, ['levels', 'default'], 'fidelity', errors);
  const levels = list(fidelity.levels);
  if (!levels.length || new Set(levels).size !== levels.length || levels.some(id => !['basic', 'standard', 'high'].includes(id))) {
    errors.push('fidelity.levels: distinct levels from basic, standard and high');
  }
  if (!levels.includes(fidelity.default)) errors.push('fidelity.default: must be a declared level');
}

const shortText = (value, max) => isText(value, max) && value === value.trim();
// AGENT_TASK_NEXT_STEP_CATEGORIES in playdrop/packages/types/src/api.ts.
const categories = ['POLISH', 'CONTENT', 'MECHANICS', 'VISUALS', 'AUDIO', 'MONETIZATION', 'PUBLISHING', 'MARKETING', 'SOCIAL'];

function patchConfig(base, change) {
  if (!isObject(change)) return change;
  return { ...base, ...Object.fromEntries(Object.entries(change).map(([key, value]) => [key, patchConfig(base?.[key], value)])) };
}

function checkFirstVersion(manifest, errors) {
  const { firstVersion, guide, followUps } = manifest;
  if (firstVersion !== undefined) {
    if (!isObject(firstVersion)) errors.push('firstVersion: expected an object');
    else {
      unknownKeys(firstVersion, ['startTaps', 'hints'], 'firstVersion', errors);
      if (![0, 1].includes(firstVersion.startTaps)) errors.push('firstVersion.startTaps: expected 0 or 1');
      if (firstVersion.hints !== 'in-moment') errors.push('firstVersion.hints: expected "in-moment"');
    }
  }
  if (guide !== undefined) {
    if (!isObject(guide) || !shortText(guide.addContent, 400)) errors.push('guide.addContent: trimmed text up to 400 characters');
    if (isObject(guide)) unknownKeys(guide, ['addContent'], 'guide', errors);
  }
  if (followUps === undefined) return;
  if (!Array.isArray(followUps) || followUps.length < 5 || followUps.length > 10) {
    errors.push('followUps: declare 5 to 10 entries, or omit the array');
    return;
  }
  const defaults = resolveConfig(manifest, {}).resolved;
  const ids = new Set();
  for (const [index, step] of followUps.entries()) {
    const at = `followUps[${step?.id ?? index}]`;
    if (!isObject(step)) { errors.push(`${at}: expected an object`); continue; }
    unknownKeys(step, ['id', 'title', 'description', 'prompt', 'category', 'change'], at, errors);
    if (!shortText(step.id, 64) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(step.id)) errors.push(`${at}.id: kebab-case, at most 64 characters`);
    if (ids.has(step.id)) errors.push(`${at}.id: duplicate`);
    ids.add(step.id);
    for (const [key, max] of Object.entries({ title: 60, description: 160, prompt: 400 })) {
      if (!shortText(step[key], max)) errors.push(`${at}.${key}: non-empty trimmed text up to ${max} characters`);
    }
    if (!categories.includes(step.category)) errors.push(`${at}.category: expected ${categories.join(', ')}`);
    if (!isObject(step.change)) { errors.push(`${at}.change: expected a config patch`); continue; }
    unknownKeys(step.change, ['features', 'params', 'levels', 'skin'], at + '.change', errors);
    if (!defaults) { errors.push(`${at}.change: template default must resolve`); continue; }
    const { errors: problems, resolved } = resolveConfig(manifest, patchConfig(defaults, step.change));
    errors.push(...problems.map(problem => `${at}.change.${problem}`));
    if (isDeepStrictEqual(defaults, resolved)) errors.push(`${at}.change: no change to defaults from ${JSON.stringify(step.change)}`);
  }
}

function settingControls(manifest) {
  return new Map([...manifest.features.map(f => ['features.' + f.id, { type: 'boolean' }]),
    ...(manifest.params ?? []).map(p => ['params.' + p.id, p])]);
}

function requestedPatch(manifest, values, controls) {
  let patch = {};
  if (values['follow-up'] !== undefined) {
    const steps = manifest.followUps ?? [];
    const step = steps.find(item => item.id === values['follow-up']);
    if (!step) throw new ConfigError(`follow-up: unknown "${values['follow-up']}"; valid ids: ${steps.map(item => item.id).join(', ') || 'none'}`);
    patch = step.change;
  }
  for (const setting of values.set ?? []) {
    const split = setting.indexOf('='), key = setting.slice(0, split), control = controls.get(key);
    if (split < 0 || !control) throw new ConfigError(`--set ${setting}: expected key=value`);
    let value = setting.slice(split + 1);
    if (control.type === 'boolean') {
      if (!['true', 'false', 'on', 'off'].includes(value)) throw new ConfigError(`${key}: expected on/off or true/false`);
      value = value === 'true' || value === 'on';
    } else if (control.type === 'number') {
      value = value.trim() ? Number(value) : NaN;
      if (!Number.isFinite(value)) throw new ConfigError(`${key}: must be a number between ${control.min} and ${control.max}`);
    }
    const [group, id] = key.split('.');
    patch = patchConfig(patch, { [group]: { [id]: value } });
  }
  return patch;
}

function summarize(before, after, patch, path = '') {
  if (isDeepStrictEqual(before, after)) return [];
  if (isObject(patch)) return Object.keys(patch)
    .flatMap(key => summarize(before?.[key], after?.[key], patch[key], path ? path + '.' + key : key));
  return [`${path}: ${JSON.stringify(before)} -> ${JSON.stringify(after)}`];
}

function gameGuide(manifest, config, rankingNotice) {
  const numbers = (manifest.params ?? []).filter(p => p.tunable);
  const oneLine = text => text.replace(/\s+/g, ' ').trim();
  const sections = [
    [`# ${config.game.title ?? manifest.title}`, `${manifest.title}. Profile ${config.profile ?? 'default'}, mode ${config.mode ?? 'default'}.`],
    ['## Switches', ...(rankingNotice ? [rankingNotice] : []), ...manifest.features.map(f => `- \`${f.id}\` ${config.features[f.id] && !(rankingNotice && f.id === 'leaderboard') ? 'on' : 'off'} — ${f.summary}`)],
    ['## Numbers you can tune', ...numbers.map(p => `- \`params.${p.id}\` — ${p.label}, ${config.params[p.id]}${p.unit ? ' ' + p.unit : ''} (range ${p.min}–${p.max}, step ${p.step})`)],
    ['## Premade follow-ups', ...(manifest.followUps ?? []).map(s => `- ${s.title} — \`node generate.mjs --follow-up ${s.id}\``)],
    ['## Add content', manifest.guide?.addContent ?? `Choose authored IDs with \`levels.pick\` in game.config.json: ${manifest.levels.authored.map(l => l.id).join(', ') || 'none'}.`,
      ...(manifest.content ? [`Content: \`${manifest.content.default}\` (schema \`${manifest.content.schema}\`).`] : []),
      `Bind art with \`skin.images\` (${manifest.skin.images.map(s => s.id).join(', ')}). Paths are relative to the config; bound copies go in \`assets/skin/\`.`],
    ['## Verify', '`npm run validate`'],
  ];
  const feature = manifest.features[0];
  const setting = numbers[0] ? `params.${numbers[0].id}=${config.params[numbers[0].id]}`
    : feature ? `features.${feature.id}=${config.features[feature.id] ? 'off' : 'on'}` : 'params.<id>=<value>';
  const lines = sections.flatMap(([heading, ...items], index) => {
    // Reserve room for every later section, including all ten premade commands.
    const limit = index === 1 ? 25 : index === 2 ? 20 : items.length;
    const shown = items.length > limit ? [...items.slice(0, limit - 1), `… ${items.length - limit + 1} more in template.json.`] : items;
    return [heading, ...shown, ...(index === 2 ? [`\`node generate.mjs --set ${setting}\``] : []), ''];
  });
  lines.push('In-place regeneration keeps editable source and rebuilds generated files. Follow-up commands refuse before overwriting edits.');
  return lines.map(oneLine).join('\n') + '\n';
}

/** Validates a template.json object. Returns a list of "path: problem" strings; empty means valid. */
export function validateManifest(manifest, { dirName } = {}) {
  const errors = [];
  if (!isObject(manifest)) return ['template.json: must be an object'];
  const adopter = adoptsRevision(manifest);
  const keys = ['followUps', 'firstVersion', 'guide', 'protocol', 'id', 'title', 'summary', 'match', 'features', 'profiles', 'params', 'levels', 'skin', 'content', 'trailer'];
  if (own(manifest, 'contractRevision')) {
    keys.push('contractRevision');
    if (!adopter) errors.push(`contractRevision: must be "${REVISION}"`);
  }
  if (adopter) keys.push('modes', 'fidelity');
  unknownKeys(manifest, keys, 'template', errors);
  if (manifest.protocol !== PROTOCOL) errors.push(`protocol: must be "${PROTOCOL}"`);
  if (typeof manifest.id !== 'string' || !ID.test(manifest.id)) errors.push(`id: must match ${ID}`);
  else if (dirName && manifest.id !== dirName) errors.push(`id: must equal the folder name "${dirName}"`);
  if (!isText(manifest.title, 60)) errors.push('title: required text, at most 60 characters');
  if (!isText(manifest.summary, 240)) errors.push('summary: required text, at most 240 characters');

  const match = manifest.match;
  if (!isObject(match)) errors.push('match: required object');
  else {
    unknownKeys(match, ['genres', 'dimension', 'perspective', 'players', 'surfaces', 'actions', 'notFor'], 'match', errors);
    if (!isTextList(match.genres, 1)) errors.push('match.genres: at least one genre');
    if (!['2d', '3d'].includes(match.dimension)) errors.push('match.dimension: "2d" or "3d"');
    if (!isText(match.perspective, 40)) errors.push('match.perspective: required text');
    if (!isTextList(match.players, 1) || !match.players.every(item => PLAYERS.has(item))) errors.push(`match.players: one or more of ${[...PLAYERS].join(', ')}`);
    if (!isTextList(match.surfaces, 1) || !match.surfaces.every(item => SURFACES.has(item))) errors.push(`match.surfaces: one or more of ${[...SURFACES].join(', ')}`);
    if (!isTextList(match.actions, 1)) errors.push('match.actions: at least one defining action');
    if (!isTextList(match.notFor, 0)) errors.push('match.notFor: required list of what this template cannot do (may be empty)');
  }

  let featureIds = new Set();
  if (!Array.isArray(manifest.features)) errors.push('features: required array');
  else {
    featureIds = checkIds(manifest.features, 'features', errors);
    manifest.features.forEach((feature, index) => {
      if (!isObject(feature)) return;
      const at = `features[${index}]`;
      unknownKeys(feature, ['id', 'label', 'summary', 'default', 'requires', 'conflicts'], at, errors);
      if (!isText(feature.label, 60)) errors.push(`${at}.label: required text`);
      if (!isText(feature.summary, 240)) errors.push(`${at}.summary: required text`);
      if (typeof feature.default !== 'boolean') errors.push(`${at}.default: must be true or false`);
      for (const key of ['requires', 'conflicts']) {
        for (const other of list(feature[key])) {
          if (!featureIds.has(other) || other === feature.id) errors.push(`${at}.${key}: unknown or self feature "${other}"`);
        }
      }
    });
  }

  checkControls(manifest.params ?? [], 'params', errors, featureIds);

  const modeIds = adopter && manifest.modes !== undefined ? checkModes(manifest.modes, errors, featureIds) : null;
  if (adopter && manifest.fidelity !== undefined) checkFidelity(manifest.fidelity, match?.dimension, errors);
  const levels = manifest.levels;
  let levelIds = new Set();
  if (!isObject(levels)) errors.push('levels: required object');
  else {
    unknownKeys(levels, ['authored', 'default', 'generator'], 'levels', errors);
    const generatedDefault = adopter && (modeIds ? list(manifest.modes?.items).some(mode => mode?.generator)
      : levels.generator !== undefined && Array.isArray(levels.default) && levels.default.length === 0);
    if (generatedDefault) {
      if (!Array.isArray(levels.authored)) errors.push('levels.authored: required array');
    } else if (!Array.isArray(levels.authored) || levels.authored.length < 3) errors.push('levels.authored: at least three authored levels, scenarios or decks');
    levelIds = checkIds(levels.authored, 'levels.authored', errors);
    list(levels.authored).forEach((level, index) => {
      if (!isObject(level)) return;
      const at = `levels.authored[${index}]`;
      unknownKeys(level, ['id', 'label', 'summary', 'difficulty', 'requires', ...(modeIds ? ['mode'] : [])], at, errors);
      if (modeIds && !modeIds.has(level.mode)) errors.push(`${at}.mode: must be a declared mode`);
      if (!isText(level.label, 60)) errors.push(`${at}.label: required text`);
      if (!isText(level.summary, 240)) errors.push(`${at}.summary: required text`);
      if (level.difficulty !== undefined && !DIFFICULTIES.has(level.difficulty)) errors.push(`${at}.difficulty: easy, normal or hard`);
      checkRequires(level.requires, `${at}.requires`, featureIds, errors);
    });
    if (!Array.isArray(levels.default) || (!generatedDefault && levels.default.length === 0) || !levels.default.every(id => levelIds.has(id))) {
      errors.push(generatedDefault ? 'levels.default: list of authored level ids' : 'levels.default: non-empty list of authored level ids');
    }
    if (adopter && new Set(list(levels.default)).size !== list(levels.default).length) errors.push('levels.default: a level may appear once');
    if (modeIds) {
      if (levels.generator !== undefined) errors.push('levels.generator: declare the generator on its mode');
      for (const mode of list(manifest.modes?.items)) {
        if (!isObject(mode)) continue;
        const available = list(levels.authored).filter(level => isObject(level) && level.mode === mode.id);
        if (mode.generator !== undefined) {
          if (available.some(level => list(levels.default).includes(level.id))) errors.push(`levels.default: mode "${mode.id}" defaults to its generator`);
          continue;
        }
        if (available.length < 3) errors.push(`levels.authored: at least three authored levels for mode "${mode.id}"`);
        if (!available.some(level => list(levels.default).includes(level.id))) errors.push(`levels.default: missing authored default for mode "${mode.id}"`);
      }
    } else if (levels.generator !== undefined) {
      checkGenerator(levels.generator, 'levels.generator', errors, { featureIds, adopter });
    }
  }

  if (manifest.trailer !== undefined) checkTrailer(manifest.trailer, levelIds, errors, adopter);

  const skin = manifest.skin;
  if (!isObject(skin)) errors.push('skin: required object');
  else {
    unknownKeys(skin, ['palette', 'styles', 'images', ...(adopter ? ['palettes'] : [])], 'skin', errors);
    if (!Array.isArray(skin.palette) || skin.palette.length === 0) errors.push('skin.palette: at least one colour slot');
    else if (skin.palette.length > MAX_PALETTE) errors.push(`skin.palette: ${skin.palette.length} colour slots; at most ${MAX_PALETTE}. Derive tints and shades in code`);
    const colorIds = checkIds(skin.palette, 'skin.palette', errors);
    list(skin.palette).forEach((slot, index) => {
      if (!isObject(slot)) return;
      const at = `skin.palette[${index}]`;
      unknownKeys(slot, ['id', 'label', 'default'], at, errors);
      if (!isText(slot.label, 60)) errors.push(`${at}.label: required text`);
      if (typeof slot.default !== 'string' || !COLOR.test(slot.default)) errors.push(`${at}.default: colour like #1a2b3c`);
    });
    if (adopter) {
      checkChoices(skin.styles, 'skin.styles', [], errors);
      checkChoices(skin.palettes, 'skin.palettes', ['colors'], errors, (item, at) => {
        checkColors(item.colors, colorIds, `${at}.colors`, errors, true);
      });
    } else if (skin.styles !== undefined) {
      if (!isObject(skin.styles) || !isTextList(skin.styles.options, 2) || !skin.styles.options.includes(skin.styles.default)) {
        errors.push('skin.styles: needs at least two options and a default among them');
      }
    }
    if (!Array.isArray(skin.images) || skin.images.length === 0) errors.push('skin.images: at least one image slot');
    else if (skin.images.length > MAX_IMAGES) errors.push(`skin.images: ${skin.images.length} image slots; at most ${MAX_IMAGES}`);
    checkIds(skin.images, 'skin.images', errors);
    list(skin.images).forEach((slot, index) => {
      if (!isObject(slot)) return;
      const at = `skin.images[${index}]`;
      unknownKeys(slot, ['id', 'label', 'use', 'width', 'height', 'transparent', 'fallback'], at, errors);
      if (!isText(slot.label, 60)) errors.push(`${at}.label: required text`);
      if (!isText(slot.use, 240)) errors.push(`${at}.use: say where the image appears in the game or HUD`);
      if (![slot.width, slot.height].every(size => Number.isInteger(size) && size > 0)) errors.push(`${at}: width and height in pixels`);
      if (typeof slot.transparent !== 'boolean') errors.push(`${at}.transparent: must be true or false`);
      if (!isText(slot.fallback, 240)) errors.push(`${at}.fallback: say what the game draws when the slot is empty`);
    });
  }

  if (manifest.content !== undefined) {
    const content = manifest.content;
    if (!isObject(content)) errors.push('content: must be an object');
    else {
      unknownKeys(content, ['summary', 'schema', 'default'], 'content', errors);
      if (!isText(content.summary, 240)) errors.push('content.summary: required text');
      if (!isText(content.schema, 120)) errors.push('content.schema: path of the JSON Schema for content');
      if (!isText(content.default, 120)) errors.push('content.default: path of the default content JSON');
    }
  }

  if (errors.length > 0) return errors;

  const defaults = Object.fromEntries(manifest.features.map(feature => [feature.id, feature.default]));
  errors.push(...featureProblems(manifest, defaults).map(problem => `default ${problem}`));
  for (const level of manifest.levels.authored) {
    if (!manifest.levels.default.includes(level.id)) continue;
    for (const needed of list(level.requires)) {
      if (!defaults[needed]) errors.push(`levels.default: level "${level.id}" needs feature "${needed}", which is off by default`);
    }
  }
  if (adopter) {
    // Preflight the actual default. Another mode may need features supplied by a profile or creator.
    errors.push(...resolveConfig(manifest, {}).errors.map(problem => `default: ${problem}`));
  }
  if (manifest.profiles !== undefined) {
    if (!Array.isArray(manifest.profiles)) errors.push('profiles: must be an array');
    else {
      checkIds(manifest.profiles, 'profiles', errors);
      manifest.profiles.forEach((profile, index) => {
        if (!isObject(profile)) return;
        const at = `profiles[${index}]`;
        unknownKeys(profile, ['id', 'label', 'summary', 'features', 'params', 'levels', ...(modeIds ? ['mode'] : [])], at, errors);
        if (!isText(profile.label, 60)) errors.push(`${at}.label: required text`);
        if (!isText(profile.summary, 240)) errors.push(`${at}.summary: required text`);
        if (typeof profile.id === 'string' && errors.length === 0) {
          const { errors: problems } = resolveConfig({ ...manifest, profiles: [profile] }, { profile: profile.id });
          errors.push(...problems.map(problem => `${at}: ${problem}`));
        }
      });
    }
  }
  if (!errors.length) checkFirstVersion(manifest, errors);
  return errors;
}

function applyControls(controls, layers, path, errors) {
  const values = {};
  const byId = new Map(controls.map(control => [control.id, control]));
  for (const control of controls) values[control.id] = control.default;
  for (const layer of layers) {
    if (layer === undefined) continue;
    if (!isObject(layer)) { errors.push(`${path}: must be an object`); continue; }
    for (const [id, value] of Object.entries(layer)) {
      const control = byId.get(id);
      if (!control) { errors.push(`${path}.${id}: unknown; allowed: ${[...byId.keys()].join(', ') || 'none'}`); continue; }
      const problem = checkValue(control, value);
      if (problem) errors.push(`${path}.${id}: ${problem}`);
      else values[id] = value;
    }
  }
  return values;
}

function resolveLevels(manifest, source, path, errors, mode, profileGenerate) {
  const adopter = adoptsRevision(manifest);
  const authored = new Set(manifest.levels.authored.filter(level => !mode || level.mode === mode.id).map(level => level.id));
  if (!isObject(source)) { errors.push(`${path}: must be an object`); return null; }
  unknownKeys(source, ['pick', 'generate'], path, errors);
  let pick = [];
  const generating = source.generate !== undefined && source.generate !== null;
  // The resolved config writes `pick: []` beside a generator; accept it back.
  if (source.pick !== undefined && !(generating && Array.isArray(source.pick) && source.pick.length === 0)) {
    if (!Array.isArray(source.pick) || source.pick.length === 0) errors.push(`${path}.pick: non-empty list of level ids`);
    else {
      for (const id of source.pick) {
        if (!authored.has(id)) errors.push(`${path}.pick: unknown level "${id}"; allowed: ${[...authored].join(', ')}`);
      }
      if (new Set(source.pick).size !== source.pick.length) errors.push(`${path}.pick: a level may appear once`);
      pick = source.pick.slice();
    }
  }
  let generate = null;
  if (generating) {
    const generator = mode ? mode.generator : manifest.levels.generator;
    if (!generator) errors.push(`${path}.generate: this template has no level generator`);
    else if (!isObject(source.generate)) errors.push(`${path}.generate: must be an object`);
    else {
      unknownKeys(source.generate, ['seed', 'count', 'params'], `${path}.generate`, errors);
      const { seed, count = adopter ? profileGenerate?.count ?? 1 : undefined } = source.generate;
      const maxCount = generator.maxCount ?? 1;
      if ((!adopter || seed !== undefined) && !validSeed(seed)) errors.push(`${path}.generate.seed: integer from 0 to ${MAX_SEED}`);
      if (!Number.isInteger(count) || count < 1 || count > maxCount) errors.push(`${path}.generate.count: integer from 1 to ${maxCount}`);
      const params = applyControls(generator.params ?? [], [profileGenerate?.params, source.generate.params], `${path}.generate.params`, errors);
      generate = adopter ? { count, params } : { seed, count, params };
    }
  }
  if (pick.length === 0 && !generate) errors.push(`${path}: give "pick", "generate" or both`);
  return { pick, generate };
}

function resolveTrailer(manifest, source, errors) {
  if (!manifest.trailer) {
    if (source !== undefined) errors.push('trailer: this template has no trailer');
    return null;
  }
  if (source === undefined) source = {};
  if (!isObject(source)) { errors.push('trailer: must be an object'); return null; }
  unknownKeys(source, ['seed', 'shots', 'seconds', 'overrides'], 'trailer', errors);
  const seed = source.seed === undefined ? 1 : source.seed;
  if (!Number.isInteger(seed) || seed < 0 || seed > MAX_SEED) errors.push(`trailer.seed: integer from 0 to ${MAX_SEED}`);
  // `seconds: null` and shots listed per orientation are what a resolved game.config.json holds.
  const seconds = source.seconds === undefined || source.seconds === null ? null : source.seconds;
  if (seconds !== null && (!Number.isFinite(seconds) || seconds <= 0)) errors.push('trailer.seconds: finite number greater than 0');
  const shots = new Map(manifest.trailer.shots.map(shot => [shot.id, shot]));
  const shotIds = new Set(shots.keys());
  const levelIds = new Set(manifest.levels.authored.map(level => level.id));
  // One order for both orientations, or one per orientation. An entry is a shot id, or { id, seconds, level }.
  const orders = {};
  if (Array.isArray(source.shots) || (source.shots !== undefined && !isObject(source.shots))) {
    const both = { value: source.shots, path: 'trailer.shots' };
    for (const orientation of ORIENTATIONS) orders[orientation] = both;
  } else if (isObject(source.shots)) {
    unknownKeys(source.shots, ORIENTATIONS, 'trailer.shots', errors);
    for (const orientation of ORIENTATIONS) {
      if (own(source.shots, orientation)) orders[orientation] = { value: source.shots[orientation], path: `trailer.shots.${orientation}` };
    }
  }
  for (const { value, path } of new Set(Object.values(orders))) {
    if (!Array.isArray(value) || value.length === 0) { errors.push(`${path}: non-empty list of shots`); continue; }
    value.forEach((entry, index) => {
      const at = `${path}[${index}]`;
      const id = isObject(entry) ? entry.id : entry;
      if (!shotIds.has(id)) { errors.push(`${at}: unknown shot "${id}"; allowed: ${[...shotIds].join(', ')}`); return; }
      if (isObject(entry)) {
        unknownKeys(entry, ['id', 'label', 'summary', 'seconds', 'level'], at, errors);
        checkShotSettings(entry, levelIds, at, errors);
      }
    });
  }
  const overrides = source.overrides === undefined ? {} : source.overrides;
  if (!isObject(overrides)) errors.push('trailer.overrides: must be an object');
  else {
    for (const [id, override] of Object.entries(overrides)) {
      const at = `trailer.overrides.${id}`;
      if (!shots.has(id)) errors.push(`${at}: unknown shot; allowed: ${[...shotIds].join(', ')}`);
      if (!isObject(override)) { errors.push(`${at}: must be an object`); continue; }
      unknownKeys(override, ['seconds', 'level'], at, errors);
      checkShotSettings(override, levelIds, at, errors);
    }
  }
  const resolvedShots = Object.fromEntries(ORIENTATIONS.map(orientation => [orientation,
    list(orders[orientation] ? orders[orientation].value : manifest.trailer.default[orientation])
      .filter(entry => shotIds.has(isObject(entry) ? entry.id : entry))
      .map(entry => {
        const id = isObject(entry) ? entry.id : entry;
        return {
          ...(adoptsRevision(manifest) ? { level: null } : {}), ...shots.get(id), ...(isObject(overrides) && own(overrides, id) && isObject(overrides[id]) ? overrides[id] : {}),
          ...(isObject(entry) && entry.seconds !== undefined ? { seconds: entry.seconds } : {}),
          ...(isObject(entry) && entry.level !== undefined ? { level: entry.level } : {}),
        };
      }),
  ]));
  return { seed, shots: resolvedShots, seconds };
}

/**
 * Kit 2.1.2: a trailer films the game's own levels. A shot whose level this game does not play moves to one the
 * game picks, in play order, preferring a level no other shot films; every shot of one authored level moves to the
 * same level, so a one-level cut stays continuous. When the game picks no authored level (generated levels or
 * content only) the level becomes null: the director films the first level of the game it can verify.
 * Each move is a warning, never an error, so a resolved config whose levels changed still films.
 */
export function fitTrailerShots(trailer, levels, warnings = []) {
  // A config without a levels section (older or hand-written) is left as it is: there is nothing to fit to.
  if (!isObject(trailer) || !isObject(trailer.shots) || !isObject(levels)) return trailer;
  const playing = list(levels?.pick);
  const all = ORIENTATIONS.flatMap(orientation => list(trailer.shots[orientation]));
  const used = new Set(all.map(shot => shot.level).filter(id => playing.includes(id)));
  const moved = new Map();
  for (const shot of all) {
    if (shot.level === null || playing.includes(shot.level) || moved.has(shot.level)) continue;
    const target = playing.find(id => !used.has(id)) ?? playing[0] ?? null;
    if (target !== null) used.add(target);
    moved.set(shot.level, target);
  }
  if (moved.size === 0) return trailer;
  warnings.push(`trailer: shots move to this game's own levels (${[...moved].map(([from, to]) => `"${from}" to ${to === null ? 'the first level the director can verify' : `"${to}"`}`).join(', ')})`);
  return { ...trailer, shots: Object.fromEntries(ORIENTATIONS.map(orientation => [orientation,
    list(trailer.shots[orientation]).map(shot => (moved.has(shot.level) ? { ...shot, level: moved.get(shot.level) } : shot))])) };
}

const validSeed = seed => Number.isInteger(seed) && seed >= 0 && seed <= MAX_SEED;

/** Seed for a zero-based generated level in an adopting template. */
export const levelSeed = (seed, index) => (seed + index) % (MAX_SEED + 1);

function choice(value, allowed, fallback, path, errors) {
  if (value === undefined) return fallback;
  if (!allowed.includes(value)) errors.push(`${path}: must be one of: ${allowed.join(', ')}`);
  return value;
}

/**
 * Resolves a game config against a valid manifest: defaults, then the profile, then explicit values.
 * Returns { errors, warnings, resolved }. `resolved` is complete: every feature, param and palette slot has a value.
 * Image paths are kept as given; runGenerate checks the files and rewrites them.
 */
export function resolveConfig(manifest, config = {}, { seed: seedOverride } = {}) {
  const errors = [];
  const warnings = [];
  if (!isObject(config)) return { errors: ['config: must be an object'], warnings, resolved: null };
  // `protocol` and null values are what a resolved game.config.json holds: it is accepted back as a config.
  const adopter = adoptsRevision(manifest);
  const extra = adopter ? ['seed', ...(manifest.modes ? ['mode'] : []), ...(manifest.fidelity ? ['fidelity'] : [])] : [];
  unknownKeys(config, ['protocol', 'template', 'game', 'profile', 'features', 'params', 'levels', 'skin', 'content', 'trailer', ...extra], 'config', errors);
  if (config.protocol !== undefined && config.protocol !== PROTOCOL) errors.push(`protocol: must be "${PROTOCOL}"`);
  if (config.template !== undefined && config.template !== manifest.id) errors.push(`template: this is "${manifest.id}", the config asks for "${config.template}"`);

  const game = {};
  if (config.game !== undefined) {
    if (!isObject(config.game)) errors.push('game: must be an object');
    else {
      unknownKeys(config.game, ['name', 'title', 'description'], 'game', errors);
      if (config.game.name !== undefined && !(typeof config.game.name === 'string' && GAME_NAME.test(config.game.name))) errors.push(`game.name: must match ${GAME_NAME}`);
      if (config.game.title !== undefined && !isText(config.game.title, 60)) errors.push('game.title: text of at most 60 characters');
      if (config.game.description !== undefined && !isText(config.game.description, 3000)) errors.push('game.description: text of at most 3000 characters');
      Object.assign(game, config.game);
    }
  }

  let profile = null;
  if (config.profile !== undefined && config.profile !== null) {
    profile = list(manifest.profiles).find(item => item.id === config.profile) ?? null;
    if (!profile) errors.push(`profile: unknown "${config.profile}"; allowed: ${list(manifest.profiles).map(item => item.id).join(', ') || 'none'}`);
  }

  const modes = adopter && manifest.modes;
  const profileMode = profile?.mode === undefined ? modes?.default : profile.mode;
  const modeId = modes ? choice(config.mode === undefined ? profileMode : config.mode,
    modes.items.map(item => item.id), modes.default, 'mode', errors) : undefined;
  const mode = modes?.items?.find(item => item.id === modeId);
  const generator = modes ? mode?.generator : manifest.levels.generator;
  const profileLevels = modes && profileMode !== modeId ? undefined : profile?.levels;
  const fidelity = adopter && manifest.fidelity
    ? choice(config.fidelity, manifest.fidelity.levels, manifest.fidelity.default, 'fidelity', errors) : undefined;
  if (adopter && config.seed !== undefined && !validSeed(config.seed)) errors.push(`seed: integer from 0 to ${MAX_SEED}`);
  const features = Object.fromEntries(manifest.features.map(feature => [feature.id, feature.default]));
  const stated = new Set();
  for (const [path, layer] of [['profile.features', profile?.features], ['features', config.features]]) {
    if (layer === undefined) continue;
    if (!isObject(layer)) { errors.push(`${path}: must be an object`); continue; }
    for (const [id, value] of Object.entries(layer)) {
      if (!own(features, id)) errors.push(`${path}.${id}: unknown; allowed: ${Object.keys(features).join(', ') || 'none'}`);
      else if (typeof value !== 'boolean') errors.push(`${path}.${id}: must be true or false`);
      else { features[id] = value; stated.add(id); }
    }
  }
  // A feature that is on only by its manifest default follows a requirement that was switched off, with a warning,
  // so `{"features": {"pursuer": false}}` alone builds. Asking for it by name (profile or config) stays an error.
  for (let changed = true; changed;) {
    changed = false;
    for (const feature of manifest.features) {
      if (!features[feature.id] || stated.has(feature.id)) continue;
      const missing = list(feature.requires).find(id => own(features, id) && !features[id]);
      if (missing === undefined) continue;
      features[feature.id] = false;
      changed = true;
      warnings.push(`features.${feature.id}: off because it requires "${missing}", which is off`);
    }
  }
  errors.push(...featureProblems(manifest, features));

  const controls = manifest.params ?? [];
  const params = applyControls(controls, [profile?.params, config.params], 'params', errors);
  for (const control of controls) {
    const given = isObject(config.params) && own(config.params, control.id) && config.params[control.id] !== control.default;
    if (control.feature && !features[control.feature] && given) {
      warnings.push(`params.${control.id}: ignored because feature "${control.feature}" is off`);
    }
  }

  // A config gives `content` or `levels`, not both: content carries its own decks or stories, in its own order.
  const ownContent = config.content !== undefined && config.content !== null;
  const emptyLevels = adopter
    ? isObject(config.levels) && Object.keys(config.levels).every(key => ['pick', 'generate'].includes(key))
      && (config.levels.pick === undefined || (Array.isArray(config.levels.pick) && config.levels.pick.length === 0))
      && (config.levels.generate === undefined || config.levels.generate === null)
    : isObject(config.levels) && list(config.levels.pick).length === 0 && (config.levels.generate ?? null) === null;
  if (ownContent && config.levels !== undefined && !emptyLevels) errors.push('levels: cannot be given together with "content"; content plays its own entries in its own order');
  let levels = { pick: [], generate: null };
  let seed;
  let needsSeed = false;
  if (!ownContent) {
    const needs = new Map(manifest.levels.authored.map(level => [level.id, list(level.requires).filter(id => features[id] === false)]));
    const explicit = adopter && config.levels !== undefined ? config.levels : config.levels ?? profileLevels;
    const generatedDefault = adopter && generator && (mode || manifest.levels.default.length === 0);
    if (explicit !== undefined) {
      levels = resolveLevels(manifest, explicit, 'levels', errors, mode,
        adopter && config.levels !== undefined ? profileLevels?.generate : undefined);
      for (const id of levels?.pick ?? []) {
        for (const feature of needs.get(id) ?? []) errors.push(`levels.pick: level "${id}" needs feature "${feature}" to be on`);
      }
    } else if (generatedDefault) {
      levels = resolveLevels(manifest, { generate: {} }, 'levels', errors, mode);
    } else {
      // Defaults adapt: a default level whose feature is off is left out, and the config stays valid.
      const defaults = mode ? manifest.levels.default.filter(id => manifest.levels.authored.some(level => level.id === id && level.mode === mode.id))
        : manifest.levels.default;
      const pick = defaults.filter(id => needs.get(id).length === 0);
      for (const id of defaults) {
        if (!pick.includes(id)) warnings.push(`levels: default level "${id}" left out because feature "${needs.get(id)[0]}" is off`);
      }
      if (pick.length === 0) errors.push('levels: every default level needs a feature that is off; give "levels.pick" or "levels.generate"');
      levels = { pick, generate: null };
    }
    if (levels?.generate) {
      if (adopter) {
        const alias = config.levels?.generate?.seed;
        if (seedOverride === undefined && config.seed !== undefined && alias !== undefined && alias !== config.seed) {
          errors.push('levels.generate.seed: conflicts with seed');
        }
        needsSeed = seedOverride === undefined && config.seed === undefined && alias === undefined;
        seed = seedOverride ?? config.seed ?? alias ?? 0;
        if (seedOverride !== undefined && !validSeed(seedOverride)) errors.push(`seed: integer from 0 to ${MAX_SEED}`);
      }
      for (const feature of list(generator?.requires)) {
        if (!features[feature]) errors.push(`levels.generate: the generator needs feature "${feature}" to be on`);
      }
    }
  } else if (profile?.levels) warnings.push('levels: the profile\'s levels are ignored because the config gives "content"');

  const skin = { palette: {}, style: manifest.skin.styles?.default ?? null, images: {} };
  const slotDefaults = Object.fromEntries(manifest.skin.palette.map(slot => [slot.id, slot.default]));
  if (adopter) skin.paletteId = manifest.skin.palettes.default;
  else Object.assign(skin.palette, slotDefaults);
  for (const slot of manifest.skin.images) skin.images[slot.id] = null;
  if (config.skin !== undefined) {
    if (!isObject(config.skin)) errors.push('skin: must be an object');
    else {
      unknownKeys(config.skin, ['palette', 'style', 'images', ...(adopter ? ['paletteId', 'effectivePalette'] : [])], 'skin', errors);
      for (const key of ['palette', 'images']) {
        if (config.skin[key] !== undefined && !isObject(config.skin[key])) errors.push(`skin.${key}: must be an object`);
      }
      for (const [id, value] of Object.entries(isObject(config.skin.palette) ? config.skin.palette : {})) {
        if (!own(slotDefaults, id)) errors.push(`skin.palette.${id}: unknown; allowed: ${Object.keys(slotDefaults).join(', ')}`);
        else if (typeof value !== 'string' || !COLOR.test(value)) errors.push(`skin.palette.${id}: must be a colour like #1a2b3c`);
        else skin.palette[id] = value;
      }
      if (adopter) {
        skin.style = choice(config.skin.style, manifest.skin.styles.items.map(item => item.id), skin.style, 'skin.style', errors);
        skin.paletteId = choice(config.skin.paletteId, manifest.skin.palettes.items.map(item => item.id), skin.paletteId, 'skin.paletteId', errors);
        if (config.skin.effectivePalette !== undefined) {
          checkColors(config.skin.effectivePalette, new Set(Object.keys(slotDefaults)), 'skin.effectivePalette', errors, true);
        }
      } else if (config.skin.style !== undefined && config.skin.style !== null) {
        if (!manifest.skin.styles) errors.push('skin.style: this template has no styles');
        else if (!manifest.skin.styles.options.includes(config.skin.style)) errors.push(`skin.style: must be one of: ${manifest.skin.styles.options.join(', ')}`);
        else skin.style = config.skin.style;
      }
      for (const [id, value] of Object.entries(isObject(config.skin.images) ? config.skin.images : {})) {
        if (!own(skin.images, id)) errors.push(`skin.images.${id}: unknown; allowed: ${Object.keys(skin.images).join(', ')}`);
        else if (value === null) continue;
        else if (typeof value !== 'string' || value.length === 0) errors.push(`skin.images.${id}: must be a file path`);
        else if (!IMAGE_EXTENSIONS.has(extname(value).toLowerCase())) errors.push(`skin.images.${id}: must be one of ${[...IMAGE_EXTENSIONS].join(', ')}`);
        else skin.images[id] = value;
      }
    }
  }

  if (adopter) {
    const palette = manifest.skin.palettes.items.find(item => item.id === skin.paletteId);
    skin.effectivePalette = { ...slotDefaults, ...palette?.colors, ...skin.palette };
  }

  let content = null;
  if (ownContent) {
    if (!manifest.content) errors.push('content: this template takes no content');
    else if (!isObject(config.content)) errors.push('content: must be an object');
    else content = config.content;
  }

  let trailer = resolveTrailer(manifest, config.trailer, errors);
  if (trailer && levels) trailer = fitTrailerShots(trailer, levels, warnings);
  const resolved = { protocol: PROTOCOL, template: manifest.id, game, profile: profile?.id ?? null, features, params, levels, skin, content,
    ...(mode ? { mode: mode.id } : {}), ...(seed !== undefined ? { seed } : {}),
    ...(fidelity !== undefined ? { fidelity } : {}), ...(manifest.trailer ? { trailer } : {}),
  };
  return { errors, warnings, resolved: errors.length === 0 ? resolved : null, ...(adopter ? { needsSeed } : {}) };
}

function controlSchema(control, adopter) {
  const base = { description: control.label, default: control.default };
  switch (control.type) {
    case 'number': return { ...base, type: 'number', minimum: control.min, maximum: control.max,
      ...(adopter && control.step && Number.isInteger(control.min / control.step) ? { multipleOf: control.step } : {}),
      ...(control.step ? { description: `${control.label} (in steps of ${control.step} from ${control.min})` } : {}) };
    case 'boolean': return { ...base, type: 'boolean' };
    case 'color': return { ...base, type: 'string', pattern: COLOR.source };
    case 'select': return { ...base, enum: control.options };
    default: return { ...base, type: 'string', maxLength: control.maxLength ?? 80 };
  }
}

const closed = properties => ({ type: 'object', additionalProperties: false, properties });

const controlObjectSchema = (items, adopter) => closed(Object.fromEntries(items.map(control => [control.id, controlSchema(control, adopter)])));
const seedSchema = { type: 'integer', minimum: 0, maximum: MAX_SEED };
const nullable = schema => ({ anyOf: [schema, { type: 'null' }] });

function adopterLevelSchema(manifest, mode) {
  const ids = manifest.levels.authored.filter(level => !mode || level.mode === mode.id).map(level => level.id);
  const generator = mode ? mode.generator : manifest.levels.generator;
  return closed({
    pick: { type: 'array', uniqueItems: true, items: ids.length ? { enum: ids } : false },
    generate: generator ? nullable(closed({
      seed: { ...seedSchema, description: 'Input alias for the top-level seed.' },
      count: { type: 'integer', minimum: 1, maximum: generator.maxCount ?? 1, default: 1 },
      params: controlObjectSchema(generator.params ?? [], true),
    })) : { type: 'null' },
  });
}

// A profile selects a mode only in the absence of an explicit mode. Each branch closes its own
// generator controls and authored picks, including when a planner omits both selectors.
function modeCondition(manifest, mode) {
  const profiles = list(manifest.profiles).filter(profile => (profile.mode ?? manifest.modes.default) === mode.id).map(profile => profile.id);
  const branches = [{ required: ['mode'], properties: { mode: { const: mode.id } } }];
  const isDefault = mode.id === manifest.modes.default;
  if (isDefault) profiles.push(null);
  if (profiles.length) branches.push({
    not: { required: ['mode'] }, ...(isDefault ? {} : { required: ['profile'] }), properties: { profile: { enum: profiles } },
  });
  return { anyOf: branches };
}

function adopterSchema(manifest, schema) {
  const fields = schema.properties;
  fields.protocol = { const: PROTOCOL };
  fields.profile = { enum: [...list(manifest.profiles).map(profile => profile.id), null] };
  fields.seed = { ...seedSchema };
  if (manifest.fidelity) fields.fidelity = { enum: manifest.fidelity.levels, default: manifest.fidelity.default };
  const activeLevels = { anyOf: [
    { required: ['pick'], properties: { pick: { minItems: 1 } } },
    { required: ['generate'], properties: { generate: { type: 'object' } } },
  ] };
  fields.levels = manifest.modes ? { type: 'object' } : adopterLevelSchema(manifest);
  schema.allOf = [{
    if: { required: ['content'], properties: { content: { type: 'object' } } },
    then: { properties: { levels: closed({ pick: { type: 'array', maxItems: 0 }, generate: { type: 'null' } }) } },
    else: { properties: { levels: activeLevels } },
  }];
  if (manifest.modes) {
    fields.mode = { enum: manifest.modes.items.map(item => item.id), default: manifest.modes.default };
    for (const mode of manifest.modes.items) schema.allOf.push({
      if: modeCondition(manifest, mode), then: { properties: { levels: adopterLevelSchema(manifest, mode) } },
    });
  }
  const skin = fields.skin.properties;
  for (const key of ['styles', 'palettes']) {
    const group = manifest.skin[key];
    skin[key === 'styles' ? 'style' : 'paletteId'] = { enum: group.items.map(item => item.id), default: group.default };
  }
  skin.palette = closed(Object.fromEntries(manifest.skin.palette.map(slot => [slot.id, { type: 'string', pattern: COLOR.source, description: slot.label }])));
  skin.effectivePalette = { ...skin.palette, required: Object.keys(skin.palette.properties), readOnly: true,
    description: 'Saved colors. Recomputed from paletteId and explicit overrides on every build.' };
  for (const field of Object.values(skin.images.properties)) Object.assign(field, {
    type: ['string', 'null'], pattern: '\\.(?:[pP][nN][gG]|[jJ][pP][eE]?[gG]|[wW][eE][bB][pP]|[sS][vV][gG])$',
  });
  fields.content = manifest.content ? nullable(fields.content) : { type: 'null' };
  if (manifest.trailer) {
    const trailer = fields.trailer.properties;
    const shotIds = manifest.trailer.shots.map(shot => shot.id);
    const order = { type: 'array', minItems: 1, items: { anyOf: [{ enum: shotIds }, {
      ...closed({ id: { enum: shotIds }, label: { type: 'string' }, summary: { type: 'string' },
        seconds: { type: 'number', exclusiveMinimum: 0 }, level: { enum: [...manifest.levels.authored.map(item => item.id), null] } }),
      required: ['id'],
    }] } };
    trailer.shots = { anyOf: [order, closed({ landscape: order, portrait: order })] };
    trailer.seconds = nullable(trailer.seconds);
  }
  return schema;
}

/** JSON Schema of the game config this template accepts, for a planner's structured output. */
export function configSchemaFor(manifest) {
  const levelIds = manifest.levels.authored.map(level => level.id);
  const generator = manifest.levels.generator;
  const gated = manifest.levels.authored.filter(level => list(level.requires).length > 0)
    .map(level => `${level.id} needs ${level.requires.join(' and ')}`);
  const pickDescription = `Levels in play order${manifest.content ? '; do not give "levels" together with "content"' : ''}.`
    + (gated.length ? ` A level is only allowed when its features are on: ${gated.join('; ')}.` : '');
  const schema = {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: `${manifest.title}: game config`,
    description: manifest.summary,
    ...closed({
      template: { const: manifest.id },
      game: closed({
        name: { type: 'string', pattern: GAME_NAME.source },
        title: { type: 'string', maxLength: 60 },
        description: { type: 'string', maxLength: 3000 },
      }),
      ...(list(manifest.profiles).length ? { profile: { enum: manifest.profiles.map(profile => profile.id) } } : {}),
      features: closed(Object.fromEntries(manifest.features.map(feature => [feature.id, { type: 'boolean', description: feature.summary, default: feature.default }]))),
      params: controlObjectSchema(manifest.params ?? [], adoptsRevision(manifest)),
      levels: closed({
        pick: { type: 'array', minItems: 1, uniqueItems: true, items: { enum: levelIds }, description: pickDescription },
        ...(generator ? { generate: { ...closed({
          seed: { type: 'integer', minimum: 0, maximum: MAX_SEED },
          count: { type: 'integer', minimum: 1, maximum: generator.maxCount },
          params: controlObjectSchema(generator.params ?? []),
        }), required: ['seed', 'count'] } } : {}),
      }),
      skin: closed({
        palette: closed(Object.fromEntries(manifest.skin.palette.map(slot => [slot.id, { type: 'string', pattern: COLOR.source, description: slot.label, default: slot.default }]))),
        ...(manifest.skin.styles ? { style: { enum: manifest.skin.styles.options, default: manifest.skin.styles.default } } : {}),
        images: closed(Object.fromEntries(manifest.skin.images.map(slot => [slot.id, {
          type: 'string', description: `${slot.use} ${slot.width}x${slot.height}${slot.transparent ? ', transparent background' : ''}.`,
        }]))),
      }),
      ...(manifest.content ? { content: { type: 'object', description: `${manifest.content.summary} Replaces the authored set; do not give "levels" as well. Shape: ${manifest.content.schema}.` } } : {}),
      ...(manifest.trailer ? { trailer: closed({
        seed: { type: 'integer', minimum: 0, maximum: MAX_SEED, default: 1 },
        shots: { type: 'array', minItems: 1, items: { enum: manifest.trailer.shots.map(shot => shot.id) },
          description: 'Shot order for both orientations; omitted uses each orientation default. Repetition is allowed.' },
        seconds: { type: 'number', exclusiveMinimum: 0, description: 'Total duration override for each orientation, in seconds.' },
        overrides: closed(Object.fromEntries(manifest.trailer.shots.map(shot => [shot.id, {
          description: shot.summary,
          ...closed({
            seconds: { type: 'number', exclusiveMinimum: 0, default: shot.seconds },
            level: { enum: [...levelIds, null], default: adoptsRevision(manifest) ? shot.level ?? null : shot.level, description: adoptsRevision(manifest)
              ? 'Authored level id or null for the game’s own first level in play order. An absent authored id is fitted to the game.'
              : 'Authored level id. A level this game does not play moves to one it does; null films the first level the director can verify. Generated level ids are template-specific and are not supported here.' },
          }),
        }]))),
      }) } : {}),
    }),
  };
  return adoptsRevision(manifest) ? adopterSchema(manifest, schema) : schema;
}

/** Reads and validates template.json in `templateDir`. Throws ConfigError listing every problem. */
export async function loadManifest(templateDir) {
  const file = resolve(templateDir, 'template.json');
  let manifest;
  try { manifest = JSON.parse(await readFile(file, 'utf8')); }
  catch (error) { throw new ConfigError(`template.json: ${error.message}`); }
  const errors = validateManifest(manifest);
  for (const key of ['schema', 'default']) {
    if (errors.length === 0 && manifest.content && !existsSync(resolve(templateDir, manifest.content[key]))) {
      errors.push(`content.${key}: file "${manifest.content[key]}" not found`);
    }
  }
  if (errors.length > 0) {
    const error = new ConfigError(`template.json is not valid:\n${errors.map(line => `  ${line}`).join('\n')}`);
    if (isObject(manifest) && own(manifest, 'contractRevision')) error.contractRevision = manifest.contractRevision;
    if (hasFollowUpTools(manifest)) error.followUpTools = true;
    throw error;
  }
  return manifest;
}

async function bindImages(resolved, configDir, projectDir, warnings) {
  const target = resolve(projectDir, 'assets/skin');
  const slots = Object.keys(resolved.skin.images);
  const bound = {};
  const wanted = new Map();
  for (const slot of slots) {
    const given = resolved.skin.images[slot];
    bound[slot] = 'fallback';
    if (given === null) continue;
    const source = isAbsolute(given) ? given : resolve(configDir, given);
    if (!existsSync(source)) {
      warnings.push(`skin.images.${slot}: file "${given}" not found, using the fallback`);
      resolved.skin.images[slot] = null;
      continue;
    }
    wanted.set(slot, { source, name: `${slot}${extname(source).toLowerCase()}` });
  }
  // Copy first, then remove what an earlier run left: the source may be the bound file itself, when a project is
  // regenerated from its own game.config.json.
  for (const [slot, { source, name }] of wanted) {
    await mkdir(target, { recursive: true });
    if (resolve(target, name) !== source) await copyFile(source, resolve(target, name));
    resolved.skin.images[slot] = `assets/skin/${name}`;
    bound[slot] = 'bound';
  }
  if (existsSync(target)) {
    const keep = new Set([...wanted.values()].map(item => item.name));
    for (const name of await readdir(target)) {
      if (!keep.has(name) && slots.includes(name.slice(0, name.length - extname(name).length))) await rm(resolve(target, name));
    }
  }
  return bound;
}

/**
 * For data-driven templates, inside `apply`: binds the images that `content` names. `entries` is a list of
 * `{ name, path }`: `name` is the file name to use (an id from the content), `path` is what the content wrote,
 * relative to the config file. Files land in `assets/content/<name>.<ext>` and an earlier run leaves nothing
 * behind. The new set is copied aside before the old folder is removed, because a source may be a file of the old
 * folder: a project regenerated in place from its own game.config.json names `assets/content/...` as its sources.
 * Returns { [name]: project path, or null when the file is missing }.
 * A missing file adds a warning, as for skin images. A name or extension that is not allowed throws ConfigError.
 */
export async function bindContentImages(entries, { configDir, projectDir, warnings }) {
  const target = resolve(projectDir, 'assets/content');
  const problems = [];
  const seen = new Set();
  for (const { name, path } of entries) {
    if (typeof name !== 'string' || !ID.test(name)) problems.push(`content image "${name}": the name must match ${ID}`);
    else if (seen.has(name)) problems.push(`content image "${name}": used twice`);
    else if (typeof path !== 'string' || !IMAGE_EXTENSIONS.has(extname(path).toLowerCase())) problems.push(`content image "${name}": the file must be one of ${[...IMAGE_EXTENSIONS].join(', ')}`);
    seen.add(name);
  }
  if (problems.length > 0) throw new ConfigError(problems.join('\n'));
  const staging = resolve(projectDir, 'assets/.content-binding');
  await rm(staging, { recursive: true, force: true });
  const bound = {};
  for (const { name, path } of entries) {
    const source = isAbsolute(path) ? path : resolve(configDir, path);
    bound[name] = null;
    if (!existsSync(source)) { warnings.push(`content image "${name}": file "${path}" not found, using the fallback`); continue; }
    await mkdir(staging, { recursive: true });
    const file = `${name}${extname(source).toLowerCase()}`;
    await copyFile(source, resolve(staging, file));
    bound[name] = `assets/content/${file}`;
  }
  await rm(target, { recursive: true, force: true });
  if (existsSync(staging)) await rename(staging, target);
  return bound;
}

async function copyProject(source, target, { includeDist = false, verbatimSymlinks = false } = {}) {
  await cp(source, target, {
    recursive: true, verbatimSymlinks,
    filter: path => !relative(source, path).split(sep).some(part => COPY_SKIP.has(part) && !(includeDist && part === 'dist')),
  });
}

const stateFile = '.playdrop-generated.json';
const sha256 = data => createHash('sha256').update(data).digest('hex');
// worker/template-script.ts (verifyTemplateScriptCatalogue, templateScriptGameEntry and fitPlanArtToListing),
// upload.ts (assigned version), and game-source-git/src/repository.ts (updateCatalogueListing on restore).
// With no source, strip worker fields for comparison. With a source, restore its values AND deletions.
function copyFields(to, from, keys) {
  for (const key of keys) {
    if (own(from, key)) to[key] = from[key];
    else delete to[key];
  }
}
function copyGroup(to, from, group, keys) {
  const values = to[group] ?? {};
  copyFields(values, from[group] ?? {}, keys);
  if (Object.keys(values).length || from[group]) to[group] = values;
  else delete to[group];
}
function workerCatalogueFields(app, source = {}) {
  copyFields(app, source, ['name', 'version', 'type', 'displayName', 'subtitle', 'description', 'username',
    'sourceRepository', 'releaseNotes', 'primarySurface', 'sourceLocale', 'listingLocalizations',
    'controls', 'makingOf', 'searchTitle', 'searchDescription', 'inspirationPrompt']);
  copyGroup(app, source, 'listing', ['icon', 'heroLandscape', 'heroPortrait', 'socialLandscape',
    'screenshotsPortrait', 'screenshotsLandscape', 'videosPortrait', 'videosLandscape']);
  if (app.tweaks?.removed === true && !source.tweaks) delete app.tweaks;
  else if (isObject(app.tweaks)) copyFields(app.tweaks, source.tweaks ?? {}, ['basedOn']);
}

// playdrop-cli/src/apps/serverSdk.ts installs exactly these six dependencies for server games.
function workerPackageFields(pkg, source = {}) {
  for (const group of ['dependencies', 'devDependencies']) copyGroup(pkg, source, group,
    ['@colyseus/core', '@colyseus/schema', '@playdrop/server', 'colyseus', 'mongodb', 'typescript']);
}

const readJson = async (dir, name) => JSON.parse(await readFile(resolve(dir, name), 'utf8'));
const readCatalogue = dir => readJson(dir, 'catalogue.json');
function metadataHash(name, data) {
  if (name === 'package.json') workerPackageFields(data);
  else if (data.apps?.length === 1) workerCatalogueFields(data.apps[0]);
  return sha256(JSON.stringify(data, (_, value) => isObject(value)
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value));
}
async function fileHash(dir, name) {
  if (name === 'catalogue.json' || name === 'package.json') return metadataHash(name, await readJson(dir, name));
  return sha256(await readFile(resolve(dir, name)));
}

async function saveState(dir, state) {
  const body = JSON.stringify(state);
  await writeFile(resolve(dir, stateFile), JSON.stringify({ ...state, checksum: sha256(body) }, null, 2) + '\n');
}

async function readState(dir) {
  try {
    const bytes = await readFile(resolve(dir, stateFile), 'utf8');
    const { checksum, ...state } = JSON.parse(bytes);
    if (sha256(JSON.stringify(state)) === checksum && bytes === JSON.stringify({ ...state, checksum }, null, 2) + '\n'
      && isObject(state.files) && Array.isArray(state.removed)) return state;
  } catch { /* A game without its generation record cannot be safely updated. */ }
  throw new ConfigError(`${stateFile}: missing or edited generation record`);
}

// Same-byte rewrites matter too. Compare inode and nanosecond change time within this one staging tree.
async function stamps(dir) {
  const files = new Map();
  for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue;
    const path = resolve(entry.parentPath, entry.name), name = relative(dir, path);
    if (!entry.isFile()) throw new ConfigError(`${name}: cannot safely stage a link or special file`);
    const s = await lstat(path, { bigint: true });
    files.set(name, `${s.ino}:${s.ctimeNs}:${s.size}`);
  }
  return files;
}

async function checkOutputs(dir, state, names) {
  const edits = [];
  for (const name of names) {
    let hash;
    try { hash = await fileHash(dir, name); } catch (error) {
      // worker/game-source-git.ts restores editable source and materials, omitting the entire build directory.
      const root = name.split('/')[0];
      if (error.code === 'ENOENT' && ['dist', 'build', 'output', 'evidence'].includes(root) && !existsSync(resolve(dir, root))
        && existsSync(resolve(dir, '.playdrop/files.lock'))) continue;
      if (error.code !== 'ENOENT') hash = 'unreadable';
    }
    if (hash !== state.files[name]) edits.push(name);
  }
  if (edits.length) {
    const error = new ConfigError(`changed since generation: ${edits.sort().join(', ')}`);
    error.paths = edits;
    throw error;
  }
}

// upload.ts rebuilds after claiming the listing. Bundlers may hash the title or local dependency paths
// into chunk names. Reproduce that build from editable source only when the original hashes differ.
const buildOutput = name => /^(dist|build)\//.test(name);
async function deliveryBaseline(dir, state) {
  try {
    await checkOutputs(dir, state, Object.keys(state.files));
    return state;
  } catch (edit) {
    if (!edit.paths?.every(name => buildOutput(name) || name === 'catalogue.json')) throw edit;
    const catalogue = await readCatalogue(dir).catch(() => null);
    if (catalogue?.apps?.[0]?.type !== 'GAME') throw edit;
    delete catalogue.apps[0].prefetch;
    if (state.files['catalogue.json'] && metadataHash('catalogue.json', structuredClone(catalogue)) !== state.catalogueWithoutPrefetch) throw edit;
    const copy = await mkdtemp(resolve(tmpdir(), 'playdrop-delivery-'));
    try {
      await copyProject(dir, copy, { verbatimSymlinks: true });
      await rm(resolve(copy, 'build'), { recursive: true, force: true });
      await stamps(copy); // Apply the same link check as the guarded generator before running project code.
      if (existsSync(resolve(dir, 'node_modules'))) await cp(resolve(dir, 'node_modules'), resolve(copy, 'node_modules'),
        { recursive: true, verbatimSymlinks: true, mode: constants.COPYFILE_FICLONE });
      await writeFile(resolve(copy, 'catalogue.json'), JSON.stringify(catalogue));
      execFileSync('npm', ['run', 'build'], { cwd: copy, stdio: 'pipe' });
      const files = { ...state.files };
      for (const name of Object.keys(files)) if (buildOutput(name)) delete files[name];
      for (const folder of ['dist', 'build']) {
        if (!existsSync(resolve(copy, folder))) continue;
        for (const name of (await stamps(resolve(copy, folder))).keys()) {
          const path = folder + '/' + name;
          files[path] = await fileHash(copy, path);
        }
      }
      if (files['catalogue.json']) {
        const prefetch = (await readCatalogue(copy)).apps[0].prefetch;
        if (prefetch !== undefined) {
          catalogue.apps[0].prefetch = prefetch;
          files['catalogue.json'] = metadataHash('catalogue.json', catalogue);
        }
      }
      const baseline = { files };
      await checkOutputs(dir, baseline, new Set([...Object.keys(state.files), ...Object.keys(files)]));
      return baseline;
    } catch (error) { throw error.paths ? error : edit; }
    finally { await rm(copy, { recursive: true, force: true }); }
  }
}

// Keep previous outputs until the whole patch is installed, including the generation record.
async function publishPatch(staged, target, names, after) {
  const backup = await mkdtemp(resolve(staged, '.rollback-'));
  const installed = [];
  try {
    for (const name of names) {
      const dest = resolve(target, name), old = resolve(backup, name);
      if (existsSync(dest)) {
        await mkdir(dirname(old), { recursive: true });
        await copyFile(dest, old);
      }
      installed.push(name);
      if (name === stateFile || after.has(name)) {
        await mkdir(dirname(dest), { recursive: true });
        await copyFile(resolve(staged, name), dest);
      } else await rm(dest, { force: true });
    }
  } catch (error) {
    for (const name of installed.reverse()) {
      const old = resolve(backup, name), dest = resolve(target, name);
      if (existsSync(old)) await copyFile(old, dest);
      else await rm(dest, { force: true });
    }
    throw error;
  }
}

async function guardedBuild({ staged, target, build, state, baseline, enabling }) {
  const before = await stamps(staged);
  if (state && !isDeepStrictEqual(await readState(target), state)) throw new ConfigError(`${stateFile}: generation changed; retry`);
  // A template may retire generated levels as well as source. In staging only, mark absent paths with
  // unreadable self-links. A generator that discards/recreates those outputs proves it needs no old bytes.
  const missing = enabling ? state.removed.filter(name => !before.has(name)) : [];
  for (const name of missing) {
    const path = resolve(staged, name);
    await mkdir(dirname(path), { recursive: true });
    await symlink(basename(path), path);
  }
  let report, after;
  try {
    report = await build(staged);
    after = await stamps(staged); // A surviving marker is an unresolved input; no link can be published.
  } catch (error) {
    if (missing.length) throw new ConfigError(`${error.message}; inputs removed by generation: ${missing.join(', ')}`);
    throw error;
  }
  // template-script.ts fills listing art. syncAuthoritativeListing owns and replaces listing/ on restore.
  // Leave those files (including any later creator artwork) in place when publishing an apply.
  const touched = [...new Set([...before.keys(), ...after.keys()])].filter(name =>
    before.get(name) !== after.get(name) && !name.startsWith('listing/')).sort();
  for (const name of ['catalogue.json', 'package.json']) {
    if (!state || !before.has(name) || !touched.includes(name)) continue;
    if (!after.has(name)) throw new ConfigError(`${name}: rebuild would remove the game's metadata`);
    const current = await readJson(target, name), next = await readJson(staged, name);
    if (name === 'package.json') workerPackageFields(next, current);
    else if (current.apps?.length === 1) {
      if (next.apps?.length !== 1) throw new ConfigError('catalogue.json: rebuild would remove the game listing');
      workerCatalogueFields(next.apps[0], current.apps[0]);
    }
    await writeFile(resolve(staged, name), JSON.stringify(next, null, 2) + '\n');
  }
  const prior = state ?? (before.has(stateFile) ? await readState(staged) : { files: {}, removed: [] });
  const files = { ...prior.files };
  for (const name of touched) {
    if (after.has(name)) files[name] = await fileHash(staged, name);
    else delete files[name];
  }
  // The manifest has no feature-to-source map. A retired input might be code, level data or art.
  const retiredInputs = touched.filter(name => !after.has(name) && !Object.hasOwn(prior.files, name)
    && !/^(dist|assets\/(skin|content))\//.test(name));
  const removed = [...new Set([...prior.removed, ...retiredInputs])].filter(name => !after.has(name)).sort();
  const sorted = Object.fromEntries(Object.entries(files).filter(([name]) => after.has(name)).sort(([a], [b]) => a < b ? -1 : 1));
  const next = { files: sorted, removed };
  if (sorted['catalogue.json']) {
    const catalogue = await readCatalogue(staged);
    if (catalogue.apps?.length === 1) delete catalogue.apps[0].prefetch;
    next.catalogueWithoutPrefetch = metadataHash('catalogue.json', catalogue);
  }
  await saveState(staged, next);
  if (state) {
    // Check newly claimed outputs too, e.g. a creator's extra file under dist/ that the build would delete.
    await checkOutputs(target, baseline, touched);
    if (!isDeepStrictEqual(await readState(target), state)) throw new ConfigError(`${stateFile}: generation changed during rebuild`);
    // Source read by the build belongs to the creator. Publish only the files the build touched.
    await publishPatch(staged, target, [...touched, stateFile], after);
  }
  return report;
}

// apply can reject template-specific data after it has written files. Build adopters in a
// disposable editable tree, including the existing bindings that an in-place replay can read.
async function stageAdopter(source, target, build, guard) {
  let staged;
  if (guard) {
    // One generator can publish into this game at a time, including two workers applying the same saved config.
    staged = resolve(tmpdir(), 'playdrop-rebuild-' + sha256(target));
    try { await mkdir(staged); } catch (error) {
      if (error.code === 'EEXIST') throw new ConfigError(`another build holds ${staged}; retry after it finishes`);
      throw error;
    }
  } else staged = await mkdtemp(resolve(tmpdir(), 'playdrop-generate-'));
  try {
    if (existsSync(target)) await copyProject(target, staged, { includeDist: true, verbatimSymlinks: true });
    const original = await readdir(staged, { recursive: true, withFileTypes: true });
    if (target !== source) await copyProject(source, staged, { verbatimSymlinks: true });
    const report = guard ? await guardedBuild({ staged, target, build, ...guard }) : await build(staged);
    if (!guard?.state) await cp(staged, target, { recursive: true, verbatimSymlinks: true });
    // Publish removals too (for example, a prior bound image that is now a fallback).
    // Only remove entries actually copied into staging; ignored folders belong to the creator.
    const retired = original.map(entry => ({ entry, file: relative(staged, resolve(entry.parentPath, entry.name)) }))
      .filter(({ file }) => !existsSync(resolve(staged, file))).sort((a, b) => b.file.length - a.file.length);
    for (const { entry, file } of retired) {
      const destination = resolve(target, file);
      if (entry.isDirectory()) {
        if (existsSync(destination) && !(await readdir(destination)).length) await rmdir(destination);
      } else if (!guard?.state) await rm(destination, { force: true });
    }
    return report;
  } finally { await rm(staged, { recursive: true, force: true }); }
}

// A copy (including git archive) receives a different directory, even when it carries
// both generated files. Use the published directory, never the disposable build tree.
async function directoryId(dir) {
  const { dev, ino } = await stat(dir, { bigint: true });
  return `${dev}:${ino}`;
}

async function writeProject({ manifest, resolved, warnings, projectDir, destination, source, configDir, apply, build, skipTrailer, link }) {
  const images = await bindImages(resolved, configDir, projectDir, warnings);
  await writeFile(resolve(projectDir, 'game.config.json'), `${JSON.stringify(resolved, null, 2)}\n`);
  const result = await apply({ manifest, config: resolved, projectDir, templateDir: source, configDir, warnings, build });
  if (result?.rankingNotice) warnings.push(result.rankingNotice);
  if (hasFollowUpTools(manifest)) await writeFile(resolve(projectDir, 'GAME-GUIDE.md'), gameGuide(manifest, resolved, result?.rankingNotice));
  const report = {
    protocol: PROTOCOL, kit: behaviorVersion(manifest), template: manifest.id,
    features: Object.keys(resolved.features).filter(id => resolved.features[id]),
    ...(result?.rankingNotice ? { rankingNotice: result.rankingNotice } : {}),
    levels: resolved.levels, images, warnings, entry: result?.entry ?? 'dist/index.html',
  };
  if (adoptsRevision(manifest)) {
    if (manifest.trailer) {
      await mkdir(destination, { recursive: true });
      report.generatedDirectoryId = await directoryId(destination);
      if (!FILM_ENABLED) report.trailer = { state: 'deferred', reason: FILM_PAUSED_REASON };
      else if (skipTrailer) report.trailer = { state: 'skipped', reason: skipTrailer };
      if (link !== undefined) report.trailerLink = link;
    }
    if (resolved.seed !== undefined) report.seed = resolved.seed;
    if (resolved.mode) {
      report.mode = resolved.mode;
      if (resolved.levels.generate) report.generator = manifest.modes.items.find(mode => mode.id === resolved.mode).generator.id;
    }
    report.style = resolved.skin.style;
    report.paletteId = resolved.skin.paletteId;
    if (resolved.fidelity) report.fidelity = resolved.fidelity;
  }
  await writeFile(resolve(projectDir, 'generate-report.json'), `${JSON.stringify(report, null, 2)}\n`);
  return report;
}

/**
 * The body of every template's generate.mjs:
 *   node generate.mjs [--config game.json] [--out <dir>] [--check] [--schema] [--no-build]
 * With the November revision, --seed N pins the map and --no-trailer requests the offline build.
 * With trailer shots, --link supplies the HTTPS play link. film(options) has the runTrailer result contract.
 * drawSeed() supplies one integer only for a real, unseeded, generated build.
 * `validate({ manifest, config, templateDir, configDir })` is optional. It runs before anything is written, and
 * under `--check`. It returns a list of "path: problem" strings (or throws ConfigError) for what only the template
 * can judge: a level that cannot be won with these features, content that breaks its schema.
 * `apply({ manifest, config, projectDir, templateDir, configDir, warnings, build })` is the template's own code. It
 * turns the resolved config into the game inside `projectDir` and returns `{ entry }`, the built page relative to
 * `projectDir`. Lines pushed to `warnings` reach the report.
 * Returns { ok, errors, warnings, projectDir, report }; sets process.exitCode to 2 on a config problem.
 */
export async function runGenerate({ templateDir, apply, validate, argv = process.argv.slice(2), log = console.log,
  drawSeed = () => randomInt(MAX_SEED + 1),
  film = async options => (await import('./trailer-kit.mjs')).runTrailer(options) }) {
  const generationStarted = performance.now();
  let controls;
  const fail = errors => {
    if (controls) errors = [...errors, 'accepted keys: ' + [...controls.keys()].join(', ')];
    for (const line of errors) log(`error: ${line}`);
    process.exitCode = 2;
    return { ok: false, errors, warnings: [], projectDir: null, report: null };
  };
  const options = {
    config: { type: 'string' }, out: { type: 'string' }, check: { type: 'boolean' },
    schema: { type: 'boolean' }, 'no-build': { type: 'boolean' },
  };
  let values, argumentError;
  try { ({ values } = parseArgs({ args: argv, options })); }
  catch (error) { argumentError = error; }

  let manifest;
  try { manifest = await loadManifest(templateDir); }
  catch (error) {
    // A supplied invalid marker always diagnoses the manifest, even beside an adopter flag.
    if (argumentError && !own(error, 'contractRevision') && !error.followUpTools) return fail([argumentError.message]);
    return fail(error.message.split('\n'));
  }
  const adopter = adoptsRevision(manifest);
  const followUpTools = hasFollowUpTools(manifest);
  if (followUpTools && argv.some(arg => arg === '--set' || arg.startsWith('--set='))) controls = settingControls(manifest);
  let seed;
  if (argumentError) {
    if (!adopter && !followUpTools) return fail([argumentError.message]);
    try {
      ({ values } = parseArgs({ args: argv, options: { ...options,
        ...(followUpTools ? { 'follow-up': { type: 'string' }, set: { type: 'string', multiple: true } } : {}),
        ...(adopter ? { seed: { type: 'string' }, 'no-trailer': { type: 'boolean' },
          ...(manifest.trailer ? { link: { type: 'string' }, film: { type: 'boolean' } } : {}) } : {}) } }));
      if (values.link !== undefined) checkTrailerLink(values.link);
    } catch (error) { return fail([error.message]); }
  }
  const applying = values['follow-up'] !== undefined || values.set !== undefined;
  // Some template entry points supply --config themselves to translate older inputs. Apply always reads the saved game.
  if (applying && Object.keys(values).some(key => !['follow-up', 'set', 'config'].includes(key)))
    return fail(['use --follow-up or --set in the made game, without build or output flags']);
  let patch, state, baseline, saved;
  const refuse = problems => fail([...problems, `requested config patch: ${JSON.stringify(patch)}`,
    'Keep your edits. Merge this patch and the affected outputs by hand, or restore the listed files and retry.']);
  if (values.seed !== undefined) {
    seed = Number(values.seed);
    if (!/^\d+$/.test(values.seed) || !validSeed(seed)) return fail([`seed: integer from 0 to ${MAX_SEED}`]);
  }
  if (values.schema) {
    const schema = configSchemaFor(manifest);
    if (manifest.content) {
      // A planner needs the content schema itself for structured output, not the path of a file.
      let content;
      try { content = JSON.parse(await readFile(resolve(templateDir, manifest.content.schema), 'utf8')); }
      catch (error) { return fail([`content.schema: ${error.message}`]); }
      const { $schema, $id, $defs, ...body } = content;
      // "#/$defs/..." references keep working when the definitions sit at the root of the printed schema.
      if ($defs) schema.$defs = { ...$defs, ...schema.$defs };
      if (adopter) {
        schema.properties.content.anyOf[0] = { ...body, description: schema.properties.content.anyOf[0].description };
      } else schema.properties.content = { ...body, description: schema.properties.content.description };
    }
    log(JSON.stringify(schema, null, 2));
    return { ok: true, errors: [], warnings: [], projectDir: null, report: null };
  }

  let config = {};
  let configDir = process.cwd();
  const source = resolve(templateDir);
  const projectDir = values.out ? resolve(values.out) : source;
  if ((adopter || followUpTools) && projectDir !== source) {
    const inside = relative(source, projectDir);
    if (inside !== '..' && !inside.startsWith(`..${sep}`) && !isAbsolute(inside)) return fail(['out: must be outside the template folder']);
  }
  let input = values.config;
  if (applying) {
    try { patch = requestedPatch(manifest, values, controls); } catch (error) { return fail([error.message]); }
    try {
      state = await readState(source);
      baseline = await deliveryBaseline(source, state);
    } catch (error) { return refuse([error.message]); }
    input = resolve(source, 'game.config.json');
  }
  if (adopter && input === undefined) {
    if (projectDir === source) {
      const saved = resolve(source, 'game.config.json');
      if (existsSync(saved)) input = saved;
    } else if (existsSync(projectDir)) {
      try {
        if ((await readdir(projectDir)).length) return fail(['out: destination is populated; supply --config to rebuild it']);
      } catch (error) { return fail([`out: ${error.message}`]); }
    }
  }
  if (input || (adopter && input !== undefined)) {
    const file = resolve(input);
    configDir = dirname(file);
    try { config = JSON.parse(await readFile(file, 'utf8')); }
    catch (error) { return fail([`config: ${error.message}`]); }
  }
  if (applying) { saved = config; config = patchConfig(saved, patch); }
  const { errors, warnings, resolved, needsSeed } = resolveConfig(manifest, config, { seed });
  if (errors.length > 0) return fail(errors);
  if (needsSeed && !values.check) {
    resolved.seed = drawSeed();
    if (!validSeed(resolved.seed)) return fail([`seed: draw must be an integer from 0 to ${MAX_SEED}`]);
  }
  if (validate) {
    let problems;
    try { problems = await validate({ manifest, config: resolved, templateDir: source, configDir }); }
    catch (error) {
      if (applying) return refuse([error.message]);
      if (!(error instanceof ConfigError)) throw error;
      problems = error.message.split('\n');
    }
    if (list(problems).length > 0) return applying ? refuse(problems) : fail(problems);
  }
  if (values['follow-up'] !== undefined && isDeepStrictEqual(saved, resolved))
    return refuse([`follow-up ${values['follow-up']}: no change to the saved game`]);
  if (values.check) {
    for (const line of warnings) log(`warning: ${line}`);
    log(`ok: config is valid for ${manifest.id}`);
    return { ok: true, errors: [], warnings, projectDir: null, report: null };
  }

  if (!adopter && !followUpTools && projectDir !== source) {
    const inside = relative(source, projectDir);
    if (inside === '' || (!inside.startsWith('..') && !isAbsolute(inside))) return fail(['out: must be outside the template folder']);
    await copyProject(source, projectDir);
  }

  const reportPath = resolve(projectDir, 'generate-report.json');
  let previous;
  if (adopter && manifest.trailer && existsSync(reportPath) && existsSync(resolve(projectDir, 'game.config.json'))) {
    try { previous = JSON.parse(await readFile(reportPath, 'utf8')); }
    catch (error) { return fail([`generate-report.json: ${error.message}`]); }
  }
  const rebuilding = previous?.generatedDirectoryId && previous.generatedDirectoryId === await directoryId(projectDir);
  const skipTrailer = values['no-build'] ? '--no-build' : values['no-trailer'] ? '--no-trailer'
    : rebuilding && !values.film ? 'rebuild' : null;
  const link = values.link ?? (rebuilding ? previous.trailerLink : undefined);
  const write = dir => writeProject({ manifest, resolved, warnings, projectDir: dir, destination: projectDir, source, configDir, apply,
    build: !values['no-build'], skipTrailer, link });
  let report;
  const guard = followUpTools && { state, baseline, enabling: applying && Object.keys(resolved.features).some(id => resolved.features[id] && !saved.features[id]) };
  try { report = adopter || guard ? await stageAdopter(source, projectDir, write, guard) : await write(projectDir); }
  catch (error) {
    if (applying) return refuse([error.message]);
    if (error instanceof ConfigError) return fail(error.message.split('\n'));
    throw error;
  }
  if (applying) {
    if (report.rankingNotice) log(report.rankingNotice);
    log(summarize(saved, resolved, patch).join(', ') || 'No settings changed.');
    return { ok: true, errors: [], warnings, projectDir, report };
  }
  for (const line of warnings) log(`warning: ${line}`);
  if (adopter && resolved.seed !== undefined) log(`seed: ${resolved.seed}`);
  log(`generated ${manifest.id} in ${projectDir} (${report.features.length} features on, entry ${report.entry})`);
  if (!skipTrailer && report.trailer?.state === 'deferred') log(`trailer: ${report.trailer.reason}`);
  if (adopter && manifest.trailer && FILM_ENABLED && !skipTrailer) {
    const filmStarted = performance.now();
    const worker = process.env.PLAYDROP_WORKER_CONTEXT === '1' || !!process.env.PLAYDROP_TASK_DIR;
    try {
      const filmArgs = link ? ['--link', link] : [];
      if (worker) {
        // The worker stops generate after 180 seconds, including the build.
        // Leave ten seconds for process-group cleanup and the delivery report.
        const remaining = 170 - (performance.now() - generationStarted) / 1000;
        if (remaining < 1) throw Object.assign(new Error('worker_generate_budget_exhausted'), { trailerState: 'skipped' });
        filmArgs.push('--max-seconds', String(remaining));
      }
      const result = await film({ templateDir: projectDir, argv: filmArgs,
        fromGeneration: true, dependencyDir: source, log });
      if (!result?.ok) throw new Error(result?.errors?.join(' ') || 'capture did not return a film');
      report.trailer = result.trailer ?? { state: 'filmed' };
    } catch (error) {
      const reason = String(error.message ?? error).replace(/\s+/g, ' ').trim();
      report.trailer = { state: error.trailerState === 'skipped' ? 'skipped' : 'failed', reason,
        seconds: (performance.now() - filmStarted) / 1000, filmed: [] };
      const delay = report.trailer.state === 'skipped' ? `skipped after ${Math.round(performance.now() - filmStarted)} ms: ` : '';
      log(`warning: trailer: ${delay}${reason}`);
    }
    await writeGenerateReport(projectDir, report);
  }
  return { ok: true, errors: [], warnings, projectDir, report };
}
