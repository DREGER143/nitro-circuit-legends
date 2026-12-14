import { publishedBoards, setRankedBoards } from './ranked-boards.mjs';
// Track producer seam: trackgen/index.ts exports generateTrack({ seed, index, environment, length, layout, carClass, elevation, time }).
// seed is the base game seed. The producer applies levelSeed(seed, index) once. Return one serializable track (or a Promise of it).
// The writer owns assets/tracks/race-1.json onward; the producer has no filesystem side effects.
import { boardSignature } from './src/seams/board-params.mjs';
import { createHash } from 'node:crypto';
import { runtimePrefetch } from './scripts/write-prefetch.mjs';
import { generateTrack, validateTrack } from './scripts/track-writer.bundle.mjs';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withPublicConfig } from './scripts/legacy-config.mjs';
import { levelSeed, runGenerate, writeGenerateReport } from './template-kit.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const readJson = async path => JSON.parse(await readFile(path, 'utf8'));
const writeJson = (path, data) => writeFile(path, JSON.stringify(data, null, 2) + '\n');

// The kit overlays source files on the staged destination. A new game must not inherit the
// template's seed-173 films, and a rebuild must keep the creator's own files at those paths.
const filmOutputs = orientation => [`listing/trailer-${orientation}.mp4`, `listing/trailer-${orientation}-contact-sheet.png`];
async function detachTemplateFilms(app, staged, destination) {
  const previousCatalogue = join(destination, 'catalogue.json');
  const previousListing = existsSync(previousCatalogue) ? (await readJson(previousCatalogue)).apps[0]?.listing : null;
  const listing = { ...app.listing };
  const files = ['trailer-report.json'];
  for (const [orientation, field] of [['landscape', 'videosLandscape'], ['portrait', 'videosPortrait']]) {
    const [video, sheet] = filmOutputs(orientation);
    if (!listing[field]?.includes(video)) continue;
    files.push(video, sheet);
    listing[field] = listing[field].filter(file => file !== video);
    if (!listing[field].length) delete listing[field];
  }
  Object.assign(listing, previousListing);
  if (Object.keys(listing).length) app.listing = listing;
  else delete app.listing;
  for (const name of files) {
    const previous = join(destination, name), target = join(staged, name);
    if (existsSync(previous)) await copyFile(previous, target);
    else await rm(target, { force: true });
  }
}

export function updateCatalogue(app, config, tracks, previousLeaderboards) {
  const { party, localParty, leaderboard } = config.features;
  const seats = [2, 3, 4].filter(n => n <= config.params.grid);
  app.types = ['solo', ...(party ? ['online'] : []), ...(party || localParty ? ['party'] : [])];
  if (party || localParty) app.party = { ...(party && { online: seats }), ...(localParty && { local: seats }) };
  else delete app.party;
  if (party) app.server = { entry: 'server/index.ts', rooms: ['game'] };
  else delete app.server;
  const active = leaderboard ? tracks.map((track, index) => ({
      key: 'race_' + createHash('sha256').update(boardSignature(track, config)).digest('hex').slice(0, 32),
      displayName: 'Race ' + (index + 1) + ' time', description: 'Fastest finish on this track.',
      scoreType: 'TIME_MS', sort: 'ASC', unitLabel: 'ms',
    })) : [];
  return setRankedBoards(app, active, previousLeaderboards);
}

export async function generate(argv = process.argv.slice(2), options = {}) {
  return withPublicConfig(root, argv, args => run(args, options));
}

