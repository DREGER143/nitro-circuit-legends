// A local review take of an unregistered generated game. Uses the CLI's browser recorder,
// the game's preview director and pre-mute audio, and the kit's decoded-picture checks.
import { bridgeTake } from './film-bridge.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { hostname, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { inspectEncodedPictures, planTrailer, probeVideo, runCommand } from '../trailer-kit.mjs';
import { launchBrowser, serveDirectory } from './v2-browser-support.mjs';

const [project, orientation] = process.argv.slice(2);
assert.ok(project && ['landscape', 'portrait'].includes(orientation), 'Usage: local-film.mjs GENERATED_PROJECT landscape|portrait');
const dir = resolve(project);
const load = async name => JSON.parse(await readFile(join(dir, name)));
const manifest = await load('template.json'), config = await load('game.config.json');
const catalogue = await load('catalogue.json'), app = catalogue.apps[0];
const title = config.game.title || app.displayName.replace(/\s+Template$/, '').trim();
const { films } = planTrailer({ manifest, config, orientation, size: [960,540] });
const { width, height, seconds, options } = films[orientation];
assert.ok(config.seed === 173 && options.seed === 1 && seconds === 30 && config.levels.generate.params.races === 3,
  'This review cut follows the saved seed-173 cup. Use trailer.mjs to film other generated games.');
