// Inspect a delivered kit movie, or rehearse the actual director with the standard preview hook.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { launchBrowser, serveDirectory, templateDir } from './v2-browser-support.mjs';
import { planTrailer, freezeStats } from '../trailer-kit.mjs';

const { values } = parseArgs({
  options: {
    project: { type: 'string' },
    config: { type: 'string' },
    seconds: { type: 'string' },
    orientation: { type: 'string' },
  },
});
const json = async (file) => JSON.parse(await readFile(file));
const readProject = (dir, name) => json(join(dir, name));
const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8' });
async function checkFilms(dir) {
  const report = await readProject(dir, 'trailer-report.json'),
    app = (await readProject(dir, 'catalogue.json')).apps[0];
  const config = await readProject(dir, 'game.config.json');
  assert.equal(report.kit, '2.3.0');
  assert.ok(Object.keys(report.videos).length);
  for (const [orientation, take] of Object.entries(report.videos)) {
    const video = join(dir, take.video);
    const probe = JSON.parse(run('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', video]));
    const picture = probe.streams.find((s) => s.codec_type === 'video'),
      audio = probe.streams.find((s) => s.codec_type === 'audio');
    assert.equal(picture.codec_name, 'h264');
    assert.ok(audio && Number(audio.duration) >= take.seconds - 0.1);
    assert.equal(picture.width, take.width);
    assert.equal(picture.height, take.height);
    assert.equal(take.frames, Number(picture.nb_frames));
    assert.ok(Math.abs(Number(picture.duration) - take.seconds) < 0.1);
    assert.ok(app.listing[orientation === 'portrait' ? 'videosPortrait' : 'videosLandscape'].includes(take.video));
    const stats = spawnSync(
      'ffmpeg',
      [
        '-hide_banner',
        '-nostats',
        '-i',
        video,
        '-vf',
        'freezedetect=n=-60dB:d=0.15',
        '-af',
        'volumedetect',
        '-f',
        'null',
        '-',
      ],
      { encoding: 'utf8' },
    );
    assert.equal(stats.status, 0);
    const meanDb = Number(stats.stderr.match(/mean_volume:\s*([-\d.]+) dB/)?.[1]);
    assert.ok(Number.isFinite(meanDb) && meanDb >= -50);
    const still = freezeStats(stats.stderr, take.seconds);
    assert.equal(report.audio, 'game' + (report.music ? '+music' : ''));
    // The native opening screen follows its UI skin. The kit closing plate uses hudPlate.
    if (config.game.title) {
      const plate = config.skin.effectivePalette.hudPlate.slice(1);
      const rgb = [0, 2, 4].map((n) => parseInt(plate.slice(n, n + 2), 16));
      for (const index of [take.frames - 1]) {
        const pixels = execFileSync('ffmpeg', [
          '-v',
          'error',
          '-i',
          video,
          '-vf',
          'select=eq(n\\,' + index + '),crop=iw*0.7:ih*0.45:0:ih*0.52,scale=160:80',
          '-frames:v',
          '1',
          '-f',
          'rawvideo',
          '-pix_fmt',
          'rgb24',
          'pipe:1',
        ]);
        let matching = 0;
        for (let i = 0; i < pixels.length; i += 3)
          if (rgb.every((v, c) => Math.abs(v - pixels[i + c]) < 12)) matching++;
        assert.ok(matching >= 35, 'title plate missing in decoded frame ' + index);
      }
    }
    console.log(
      `PASS ${orientation}: ${take.width}x${take.height}, ${take.frames} frames, ${take.seconds}s at ${take.fps} fps, game ${meanDb} dB, still ${still.stillSeconds}s, ${take.uniqueFrames} unique`,
    );
  }
}
const fixture = () => {
  const noop = () => () => {};
  window.playdrop = {
    init: async () => ({
      app: null,
      device: null,
      host: {
        phase: 'preview',
        isPaused: false,
        audioAllowed: false,
        ready() {},
        error(e) {
          throw Error(String(e));
        },
        setLoadingState() {},
        editorReady() {},
        reservedCorners: null,
        onReservedCornersChange: noop,
        onPhaseChange: noop,
        onPause: noop,
        onResume: noop,
        onAudioAllowedChange: noop,
      },
      me: { isLoggedIn: false, userId: null, appData: null, onAuthChange: noop },
    }),
  };
};
async function rehearse() {
  const work = await mkdtemp(join(tmpdir(), 'race-director-')),
    dir = join(work, 'game');
  let browser, server;
  try {
    execFileSync(
      process.execPath,
      ['generate.mjs', '--out', dir, '--no-trailer', ...(values.config ? ['--config', resolve(values.config)] : [])],
      { cwd: templateDir },
    );
    const config = await readProject(dir, 'game.config.json'),
      manifest = await readProject(dir, 'template.json');
    const track = await readProject(dir, 'assets/tracks/race-1.json');
    const app = (await readProject(dir, 'catalogue.json')).apps[0];
    const orientations = [
      ...(app.surfaceTargets.desktop || app.surfaceTargets.mobileLandscape ? ['landscape'] : []),
      ...(app.surfaceTargets.mobilePortrait ? ['portrait'] : []),
    ];
    if (values.orientation) assert.ok(orientations.includes(values.orientation));
    browser = await launchBrowser();
    server = await serveDirectory(join(dir, 'dist'), 26585);
    for (const orientation of values.orientation ? [values.orientation] : orientations) {
      const { films } = planTrailer({
        manifest,
        config,
        orientation,
        seconds: values.seconds ? Number(values.seconds) : null,
      });
      const film = films[orientation];
      const context = await browser.newContext({
        viewport: orientation === 'portrait' ? { width: 390, height: 844 } : { width: 1280, height: 720 },
      });
      try {
        const page = await context.newPage(),
          errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(fixture);
        await page.addInitScript((options) => {
          window.__trailerOptions = options;
        }, film.options);
        await page.goto(server.url + '?playdrop_channel=trailer-check');
        await page.waitForFunction(() => window.__listingCapture?.prepare);
        await page.evaluate((scene) => window.__listingCapture.prepare(scene), 'listing-' + orientation);
        const open = await page.evaluate(() => window.__listingCapture.inspect());
        assert.equal(open.fingerprint, track.fingerprint);
        assert.equal(open.grid, config.features.rivals ? config.params.grid : 1);
        if (open.beat === 'title')
          await page.getByRole('button', { name: 'Play', exact: true }).waitFor({ timeout: 1500 });
        assert.equal(await page.locator('#race-film-cards').getAttribute('data-card'), 'opening');
        await page.waitForFunction(() => window.__listingCapture.inspect().completed, null, {
          timeout: (film.seconds + 20) * 1000,
        });
        assert.equal(await page.locator('#race-film-cards').getAttribute('data-card'), 'closing');
        const end = await page.evaluate(() => window.__listingCapture.inspect());
        for (const { beat } of end.cuts) {
          if (beat !== 'corner') assert.ok(end.seen.includes(beat), 'unobserved film beat ' + beat);
        }
        if (end.cuts.at(-1)?.beat === 'podium') await page.locator('[data-screen="podium"]').waitFor();
        assert.deepEqual(errors, []);
        console.log(
          `PASS ${orientation}: ${film.options.shots.length} beats, seed ${track.seed}, grid ${open.grid}, seen ${end.seen.join(', ')}, closing card`,
        );
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser?.close();
    await server?.close();
    await rm(work, { recursive: true, force: true });
  }
}
if (values.project) await checkFilms(resolve(values.project));
else await rehearse();
