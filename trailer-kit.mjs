import { captureEnvironment, withSnapshotDependencies } from './capture-preflight.mjs';
// PlayDrop gameplay trailer kit: standardize the existing CLI capture workflow, never record here.
import { spawn } from 'node:child_process';
import { readFile, writeFile, mkdir, mkdtemp, rm, cp, readdir, symlink, realpath, copyFile, rename, lstat, rmdir } from 'node:fs/promises';
import { existsSync, watch } from 'node:fs';
import { resolve, join, relative, sep, basename, isAbsolute } from 'node:path';
import { hostname } from 'node:os';
import { parseArgs } from 'node:util';
import { FILM_PAUSED_REASON, MAINTAINER_FILM_FLAG, filmRequested, adoptsRevision, behaviorVersion, checkTrailerLink, writeGenerateReport, loadManifest, resolveConfig, fitTrailerShots } from './template-kit.mjs';

/** Injectable command boundary for offline unit tests; production always delegates recording to PlayDrop. */
export function runCommand(file, args, { cwd, env = process.env, quiet = false, signal, onStdout } = {}) {
  return new Promise((accept, reject) => {
    signal?.throwIfAborted();
    // The capture CLI also launches encoders and preview servers. Give a bounded
    // command its own group so the deadline reaches its descendants as well.
    const grouped = !!signal && process.platform !== 'win32';
    const child = spawn(file, args, { cwd, env, detached: grouped, stdio: ['ignore', 'pipe', 'pipe'] });
    let escalation;
    const stop = how => {
      if (!child.pid) return;
      try { process.kill(grouped ? -child.pid : child.pid, how); }
      catch (error) { if (error.code !== 'ESRCH') throw error; }
    };
    const cancel = () => {
      stop('SIGTERM');
      escalation = setTimeout(() => stop('SIGKILL'), 500);
    };
    signal?.addEventListener('abort', cancel, { once: true });
    let stdout = '', stderr = '';
    child.stdout.on('data', chunk => { stdout += chunk; onStdout?.(stdout); if (!quiet) process.stdout.write(chunk); });
    child.stderr.on('data', chunk => { stderr += chunk; if (!quiet) process.stderr.write(chunk); });
    child.on('error', error => reject(new Error(`${file}: ${error.message}`)));
    child.on('close', (code, exitSignal) => {
      signal?.removeEventListener('abort', cancel);
      clearTimeout(escalation);
      if (signal?.aborted) {
        if (grouped) stop('SIGKILL');
        return reject(signal.reason);
      }
      const output = stdout + stderr;
      if (/No __listingCapture\.prepare hook|listing_capture_hook_missing/.test(output)) {
        reject(new Error('capture hook: window.__listingCapture.prepare is missing; add the template director'));
      } else if (code !== 0) {
        // Hosted preview prints its session URL before a failed audio preflight.
        const diagnostic = file === 'playdrop' ? output.replace(/(https?:\/\/[^\s?#]+)[?#]\S+/g, '$1') : output;
        const error = new Error(`${file} exited ${exitSignal ?? code}: ${diagnostic.trim()}`);
        if (file === 'playdrop') {
          error.captureLog = stdout;
          error.captureProblem = stderr;
        }
        reject(error);
      } else accept({ stdout, stderr });
    });
  });
}

function positive(value, name, max, minimum = 1) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < minimum || number > max) throw new Error(`${name}: must be between ${minimum} and ${max}`);
  return number;
}

export function trailerOptions(argv, { allowLink = true } = {}) {
  const { values } = parseArgs({ args: argv, options: Object.fromEntries(
    ['config', 'out', 'orientation', 'seconds', 'max-seconds', 'fps', 'size', 'music', ...(allowLink ? ['link'] : [])].map(name => [name, { type: 'string' }]),
  ) });
  if (values.link !== undefined) checkTrailerLink(values.link);
  const orientation = values.orientation ?? 'both';
  if (!['both', 'landscape', 'portrait'].includes(orientation)) throw new Error('orientation: must be landscape, portrait or both');
  const fps = positive(values.fps ?? 30, 'fps', 120);
  if (!Number.isInteger(fps)) throw new Error('fps: must be an integer');
  const seconds = values.seconds === undefined ? null : positive(values.seconds, 'seconds', 300);
  const maxSeconds = positive(values['max-seconds'] ?? 900, '--max-seconds', 2147483, 0.001);
  let size = null;
  if (values.size) {
    const parts = /^(\d+)x(\d+)$/.exec(values.size);
    if (!parts) throw new Error('size: use WIDTHxHEIGHT, for example 320x180 (portrait swaps the sides)');
    size = parts.slice(1).map(Number).sort((a, b) => b - a);
    if (size.some(n => n < 16 || n > 8192 || n % 2)) throw new Error('size: dimensions must be even integers from 16 to 8192');
  }
  return { ...values, orientation, fps, seconds, maxSeconds, size };
}

/** The sole recording path. Also usable to probe an existing built project without a v2 manifest. */
export async function captureProject({ projectDir, entry, orientation, seconds, fps, width, height, outputDir,
  surface = orientation === 'portrait' ? 'mobile-portrait' : 'desktop', audio = false, quiet = false, env = process.env, classifyRefusal = false, execute = runCommand }) {
  await mkdir(outputDir, { recursive: true });
  const args = ['project', 'capture', resolve(projectDir, entry), '--surface', surface, ...(audio ? ['--audio'] : []),
    '--duration', String(seconds), '--width', String(width), '--height', String(height), '--fps', String(fps),
    '--poster-at', String(Math.min(2, seconds / 2)), '--output-dir', resolve(outputDir)];
  let result, takeStarted = false;
  const recorderArtifact = name => typeof name === 'string' &&
    (name.endsWith('capture-reference.png') || name.endsWith('listing-raw.mp4'));
  // The CLI deletes reference pictures even after an error. Observe them while
  // the recorder runs, including native failures that occur before raw output.
  let watcher;
  if (classifyRefusal) {
    try {
      watcher = watch(outputDir, (_event, name) => { if (recorderArtifact(name)) takeStarted = true; });
      watcher.on('error', () => watcher.close());
    } catch { /* A filesystem without notifications can still supply the raw video. */ }
  }
  try { result = await execute('playdrop', args, { cwd: projectDir, quiet, env }); }
  catch (error) {
    if (!classifyRefusal) throw error;
    // Waiting for a browser or native lease does not start the take. Both engines
    // save a reference immediately before entering their recorder.
    const files = await readdir(outputDir);
    const recorded = takeStarted || files.some(recorderArtifact) || files.includes('capture-report.json') ||
      /\[listing\] Saved .* video to/.test(error.captureLog ?? '');
    const lines = (error.captureProblem || error.message).split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const help = lines.findIndex(line => /^(?:Use "playdrop help|Run |Install |Fix |Rerun |Check your |Set previewable:)/.test(line));
    const reason = (lines.slice(0, help < 0 ? undefined : help).findLast(line => !line.startsWith('[') && !/^at\s/.test(line)) ?? lines[0] ?? 'capture refused')
      .replace(/(https?:\/\/[^\s?#]+)[?#]\S+/g, '$1');
    throw Object.assign(new Error(reason), { trailerState: recorded ? 'failed' : 'skipped' });
  } finally { watcher?.close(); }
  if (/No __listingCapture\.prepare hook|listing_capture_hook_missing/.test((result.stdout ?? '') + (result.stderr ?? ''))) {
    throw new Error('capture hook: window.__listingCapture.prepare is missing; add the template director');
  }
  const report = JSON.parse(await readFile(join(outputDir, 'capture-report.json'), 'utf8'));
  const capture = report.captures?.find(item => item.surface === surface.toUpperCase().replace('-', '_'));
  if (!capture?.finalVideo?.path || capture.validation?.status !== 'passed' || report.binding?.pixelValidation !== 'passed') {
    throw new Error(`capture-report: no validated ${surface} video returned by playdrop project capture`);
  }
  const video = await realpath(resolve(outputDir, capture.finalVideo.path));
  const root = await realpath(outputDir);
  if (!video.startsWith(root + sep)) throw new Error('capture-report: video must be inside the requested output directory');
  return { video, report, capture, command: ['playdrop', ...args] };
}

/** Analyse the already encoded video, not browser frames. CLI validation is retained in the report too. */
export function frameStats(md5, signal, fps) {
  const hashes = md5.split('\n').filter(line => line.trim() && !line.startsWith('#')).map(line => line.split(',').at(-1).trim());
  if (!hashes.length) throw new Error('video: ffmpeg returned no decoded frames');
  let identical = 0, consecutive = 0, longest = 0;
  for (let i = 1; i < hashes.length; i++) {
    if (hashes[i] === hashes[i - 1]) { identical++; consecutive++; } else consecutive = 0;
    longest = Math.max(longest, consecutive);
  }
  const identicalShare = identical / Math.max(1, hashes.length - 1);
  if (longest >= Math.ceil(fps * 2) || identicalShare >= 0.95) throw new Error(`video: frozen film (${identical} identical adjacent frames, longest run ${longest})`);
  const records = signal.split(/frame:\s*\d+/).slice(1);
  if (records.length !== hashes.length) throw new Error('video: missing per-frame blank-image analysis');
  records.forEach((record, index) => {
    const values = Object.fromEntries([...record.matchAll(/lavfi\.signalstats\.(YMIN|YMAX|UMIN|UMAX|VMIN|VMAX)=(\d+)/g)].map(match => [match[1], Number(match[2])]));
    if (Object.keys(values).length !== 6) throw new Error(`video: incomplete blank-image analysis for frame ${index + 1}`);
    if (['Y', 'U', 'V'].every(c => values[`${c}MAX`] - values[`${c}MIN`] <= 2)) throw new Error(`video: blank frame ${index + 1} (uniform colour)`);
  });
  return { frames: hashes.length, identicalConsecutiveFrames: identical, identicalShare, longestIdenticalRun: longest,
    uniqueFrames: new Set(hashes).size };
}

/**
 * Stretches where nothing moves, from ffmpeg freezedetect. Frame hashes miss them: an encoder never writes the same
 * bytes twice for a still screen. A film fails on one still of two seconds or more, or when half of it stands still.
 */
export function freezeStats(output, seconds) {
  const stills = [];
  for (const match of output.matchAll(/lavfi\.freezedetect\.freeze_(start|end)=([\d.]+)/g)) {
    if (match[1] === 'start') stills.push({ start: Number(match[2]), end: seconds });
    else if (stills.length) stills.at(-1).end = Number(match[2]);
  }
  const lengths = stills.map(still => Math.max(0, still.end - still.start));
  const stillSeconds = lengths.reduce((sum, length) => sum + length, 0), longestStillSeconds = Math.max(0, ...lengths);
  if (longestStillSeconds >= 2 || stillSeconds >= seconds / 2) {
    throw new Error(`video: still film (nothing moves for ${stillSeconds.toFixed(1)} of ${seconds.toFixed(1)} s, longest still ${longestStillSeconds.toFixed(1)} s); the director must keep the game moving`);
  }
  return { stillSeconds, longestStillSeconds };
}

export async function probeVideo(video, execute, adopter) {
  const probe = JSON.parse((await execute('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', video], { quiet: true })).stdout);
  const stream = probe.streams?.find(item => item.codec_type === 'video');
  if (!stream) throw new Error('video: no video stream');
  const [num, den = '1'] = stream.avg_frame_rate.split('/');
  const fps = Number(num) / Number(den), containerSeconds = Number(probe.format.duration);
  // Sound can outlast the picture. Check both so a long track cannot pad a short film.
  const seconds = adopter ? Number(stream.duration) : containerSeconds;
  const audioStream = probe.streams.find(item => item.codec_type === 'audio');
  if (!(fps > 0 && seconds > 0)) throw new Error('video: invalid duration or frame rate');
  return { fps, seconds, ...(adopter ? { containerSeconds, audioSeconds: Number(audioStream?.duration) } : {}),
    width: stream.width, height: stream.height, codec: stream.codec_name, pixelFormat: stream.pix_fmt,
    colorRange: stream.color_range ?? 'unspecified', audio: audioStream ? 'sound' : 'silent' };
}

export async function inspectEncodedPictures(video, execute, adopter, scratchDir, sheet, samples, { fps, seconds }) {
  // Decode every frame once. Analyse a smaller image at the original frame rate.
  // Probe the encoded stream itself for delivery dimensions, codec and duration.
  const count = Math.ceil(seconds), columns = Math.min(6, count);
  const scale = adopter ? "scale=w='min(480,iw)':h='min(480,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2," : '';
  const auditFilter = samples ? `[0:v:0]scale=${samples.width}:${samples.height}:flags=area:out_range=full,format=gray[viewer];` : '';
  const filters = auditFilter + '[0:v:0]' + scale + 'split=3[hash][analysis][sheet];' +
    '[analysis]freezedetect=n=0.003:d=1,signalstats,metadata=mode=print:file=analysis.log[stats];' +
    `[sheet]fps=1,scale=240:-2,tile=${columns}x${Math.ceil(count/columns)}[tiles]`;
  const { stdout: md5 } = await execute('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...(samples ? ['-threads','4','-filter_complex_threads','3'] : []), '-i', video,
    '-filter_complex', filters, '-map', '[hash]', '-f', 'framemd5', '-', '-map', '[stats]', '-f', 'null', '-',
    ...(samples ? ['-map','[viewer]','-threads','1','-f','rawvideo',samples.path] : []),
    '-map', '[tiles]', '-frames:v', '1', sheet], { quiet: true, cwd: scratchDir });
  const metadata = await readFile(join(scratchDir, 'analysis.log'), 'utf8');
  return { ...frameStats(md5, metadata, fps), ...freezeStats(metadata, seconds) };
}

async function inspectVideo(video, execute, adopter, scratchDir, sheet, samples) {
  const stream = await probeVideo(video, execute, adopter);
  const pictures = await inspectEncodedPictures(video, execute, adopter, scratchDir, sheet, samples, stream);
  return { ...pictures, ...stream };
}

async function meanVolume(video, execute, { seconds, loop = false }) {
  if (!Number.isFinite(seconds) || seconds <= 0) throw new Error('audio: missing film duration');
  // MediaRecorder may leave timestamp gaps between cues. Count these and the quiet tail
  // in the mean over the film, even when they occupy no packets in the audio stream.
  const filter = `aresample=async=1:first_pts=0,apad,atrim=duration=${seconds},volumedetect`;
  const { stderr } = await execute('ffmpeg', ['-hide_banner', '-nostats', ...(loop ? ['-stream_loop', '-1'] : []),
    '-i', video, '-map', '0:a:0', '-af', filter, '-f', 'null', '-'], { quiet: true });
  const match = /mean_volume:\s*(-?(?:\d+(?:\.\d+)?|inf)) dB/i.exec(stderr);
  if (!match) throw new Error('audio: could not measure mean volume');
  return match[1].toLowerCase() === '-inf' ? -Infinity : Number(match[1]);
}

function requireAudible(db) {
  if (!Number.isFinite(db) || db < -50) throw new Error(`audio: mean volume ${db} dB is below -50 dB`);
  return db;
}

async function checkGameAudio(video, seconds, execute) {
  const { stdout } = await execute('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries',
    'stream=codec_type,duration', '-of', 'json', video], { quiet: true });
  const track = JSON.parse(stdout).streams?.find(stream => stream.codec_type === 'audio');
  if (!track) throw new Error('audio: missing captured game audio stream');
  if (!(Number(track.duration) >= seconds - 0.1)) throw new Error('audio: captured game track is too short for the requested film');
  return requireAudible(await meanVolume(video, execute, { seconds }));
}

// Touch controls are hidden, so both landscape surfaces share the desktop cut when available.
function captureTargets(app, orientation, explicit, adopter) {
  if (!adopter) {
    const choice = !explicit && app.surfaceTargets?.mobilePortrait === false ? 'landscape' : orientation;
    return (choice === 'both' ? ['landscape', 'portrait'] : [choice]).map(key => ({
      key, orientation: key, surface: key === 'portrait' ? 'mobile-portrait' : 'desktop',
    }));
  }
  const surfaces = app.surfaceTargets ?? {};
  const targets = [];
  if (surfaces.desktop || surfaces.mobileLandscape) targets.push({
    key: 'landscape', orientation: 'landscape', surface: surfaces.desktop ? 'desktop' : 'mobile-landscape',
  });
  if (surfaces.mobilePortrait) targets.push({ key: 'portrait', orientation: 'portrait', surface: 'mobile-portrait' });
  const selected = targets.filter(target => orientation === 'both' || target.orientation === orientation);
  if (!selected.length || (explicit && orientation === 'both' && new Set(selected.map(target => target.orientation)).size < 2)) {
    throw new Error(`orientation: ${orientation} is unavailable for this game's declared surfaces`);
  }
  return selected;
}

async function copyProject(from, to, signal) {
  await mkdir(to, { recursive: true });
  const skipped = ['node_modules', '.git', 'output'];
  // Copy individual children so an ignored output/ scratch directory may live inside the workspace safely.
  for (const entry of await readdir(from)) {
    if (skipped.includes(entry)) continue;
    await cp(join(from, entry), join(to, entry), { recursive: true,
      filter: path => {
        signal?.throwIfAborted();
        return !relative(from, path).split(sep).some(part => skipped.includes(part));
      } });
  }
}

// Prepare replacements on the destination volume. If a later attachment fails, restore the
// earlier files too. The game can keep reading its original entry throughout the transaction.
async function attachAdopterFilm(destination, listing, catalogue, report, key, runStarted) {
  const listingDir = join(destination, 'listing');
  const output = join(destination, 'output');
  await mkdir(output, { recursive: true });
  const staging = await mkdtemp(join(output, '.attach-'));
  const backups = new Map(), installed = [];
  let createdListing;
  async function replace(name, staged) {
    const target = join(destination, name);
    const previous = await lstat(target).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (previous) {
      if (!previous.isFile()) throw new Error(`trailer: attachment is not a regular file: ${name}`);
      const backup = join(staging, 'prior-' + installed.length);
      await copyFile(target, backup);
      backups.set(target, backup);
    }
    if (staged) await rename(staged, target);
    else if (previous) await rm(target);
    else return;
    installed.push(target);
  }
  try {
    const film = report.videos[key];
    const names = [film.video, film.contactSheet, film.captureReport, ...(film.audit ? [film.audit] : [])].map(path => basename(path));
    for (const name of names) await copyFile(join(listing, name), join(staging, name));
    await writeFile(join(staging, 'catalogue.json'), JSON.stringify(catalogue, null, 2) + '\n');
    createdListing = await mkdir(listingDir, { recursive: true });
    if (!(await lstat(listingDir)).isDirectory()) throw new Error('listing: expected a project directory');
    for (const name of names) await replace(join('listing', name), join(staging, name));
    if (key === 'landscape') {
      for (const suffix of ['.mp4', '-contact-sheet.png', '-capture-report.json']) {
        await replace(join('listing', 'trailer-mobile-landscape' + suffix), null);
      }
    }
    await replace('catalogue.json', join(staging, 'catalogue.json'));
    const length = Object.values(report.videos).reduce((sum, film) => sum + film.seconds, 0);
    report.totalElapsedOverLength = (performance.now() - runStarted) / 1000 / length;
    await writeFile(join(staging, 'trailer-report.json'), JSON.stringify(report, null, 2) + '\n');
    await replace('trailer-report.json', join(staging, 'trailer-report.json'));
  } catch (error) {
    for (const path of installed.reverse()) {
      if (backups.has(path)) await rename(backups.get(path), path);
      else await rm(path);
    }
    if (createdListing) await rmdir(listingDir);
    throw error;
  } finally { await rm(staging, { recursive: true, force: true }); }
}

/**
 * The films a game will record, without recording: per orientation the shots fitted to the game's own levels and
 * scaled to the duration, and the exact `window.__trailerOptions` the director receives. `config` is the game's
 * game.config.json. A shot level this game does not play moves to one it does (or null: the director's first
 * verifiable level), with a warning, so a game generated without the template's showcase levels still films.
 */
export function planTrailer({ manifest, config, orientation = 'both', seconds = null, fps = 30, size = null, link = null }) {
  if (!manifest.trailer) throw new Error('trailer: this template has no trailer shots; add template.json.trailer and a capture director');
  const warnings = [];
  const trailer = fitTrailerShots(config.trailer ?? resolveConfig(manifest, {}).resolved.trailer, config.levels, warnings);
  const adopter = adoptsRevision(manifest);
  if (adopter && link !== null) checkTrailerLink(link);
  const gameFacts = adopter ? {
    title: config.game?.title ?? '',
    ...(manifest.modes ? { mode: config.mode ?? manifest.modes.default } : {}),
    ...(config.seed !== undefined ? { mapSeed: config.seed } : {}),
    link,
  } : {};
  const films = {};
  for (const current of orientation === 'both' ? ['landscape', 'portrait'] : [orientation]) {
    const [long, short] = size ?? [1920, 1080];
    const [width, height] = current === 'landscape' ? [long, short] : [short, long];
    const shots = trailer.shots[current], total = shots.reduce((sum, shot) => sum + shot.seconds, 0);
    const length = positive(seconds ?? trailer.seconds ?? (adopter ? 30 : total), 'trailer.seconds', 300);
    films[current] = { width, height, seconds: length, options: { seed: trailer.seed,
      shots: shots.map(shot => ({ ...shot, seconds: shot.seconds / total * length })),
      seconds: length, fps, width, height, captureLeadInSeconds: 2, ...gameFacts } };
  }
  return { trailer, films, warnings };
}

async function checkedTogether(tasks) {
  const results = await Promise.allSettled(tasks);
  const failure = results.find(result => result.status === 'rejected');
  if (failure) throw failure.reason;
  return results.map(result => result.value);
}

// Park rejected measurements outside the staging listing. Only accepted films
// go through media attachment, but a creator can still diagnose a missing take.
function failedAuditName(key, attempt) {
  return `trailer-${key}-audit${attempt === 2 ? '.attempt-2' : ''}.failed.json`;
}

async function auditTake(writeAudit, options, diagnostic) {
  try { await writeAudit(options); }
  catch (cause) {
    if (existsSync(options.path)) await rename(options.path, diagnostic);
    else await writeFile(diagnostic, JSON.stringify({ orientation: options.orientation, ok: false, reason: cause.message }) + '\n');
    throw Object.assign(new Error(cause.message, { cause }), { failedAudit: basename(diagnostic) });
  }
}

async function retainFailedAudits(destination, scratch, names) {
  if (!names.length) return;
  const listing = join(destination, 'listing');
  await mkdir(listing, { recursive: true });
  if (!(await lstat(listing)).isDirectory()) throw new Error('listing: expected a project directory');
  const staging = await mkdtemp(join(listing, '.audit-'));
  try {
    for (const name of names) {
      await copyFile(join(scratch, name), join(staging, name));
      await rename(join(staging, name), join(listing, name));
    }
  } finally { await rm(staging, { recursive: true, force: true }); }
}

// Mux the delivery first so the playback audit reads the same file we attach.
async function muxFilm({ adopter, key, seconds, fps, captured, listing, music, execute }) {
  const video=join(listing,`trailer-${key}.mp4`);
  const duration = adopter ? seconds : captured.capture.finalVideo.durationSeconds;
  // -t alone cuts on decoding time and can retain extra pictures when H.264 has B-frames.
  const frameLimit = adopter ? ['-frames:v', String(Math.round(seconds * fps))] : [];
  const gameCheck = adopter ? checkGameAudio(captured.video, duration, execute) : null;
  let gameMeanDb;
  if (music) {
    let audioMap = ['-map', '1:a:0'];
    if (adopter) {
      const levels = await checkedTogether([gameCheck, meanVolume(music, execute, { seconds: duration, loop: true })]);
      const musicMeanDb = levels[1];
      gameMeanDb = levels[0];
      const bedGain = 0.25 * Math.min(1, 10 ** ((gameMeanDb - musicMeanDb) / 20));
      audioMap = ['-filter_complex', `[0:a:0]aresample=async=1:first_pts=0[game];[game][1:a:0]amix=inputs=2:weights='1 ${bedGain}':normalize=0[mix]`,
        '-map', '[mix]'];
    }
    // Edit audio only; the CLI remains the sole video recorder and encoder.
    await execute('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', captured.video, '-stream_loop', '-1', '-i', music,
      '-map', '0:v:0', ...audioMap, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', ...frameLimit, '-t', String(duration),
      '-movflags', '+faststart', video], { quiet: true });
  } else [gameMeanDb] = await checkedTogether([gameCheck, execute('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', captured.video,
    '-map', '0:v:0', '-c:v', 'copy', ...(adopter ? ['-map', '0:a:0', '-c:a', 'copy', ...frameLimit, '-t', String(duration)] : ['-an']), '-movflags', '+faststart', video], { quiet: true })]);
  return {video,duration,gameMeanDb};
}

// Inspection and reporting can overlap acquisition of the next orientation.
async function finishFilm({ adopter, key, surface, audio, seconds, width, height, fps, captureOptions, captured,
  captureDir, listing, music, started, execute, log, muxed, inspected }) {
  const videoName = `trailer-${key}.mp4`, sheetName = `trailer-${key}-contact-sheet.png`;
  const {video,duration,gameMeanDb}=await muxed;
  const [stats, deliveredDb] = await checkedTogether([
    inspected ?? inspectVideo(video, execute, adopter, captureDir, join(listing, sheetName)),
    adopter ? meanVolume(video, execute, { seconds: duration }) : null,
  ]);
  // The CLI's browser recorder writes full range (yuvj420p), its native recorder limited range. Both play in
  // every browser; the report states which one this film has.
  if (stats.codec !== 'h264' || !['yuv420p', 'yuvj420p'].includes(stats.pixelFormat)) {
    throw new Error(`video: CLI output must be H.264 with 4:2:0 chroma; got ${stats.codec}/${stats.pixelFormat}. Fix the standard capture encoder; this wrapper never re-encodes video.`);
  }
  if (adopter && stats.audio !== 'sound') throw new Error('audio: missing game audio in finished film');
  if (adopter) requireAudible(deliveredDb);
  if (!adopter && !music && stats.audio !== 'silent') throw new Error('video: CLI returned audio although silent capture was requested');
  if (music && stats.audio !== 'sound') throw new Error('video: requested music is missing from the output audio stream');
  if (stats.width !== width || stats.height !== height || Math.abs(stats.fps - fps) > 0.01) throw new Error('video: capture dimensions or fps differ from the request');
  // ffprobe serializes durations to microseconds. Allow that rounding at the frame boundary.
  const tolerance = adopter ? 1 / fps + 0.000001 : Math.max(0.5, 1 / fps);
  if (Math.abs(stats.seconds - seconds) > tolerance) {
    throw new Error(`video: picture duration differs from the request (${stats.seconds}s for ${seconds}s)`);
  }
  if (adopter && !(Math.abs(stats.audioSeconds - seconds) <= 0.100001 && Math.abs(stats.containerSeconds - seconds) <= 0.100001)) {
    throw new Error(`audio/container duration differs from the request (${stats.audioSeconds}s / ${stats.containerSeconds}s for ${seconds}s)`);
  }
  const captureReport = `trailer-${key}-capture-report.json`;
  // A hosted target URL can contain a short-lived task capture credential. Never ship its query/fragment.
  const publicReport = structuredClone(captured.report);
  for (const item of publicReport.captures ?? []) {
    if (item.targetUrl) {
      const url = new URL(item.targetUrl); url.search = ''; url.hash = ''; item.targetUrl = url.href;
    }
  }
  await writeFile(join(listing, captureReport), JSON.stringify(publicReport, null, 2) + '\n');
  const renderSeconds = (performance.now() - started) / 1000;
  const result = { ...stats, renderSeconds,
    ...(adopter ? { surface, audio, gameMeanDb, elapsedOverLength: renderSeconds / stats.seconds } : {}),
    video: `listing/${videoName}`, contactSheet: `listing/${sheetName}`, captureReport: `listing/${captureReport}`,
    shots: captureOptions.shots, captureLeadInSeconds: 2,
    warnings: [...(captured.report.warnings ?? []), ...(captured.capture.warnings ?? []),
      'CLI prepare-to-record delay is variable; inspect first action and final payoff. Timing is not frame-exact.'] };
  log(`${key}: ${stats.frames} frames, ${stats.seconds}s, processed in ${renderSeconds.toFixed(2)}s`);
  return result;
}

// The stock CLI selects its off-worker mount by portset. Preserve the
// original dev API/web endpoints if the selected account uses the dev stack.
function portraitEnvironment(env) {
  const id = Number(env.PLAYDROP_PORTSET ?? 0);
  if (!Number.isInteger(id) || id < 0 || id > 9) throw Error('Invalid PlayDrop portset');
  const result = { ...env, PLAYDROP_PORTSET: String((id + 1) % 10) };
  for (const [service, port] of Object.entries({ API: 4000, WEB: 8080, CDN: 8082, ROOMS: 3200 })) {
    const key = 'PLAYDROP_' + service + '_BASE';
    result[key + '_DEV'] = env[key + '_DEV'] || env[key] || 'http://localhost:' + (port + id * 10);
  }
  return result;
}

/** Body of trailer.mjs. `execute` is a test seam; games do not supply a second capture implementation. */
export async function runTrailer({ templateDir, argv = process.argv.slice(2), log = console.log, execute: command = runCommand,
  fromGeneration = false, dependencyDir, writeAudit, liveCapture, auditFrameSize, env = process.env, platform = process.platform }) {
  if (!filmRequested(fromGeneration ? [] : argv)) {
    log(FILM_PAUSED_REASON);
    return { ok: true, trailer: { state: 'deferred', reason: FILM_PAUSED_REASON } };
  }
  argv = argv.filter(arg => arg !== MAINTAINER_FILM_FLAG);
  const started = performance.now();
  const elapsed = () => (performance.now() - started) / 1000;
  let runStarted = started;
  let scratch, retryDir, build, timer, signal, interrupt;
  const execute = (file, args, options) => {
    signal?.throwIfAborted();
    return command(file, args, { ...options, signal });
  };
  const processing = [];
  try {
    const source = resolve(templateDir), manifest = await loadManifest(source);
    const adopter = adoptsRevision(manifest);
    const options = trailerOptions(argv, { allowLink: adopter && !!manifest.trailer });
    if (adopter && (!fromGeneration || writeAudit || env.PLAYDROP_WORKER_CONTEXT === '1' || env.PLAYDROP_TASK_DIR)) {
      const controller = new AbortController();
      signal = controller.signal;
      interrupt = name => controller.abort(new Error(`filming interrupted (${name})`));
      process.once('SIGINT', interrupt);
      process.once('SIGTERM', interrupt);
      timer = setTimeout(() => controller.abort(new Error(`time limit exceeded (--max-seconds ${options.maxSeconds})`)),
        Math.max(0, (options.maxSeconds - elapsed()) * 1000));
    }
    if (!manifest.trailer) throw new Error('trailer: this template has no trailer shots; add template.json.trailer and a capture director');
    const generated = !options.config && existsSync(join(source, 'generate-report.json')) && existsSync(join(source, 'game.config.json'));
    const destination = resolve(options.out ?? (generated ? source : join(source, 'output/trailer')));
    if (!generated && destination === source) throw new Error('out: source template must not be overwritten; choose another output project directory');
    if (destination !== source && existsSync(destination) && (await readdir(destination)).length) throw new Error('out: choose an empty directory; an existing output project will not be overwritten');
    if (adopter && generated && destination === source && !fromGeneration) {
      build = JSON.parse(await readFile(join(source, 'generate-report.json'), 'utf8'));
      retryDir = source;
      if (options.link !== undefined) build.trailerLink = options.link;
    }
    const music = options.music ? await realpath(resolve(options.music)) : null;
    // Worker capture is bound to its workspace; OS temp directories are rejected by that existing guard.
    const scratchRoot = join(source, 'output');
    await mkdir(scratchRoot, { recursive: true });
    scratch = await mkdtemp(join(scratchRoot, '.trailer-'));
    let projectDir, config;
    if (generated) {
      projectDir = source;
      config = JSON.parse(await readFile(join(source, 'game.config.json'), 'utf8'));
    } else {
      projectDir = join(scratch, 'project');
      await copyProject(source, projectDir, signal);
      if (existsSync(join(source, 'node_modules'))) await symlink(join(source, 'node_modules'), join(projectDir, 'node_modules'), 'dir');
      await execute(process.execPath, [join(projectDir, 'generate.mjs'),
        ...(adopter ? ['--no-trailer'] : []), ...(options.config ? ['--config', resolve(options.config)] : [])], { cwd: projectDir });
      runStarted = performance.now();
      config = JSON.parse(await readFile(join(projectDir, 'game.config.json'), 'utf8'));
    }
    build ??= JSON.parse(await readFile(join(projectDir, 'generate-report.json'), 'utf8'));
    const entry = resolve(projectDir, build.entry);
    if (!entry.startsWith(projectDir + sep) || !existsSync(entry)) throw new Error('generate-report.entry: built page is missing or outside the project; build your edits before filming');
    let catalogue = JSON.parse(await readFile(join(projectDir, 'catalogue.json'), 'utf8'));
    if (!Array.isArray(catalogue.apps) || catalogue.apps.length !== 1) throw new Error('catalogue.json: trailer expects exactly one app');
    const captureEnv = adopter ? await captureEnvironment(projectDir, scratch, catalogue.apps[0], { env, platform, execute }) : env;
    if (catalogue.apps[0].previewable !== true) throw new Error('catalogue.json: capture requires previewable: true');
    const explicit = argv.some(arg => arg === '--orientation' || arg.startsWith('--orientation='));
    const targets = captureTargets(catalogue.apps[0], options.orientation, explicit, adopter);
    const link = options.link ?? build.trailerLink ?? null;
    const orientations = new Set(targets.map(target => target.orientation));
    const plan = planTrailer({ manifest, config, orientation: orientations.size > 1 ? 'both' : targets[0].orientation,
      seconds: options.seconds, fps: options.fps, size: options.size, link });
    for (const line of plan.warnings) log(`warning: ${line}`);
    const audio = adopter ? (music ? 'game+music' : 'game') : (music ? 'sound' : 'silent');
    let report = { kit: behaviorVersion(manifest), template: manifest.id, captureEngine: 'playdrop project capture', seed: plan.trailer.seed,
      audio, music: music ? basename(music) : null, warnings: plan.warnings, videos: {},
      ...(adopter ? { machine: hostname(), link } : {}) };
    const listing = join(scratch, 'listing');
    await mkdir(listing);
    const live = adopter && !!liveCapture?.(config);
    // A managed Mac can also expose a single worker capture slot outside a
    // task. Two pages waiting for each other cannot share that slot.
    const workerSlot = ['PLAYDROP_BROWSER_SLOT_DIR', 'PLAYDROP_WORKER_HOME', 'PLAYDROP_WORKER_MACHINE_HOME']
      .some(key => isAbsolute(env[key]?.trim() ?? ''));
    const paired = live && targets.length === 2 && !workerSlot && !env.PLAYDROP_TASK_DIR && env.PLAYDROP_WORKER_CONTEXT !== '1';
    const html = await readFile(entry, 'utf8');
    let fixedFrameRecorder = false;
    async function snapshot(name, environment) {
      const staging = join(scratch, name);
      await copyProject(projectDir, staging, signal);
      const stagedEntry = resolve(staging, build.entry);
      const pkgPath = join(staging, 'package.json');
      const pkg = { name: 'playdrop-trailer-snapshot', private: true,
        version: catalogue.apps[0].version, type: 'module', scripts: { build: 'node .trailer-build.mjs' } };
      const modules = join(dependencyDir ?? projectDir, 'node_modules');
      let launchEnv = environment;
      const stagedLock = join(staging, 'package-lock.json');
      if (adopter && catalogue.apps[0].server && existsSync(modules) && existsSync(stagedLock) && existsSync(pkgPath)) {
        // Keep an independent copy: the CLI can install a newer active server SDK.
        // Its hash, lock and dependency checks determine whether it may reuse these files.
        const original = JSON.parse(await readFile(pkgPath, 'utf8'));
        pkg.dependencies = original.dependencies;
        pkg.devDependencies = original.devDependencies;
        launchEnv = withSnapshotDependencies(environment, modules, staging);
      } else {
        await rm(stagedLock, { force: true });
      }
      await writeFile(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
      await writeFile(join(staging, '.trailer-build.mjs'), `import { mkdir, copyFile } from 'node:fs/promises';\nimport { dirname } from 'node:path';\nconst entry = ${JSON.stringify(build.entry)};\nawait mkdir(dirname(entry), { recursive: true });\nawait copyFile('.trailer-entry.html', entry);\n`);
      return { staging, stagedEntry, launchEnv };
    }
    // Each CLI rebuilds its snapshot and owns a router mount. A worker has
    // just its assigned router. A creator Mac can use two CLI portsets.
    const shared = !paired && await snapshot('capture-project', captureEnv);
    const failedAudits = [], attempts = {};
    async function startTake(target, attempt) {
      const { key, orientation, surface } = target;
      const started = performance.now();
      const { width, height, seconds, options: captureOptions } = plan.films[orientation];
      const { staging, stagedEntry, launchEnv } = shared ||
        await snapshot('capture-' + key, key === 'portrait' ? portraitEnvironment(captureEnv) : captureEnv);
      // Snapshot the already built configured project. The CLI must not rebuild it with default generation settings.
      // Original sources/package/build stay intact in the delivered project; only this disposable snapshot is changed.
      const injection = `<style>*{cursor:none!important}</style><script>window.__trailerOptions=${JSON.stringify(live ? { ...captureOptions, live: true } : captureOptions).replace(/</g, '\\u003c')};</script>`;
      const stagedHtml = /<head(?:\s[^>]*)?>/i.test(html) ? html.replace(/<head(?:\s[^>]*)?>/i, match => match + injection) : injection + html;
      await writeFile(stagedEntry, stagedHtml);
      // Retain this exact scene for the CLI build, which may remove the entry first.
      await writeFile(join(staging, '.trailer-entry.html'), stagedHtml);
      const captureDir = join(scratch, `recording-${key}-${attempt}`);
      // A first or native take can differ by up to the CLI’s 1.5 s tolerance.
      const captureSeconds = adopter && !live ? Math.min(300, seconds + (fixedFrameRecorder ? .25 : 1.5)) : seconds;
      const captured = await captureProject({ projectDir: staging, entry: build.entry, orientation, seconds: captureSeconds,
        fps: options.fps, width, height, outputDir: captureDir, surface, audio: adopter, quiet: adopter, env: launchEnv, classifyRefusal: adopter, execute });
      if (!live) fixedFrameRecorder = captured.capture.recorder?.source === 'browser-screencast' &&
        captured.capture.recorder.framesWritten === Math.round(captureSeconds * options.fps);
      const audit = `listing/trailer-${key}-audit.json`;
      const muxed=muxFilm({adopter,key,seconds,fps:options.fps,captured,listing,music,execute});
      const samples = live && writeAudit && auditFrameSize && { ...auditFrameSize, path: join(captureDir, 'viewer.gray') };
      const inspected = samples ? muxed.then(({ video }) =>
        inspectVideo(video, execute, adopter, captureDir, join(listing, `trailer-${key}-contact-sheet.png`), samples)) : null;
      const finish = () => finishFilm({ adopter, key, surface, audio, seconds, width, height, fps: options.fps, captureOptions,
        captured, captureDir, listing, music, started, execute, log, muxed, inspected }).then(
        film => ({ target, film: writeAudit ? { ...film, audit } : film }),
        error => ({ target, error: signal?.reason ?? error }));
      // Both readers inspect the exact same mux. Wait for the independent
      // reader even on rejection before deleting its files or retrying.
      const inspection = live ? finish() : null;
      if (writeAudit) {
        try {
          const {video}=await muxed;
          if (inspected) await inspected;
          await auditTake(writeAudit, { orientation, captured, video, fps: options.fps, seconds, captureOptions, signal, samples, path: join(scratch, audit) },
            join(scratch, failedAuditName(key, attempt)));
        } catch (error) {
          await inspection;
          throw error;
        }
      }
      processing.push(inspection ?? finish());
      return audit;
    }

    async function recordTarget(target) {
      const history = writeAudit && (attempts[target.orientation] = []);
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const audit = await startTake(target, attempt);
          if (history) history.push({ state: 'passed', reason: 'audit passed', audit });
          break;
        } catch (cause) {
          const error = signal?.reason ?? cause;
          const diagnostic = cause.failedAudit;
          if (history) history.push({ state: 'failed', reason: error.message,
            ...(diagnostic ? { audit: `listing/${diagnostic}` } : {}) });
          if (diagnostic) {
            failedAudits.push(diagnostic);
            if (!live && attempt === 1 && !signal?.aborted) continue;
          }
          processing.push({ target, error });
          if (!diagnostic || signal?.aborted) return false;
          break;
        }
      }
    }
    if (paired) await checkedTogether(targets.map(recordTarget));
    else for (const target of targets) if (await recordTarget(target) === false) break;
    const outcomes = await Promise.all(processing);
    outcomes.sort((a, b) => targets.indexOf(a.target) - targets.indexOf(b.target));
    const firstError = outcomes.find(row => row.error)?.error;
    const allOrNothingFailure = firstError && (!adopter || !failedAudits.length && outcomes.every(row => row.error));
    try {
      if (!allOrNothingFailure && destination !== projectDir) await copyProject(projectDir, destination, signal);
    } finally { await retainFailedAudits(destination, scratch, failedAudits); }
    // Encoding or attachment can reject a take whose playback audit passed.
    // Keep those measurements and report why that recording was undeliverable.
    async function retainUndeliveredTake(target, error) {
      const history = attempts[target.orientation];
      const take = history?.at(-1);
      if (take?.state !== 'passed') return;
      const name = failedAuditName(target.key, history.length);
      await rename(join(scratch, take.audit), join(scratch, name));
      await retainFailedAudits(destination, scratch, [name]);
      Object.assign(take, { state: 'failed', reason: error.message, audit: `listing/${name}` });
    }
    for (const { target, error } of outcomes) if (error) await retainUndeliveredTake(target, error);
    if (allOrNothingFailure) {
      if (retryDir && build.trailer?.state === 'partial') {
        for (const {target,error} of outcomes) if (build.trailer.missing[target.orientation])
          build.trailer.missing[target.orientation] = error.message;
      }
      throw firstError;
    }

    const prior = adopter && generated ? build.trailer : null;
    const missing = { ...(prior?.missing ?? {}) };
    for (const target of targets) {
      if (!outcomes.some(row => row.target === target)) missing[target.orientation] = firstError.message;
    }
    if (prior?.state === 'partial' || prior?.state === 'filmed') {
      // A portrait-only retry can finish a previously attached landscape.
      const path = join(projectDir,'trailer-report.json');
      if (existsSync(path)) {
        const previous = JSON.parse(await readFile(path,'utf8'));
        for (const orientation of ['landscape','portrait']) {
          const video = previous.videos?.[orientation];
          if (!targets.some(t => t.orientation === orientation) && video?.video === `listing/trailer-${orientation}.mp4` &&
              catalogue.apps[0].listing?.[orientation === 'landscape' ? 'videosLandscape' : 'videosPortrait']?.includes(video.video) &&
              existsSync(join(destination,video.video))) report.videos[orientation] = video;
        }
      }
    }
    let attached = 0, attachmentError;
    for (const { target, film, error } of outcomes) {
      const { key, orientation } = target;
      if (error) {
        missing[orientation] = String(error.message ?? error).replace(/\s+/g,' ').trim();
        continue;
      }
      const next = structuredClone(catalogue);
      const listingConfig = next.apps[0].listing ??= {};
      const property = orientation === 'landscape' ? 'videosLandscape' : 'videosPortrait';
      const nextReport = { ...report, videos: { ...report.videos, [key]: film } };
      listingConfig[property] = targets.filter(t => t.orientation === orientation && nextReport.videos[t.key])
        .map(t => nextReport.videos[t.key].video);
      if (adopter) {
        try { await attachAdopterFilm(destination,listing,next,nextReport,key,runStarted); }
        catch (cause) {
          await retainUndeliveredTake(target, cause);
          attachmentError ??= cause;
          missing[orientation] = cause.message;
          continue;
        }
      }
      catalogue = next;
      report = nextReport;
      delete missing[orientation];
      attached++;
    }
    if (!attached && !failedAudits.length) throw attachmentError ?? firstError;
    if (!adopter) {
      await mkdir(join(destination, 'listing'), { recursive: true });
      await cp(listing, join(destination, 'listing'), { recursive: true });
      await writeFile(join(destination, 'catalogue.json'), JSON.stringify(catalogue, null, 2) + '\n');
      await writeFile(join(destination, 'trailer-report.json'), JSON.stringify(report, null, 2) + '\n');
    }
    const filmed = Object.keys(report.videos);
    const trailer = Object.keys(missing).length
      ? { state: 'partial', reason: Object.values(missing).join('; '), seconds: elapsed(), filmed, missing }
      : { state: 'filmed', reason: 'completed', seconds: elapsed(), filmed };
    if (writeAudit) trailer.attempts = { ...prior?.attempts, ...attempts };
    if (adopter && !fromGeneration) {
      build.trailer = trailer;
      if (link !== null) build.trailerLink = link;
      await writeGenerateReport(destination, build);
    }
    for (const [orientation,reason] of Object.entries(missing)) log(`warning: trailer ${orientation}: ${reason}`);
    log(`trailers written to ${destination}`);
    return { ok: true, projectDir: destination, report, trailer };
  } catch (error) {
    error = signal?.reason ?? error;
    if (fromGeneration) throw error;
    if (retryDir) {
      if (build.trailer?.state === 'partial') {
        // A refused retry leaves the previously attached films playable.
        build.trailer.reason = error.message;
        build.trailer.seconds = elapsed();
      } else build.trailer = { state: error.trailerState ?? 'failed', reason: error.message, seconds: elapsed(), filmed: [] };
      await writeGenerateReport(retryDir, build);
    }
    log(`error: ${error.message}`); process.exitCode = 2;
    return { ok: false, errors: [error.message] };
  } finally {
    clearTimeout(timer);
    if (interrupt) {
      process.off('SIGINT', interrupt);
      process.off('SIGTERM', interrupt);
    }
    if (scratch) await rm(scratch, { recursive: true, force: true });
  }
}