const cli = await realpath(execFileSync('which', ['playdrop'], { encoding: 'utf8' }).trim());
const { recordBrowserScreencast } = createRequire(cli)('../dist/listingBrowserRecorder.js');
const scratch = await mkdtemp(join(tmpdir(), 'race-local-film-'));
const stem = 'trailer-' + orientation;
const video = join(scratch, stem + '.mp4'), sheet = join(scratch, stem + '-contact-sheet.png');
const started = performance.now();
let browser, host;
try {
  host = await serveDirectory(join(dir, 'dist'), 26588);
  browser = await launchBrowser();
  const page = await browser.newPage({viewport: {width, height}, deviceScaleFactor: 1,
    isMobile: false, hasTouch: orientation === 'portrait'});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({options,title}) => {
    const subscribe = () => () => {};
    window.playdrop = {init:async () => ({app:{displayName:title}, device:null,
      host:{phase:'preview', isPaused:false, audioAllowed:true, ready(){}, error(error){ throw Error(String(error)); },
        setLoadingState(){}, editorReady(){}, reservedCorners:null, onReservedCornersChange:subscribe,
        onPhaseChange:fn => { window.enterPlay = () => fn("play"); return () => {}; },onPause:subscribe,onResume:subscribe,onAudioAllowedChange:subscribe},
      me:{isLoggedIn:false,userId:null,appData:null,onAuthChange:subscribe}})};
    window.__trailerOptions = {...options, title};
  }, { options, title });
  const cdp = await page.context().newCDPSession(page);
  const {windowId} = await cdp.send('Browser.getWindowForTarget');
  const chromeHeight = Math.max(0, await page.evaluate(() => outerHeight - innerHeight));
  await cdp.send('Browser.setWindowBounds',{windowId,bounds:{width,height:height+chromeHeight}});
  await cdp.send('Emulation.setVisibleSize',{width,height});
  await page.goto(host.url);
  await page.waitForFunction(() => window.__listingCapture?.prepare);
  await page.keyboard.press('Shift');
  await page.evaluate(scene => window.__listingCapture.prepare(scene), 'listing-' + orientation);
  // The director stages its native menu over the grid. Use the game's own listing title
  // for those opening seconds so the film contains no Play or Party buttons.
  await page.addStyleTag({content:`
    body:has(#race-film-cards[data-card="opening"]) #race-ui { display: none !important }
    #race-film-cards[data-card="opening"] { display: block !important }
    #race-film-cards[data-card="opening"] div { display: none }
    * { cursor: none !important }
  `});
  await page.evaluate(() => window.__listingCapture.startAudioCapture());
  const audioStart = performance.now();
  await page.waitForTimeout(800);
  const offset = (performance.now() - audioStart) / 1000;
  // Observe visible DOM and course changes at paint cadence without sending per-frame CDP queries.
  await page.evaluate(() => {
    const begin = performance.now(), changes = [];
    let last;
    const read = () => {
      const state = window.__listingCapture.inspect();
      const visible = selector => [...document.querySelectorAll(selector)].some(el =>
        el.checkVisibility({visibilityProperty:true, opacityProperty:true}) && el.getBoundingClientRect().width > 0);
      const value = {level:state.level, beat:state.beat, loading:visible('.ru-loading'),
        menu:visible('.ru-menu'), paused:visible('.ru-menu[data-screen="pause"]'), raceUI:visible('#race-ui'), touch:visible('.ru-touch'), card:document.querySelector('#race-film-cards')?.dataset.card};
      const key = JSON.stringify(value);
      if (key !== last) changes.push({seconds:(performance.now()-begin)/1000,...value});
      last = key;
      requestAnimationFrame(read);
    };
    window.filmChanges = changes;
    read();
  });
  const recorder = await recordBrowserScreencast({ page, durationSeconds:seconds, framesPerSecond:30,
    frameWidth:width, frameHeight:height, rawOutputPath:join(scratch,'raw.mkv'), deadlineAt:Date.now()+90000 });
  await page.waitForTimeout(300);
  const audio = await page.evaluate(() => window.__listingCapture.stopAudioCapture());
  await writeFile(join(scratch,'audio.webm'),Buffer.from(audio.base64,'base64'));
  const director = await page.evaluate(() => ({...window.__listingCapture.inspect(), changes:window.filmChanges}));
  console.log('Capture',JSON.stringify({changes:director.changes, seen:director.seen, recorder}));
  assert.deepEqual(errors, []);
  assert.ok(director.changes.some(cut => cut.beat === 'podium'), 'final podium missing');
  assert.deepEqual([...new Set(director.changes.map(c => c.level))], ['race-1', 'race-2', 'race-3']);
  assert.ok(director.changes.some(c => c.beat === 'podium' && c.card === 'closing'), 'closing title missing');
  for (const cut of director.changes.filter(c => c.loading)) {
    const frame = Math.min(899, Math.ceil((cut.seconds + 0.05) * 30));
    await runCommand('ffmpeg',['-v','error','-y','-i',join(scratch,'raw.mkv'),'-vf',`select=eq(n\\,${frame})`,
      '-frames:v','1',join(dir,`loading-${orientation}-${frame}.png`)],{quiet:true});
  }
  assert.ok(director.changes.every(c => !c.paused && !c.raceUI && !c.menu && !c.touch), 'game interface visible during take');
  const bridge = await bridgeTake({page,url:host.url,dir,scratch,width,height,recordBrowserScreencast});
  console.log('Bridge',JSON.stringify(bridge));
  assert.ok(bridge.from < bridge.crossing.upper.to && bridge.to > bridge.crossing.upper.from, 'bridge crossing missing');
  await browser.close();
  browser = null;
  // Replace seconds 15–20 with course two and its own synchronous game mix.
  const filter = [
    '[0:v]trim=end_frame=450,setpts=PTS-STARTPTS[first]',
    '[2:v]trim=end_frame=150,setpts=PTS-STARTPTS[middle]',
    '[0:v]trim=start_frame=600:end_frame=900,setpts=PTS-STARTPTS[last]',
    '[first][middle][last]concat=n=3:v=1:a=0[v]',
    '[1:a]aresample=async=1:first_pts=0,asplit[a][b]',
    `[a]atrim=start=${offset}:duration=15,asetpts=PTS-STARTPTS[one]`,
    '[3:a]aresample=async=1:first_pts=0,atrim=duration=5,asetpts=PTS-STARTPTS[two]',
    `[b]atrim=start=${offset+20}:duration=10,asetpts=PTS-STARTPTS[three]`,
    '[one][two][three]concat=n=3:v=0:a=1[audio]'
  ].join(';');
  await runCommand('ffmpeg',['-v','error','-y','-i',join(scratch,'raw.mkv'),'-i',join(scratch,'audio.webm'),
    '-i',join(scratch,'bridge.mkv'),'-i',join(scratch,'bridge.webm'),'-filter_complex',filter,
    '-map','[v]','-map','[audio]','-t',String(seconds),'-c:v','libx264','-preset','veryfast','-crf','18','-pix_fmt','yuv420p',
    '-c:a','aac','-b:a','160k','-movflags','+faststart',video],{quiet:true});
  const media = await probeVideo(video,runCommand,true);
  const pictures = await inspectEncodedPictures(video,runCommand,true,scratch,sheet,null,media);
  const {stderr} = await runCommand('ffmpeg',['-hide_banner','-nostats','-i',video,'-af','volumedetect','-f','null','-'],{quiet:true});
  const gameMeanDb = Number(stderr.match(/mean_volume:\s*([-\d.]+) dB/)?.[1]);
  console.log('Encoded',JSON.stringify({...media,gameMeanDb}));
  assert.ok(gameMeanDb >= -50 && Math.abs(media.audioSeconds-seconds)<=0.1 && Math.abs(media.containerSeconds-seconds)<=0.1);
  assert.equal(pictures.frames,seconds*30);
  assert.equal(media.width,width,JSON.stringify(media));
  assert.equal(media.height,height);
  const renderSeconds = (performance.now()-started)/1000;
  const take = {...media,...pictures,gameMeanDb,renderSeconds,elapsedOverLength:renderSeconds/seconds,
    video:'listing/'+stem+'.mp4',contactSheet:'listing/'+stem+'-contact-sheet.png',
    sha256:createHash('sha256').update(await readFile(video)).digest('hex'), recorder,director,bridge};
  let report = {kit:'2.3.0',captureEngine:'local preview, PlayDrop CLI browser screencast', machine:hostname(),
    gameSeed:config.seed,seed:options.seed,audio:'game',videos:{}};
  try { report = await load('trailer-report.json'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  report.videos[orientation] = take;
  await mkdir(join(dir,'listing'),{recursive:true});
  await rename(video,join(dir,take.video));
  await rename(sheet,join(dir,take.contactSheet));
  (app.listing ??= {})[orientation === 'portrait' ? 'videosPortrait' : 'videosLandscape'] = [take.video];
  await writeFile(join(dir,'catalogue.json'),JSON.stringify(catalogue,null,2)+'\n');
  await writeFile(join(dir,'trailer-report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(orientation, seconds+'s', gameMeanDb+' dB', take.uniqueFrames+' distinct frames',renderSeconds.toFixed(1)+'s elapsed');
} finally {
  await browser?.close();
  await host?.close();
  await rm(scratch,{recursive:true,force:true});
}