async function run(argv, options) {
  let resolved;
  const outIndex = argv.findIndex(arg => arg === '--out' || arg.startsWith('--out='));
  const out = outIndex < 0 ? root : argv[outIndex] === '--out' ? argv[outIndex + 1] : argv[outIndex].slice(6);
  const external = !!out && resolve(out) !== root;
  let tracks;
  const result = await runGenerate({
    templateDir: root, argv,
    film: async options => (await import('./scripts/film.mjs')).film(options),
    ...options,
    async validate({ config }) {
      const { carClass, playerVehicle } = config.params;
      const { classes } = await readJson(join(root, 'src/cars/classes.json'));
      if (playerVehicle !== 'auto' && !Object.hasOwn(classes[carClass].variants, playerVehicle))
        return [`The ${carClass} class has no vehicle named "${playerVehicle}".`];
      const request = config.levels.generate;
      if (!request) return ['levels.generate: a race needs a generated track'];
      request.params.races = config.features.cup ? config.params.races : 1;
      resolved = config;

      try {
        if (config.seed == null) return []; // A seedless --check never draws a seed.
        const { environment, length, layout, carClass, elevation } = config.params;
        tracks = [];
        for (let index = 0; index < request.params.races; index++) {
          const track = generateTrack({ seed: config.seed, index, environment, length, layout, carClass, elevation, time: config.params.time });
          if (!track || track.format !== 'playdrop-track@1' || track.seed !== levelSeed(config.seed, index)) throw Error('track format or per-race seed mismatch');
          if (!config.features.boostPads) track.pads = [];
          if (!config.features.items) track.boxes = [];
          if (!config.features.hazards) track.hazards = [];
          // Check the same course that will be written to disk.
          const problems = validateTrack(track);
          if (problems.length) throw Error('race ' + (index + 1) + ' seed ' + track.seed + ': ' + problems.join(', '));
          tracks.push(track);
        }
      } catch (error) { return ['levels.generate: ' + error.message.replace(/\s+/g, ' ')]; }
      return [];
    },
    async apply({ config, projectDir, build }) {
      const dir = join(projectDir, 'assets/tracks');
      await mkdir(dir, { recursive: true });
      for (const name of await readdir(dir)) {
        if (/^race-\d+\.json$/.test(name)) await rm(join(dir, name));
      }
      for (const [index, track] of tracks.entries()) await writeJson(join(dir, 'race-' + (index + 1) + '.json'), track);
      // Bake against the generator's installed dependencies and the output game's editable skins.
      // A build always bakes. Without one (--no-build) in a checkout whose dependencies are not installed, the bake
      // the project already carries stays: it is the same bake unless the game's skins were edited.
      let tsImport;
      try { ({ tsImport } = await import('tsx/esm/api')); } catch (error) {
        if (build || error?.code !== 'ERR_MODULE_NOT_FOUND' || !existsSync(join(projectDir, 'assets/avatar/actors.bin'))) throw error;
      }
      if (tsImport) {
        const { bake } = await tsImport(new URL('./scripts/bake-avatars.ts', import.meta.url).href, import.meta.url);
        await writeFile(join(projectDir, 'assets/avatar/actors.bin'), await bake(projectDir));
      }
      const path = join(projectDir, 'catalogue.json'), catalogue = await readJson(path);
      if (external && existsSync(join(root, 'tests')) && existsSync(join(root, 'trailer-report.json'))) {
        await detachTemplateFilms(catalogue.apps[0], projectDir, resolve(out));
      }
      if (!external && !existsSync(join(root, 'tests'))) {
        // A fresh export also detached the template films. Leave any real creator films alone.
        for (const name of ['trailer-report.json', ...filmOutputs('landscape'), ...filmOutputs('portrait')]) {
          if (!existsSync(join(root, name))) await rm(join(projectDir, name), { force: true });
        }
      }
      const rankingNotice = updateCatalogue(catalogue.apps[0], config, tracks, await publishedBoards(root, argv));
      // Exported games have no maintainer suite. When a follow-up enables a feature, the kit
      // recreates removed inputs as temporary markers. Discard those markers in staging too.
      if (external || !existsSync(join(root, 'tests')))
        await rm(join(projectDir, 'tests'), { recursive: true, force: true });
      if (!existsSync(join(projectDir, 'tests'))) {
        const file = join(projectDir, 'package.json'), pkg = await readJson(file);
        if (pkg.playdrop?.maintainerScripts) {
          for (const name of pkg.playdrop.maintainerScripts) delete pkg.scripts[name];
          // The worker omits the maintainer suite. Check the courses and play the actual made game.
          pkg.scripts.test = 'node --import tsx scripts/check-content.ts';
          pkg.scripts['smoke:v2'] = 'node scripts/smoke-game.mjs';
          delete pkg.playdrop.maintainerScripts;
          await writeJson(file, pkg);
        }
      }
      if (build) {
        await writeJson(path, catalogue); // Bundle the destination's active boards.
        const { buildProject } = await import(pathToFileURL(join(projectDir, 'build.mjs')).href);
        await buildProject({ dependencyRoot: root });
      }
      const app = catalogue.apps[0];
      app.prefetch = await runtimePrefetch(projectDir, build, app.prefetch);
      await writeJson(path, catalogue);
      return { entry: 'dist/index.html', rankingNotice };
    },
  });
  if (result?.report) {
    if (argv.some(arg => /^--(?:set|follow-up)(?:=|$)/.test(arg)) && !resolved.features.cup && resolved.params.races > 1) {
      (options.log ?? console.log)(`Cup length saved for later (${resolved.params.races} tracks). This game runs one track until you turn on features.cup.`);
    }
    Object.assign(result.report, { carClass: resolved.params.carClass, environment: resolved.params.environment, elevation: resolved.params.elevation });
    await writeGenerateReport(result.projectDir, result.report);
  }
  return result;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await generate();
