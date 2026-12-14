// Record a close view of the second course’s upper truss crossing through the normal
// game loop with the same listing CPU. The director selects its other cuts by race events.
import { build } from 'esbuild';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

export async function bridgeTake({page, url, dir, scratch, width, height, recordBrowserScreencast}) {
  const bundle = await build({nodePaths:[fileURLToPath(new URL('../node_modules/', import.meta.url))],stdin:{resolveDir:dir,contents:`
    import { listingPilot } from './src/listing-pilot';
    import { driveCpu,createCpu } from './src/sim/cpu';
    import { neutral } from './src/sim/car';
    import { mulberry } from './src/sim/race';
    import { SIM_HZ } from './src/seams/race';
    import { listingSound } from './src/listing-presentation';
    window.bridgeAudio=listingSound().hooks;
    window.prepareBridge = (crossing,seed) => {
      const game=window.__CORE__, dt=1/SIM_HZ;
      function start(action, n) {
        const random=Math.random;
        try {Math.random=()=>(n+0.5)/1e9; game.act({type:action});} finally {Math.random=random;}
        return game.race;
      }
      const first=start('play',seed), heat=listingPilot(first,seed);
      for(let count=0;!first.closed && count<900*SIM_HZ;count++) heat.step(dt,false);
      if(!first.closed) throw Error('First heat did not finish');
      const second=start('next',seed+1), pilot=listingPilot(second,seed+1), car=second.car(0);
      if(second===first) throw Error('Cup did not advance');
      for(let count=0;car.where.s<crossing.upper.from-65 || car.where.s>crossing.upper.from-60 || car.fwd<12;count++) {
        if(count>300*SIM_HZ) throw Error('Did not reach bridge approach');
        pilot.step(dt,false);
      }
      const driver=createCpu(0,second.setup.cpuSkill,mulberry(seed+1)), controls=neutral();
      game.input.controls=()=>{driveCpu(driver,car,second.cars,second.setup.track,dt,second.rules.drift,controls,second.rules.pads);return controls;};
      return {s:car.where.s,grid:second.entrants.length,firstHeat:first.results.map(row=>row.points)};
    };`},bundle:true,write:false,format:'iife',minify:true});
  await page.goto(url+'?bridge-cut=1');
  await page.waitForFunction(() => window.__CORE__ && window.enterPlay);
  await page.evaluate(() => window.enterPlay());
  await page.waitForSelector('#race-ui button', {state:'attached'});
  await page.keyboard.press('Shift');
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  // Keep the match picture clear, just as in the director's main take.
  await page.addStyleTag({content:'#race-ui{display:none!important} *{cursor:none!important}'});
  const approach = await page.evaluate(async () => {
    const course=await (await fetch('assets/tracks/race-2.json')).json();
    return {seed:course.seed,crossing:course.crossings[0],...window.prepareBridge(course.crossings[0],window.__trailerOptions.seed)};
  });
  await page.waitForTimeout(500);
  await page.evaluate(() => window.bridgeAudio.startAudioCapture());
  const s = await page.evaluate(()=>window.__CORE__.race.car(0).where.s);
  await recordBrowserScreencast({page,durationSeconds:5,framesPerSecond:30,frameWidth:width,frameHeight:height,
    rawOutputPath:join(scratch,'bridge.mkv'),deadlineAt:Date.now()+20000});
  const end = await page.evaluate(()=>window.__CORE__.race.car(0).where.s);
  const data=await page.evaluate(()=>window.bridgeAudio.stopAudioCapture());
  await writeFile(join(scratch,'bridge.webm'),Buffer.from(data.base64,'base64'));
  return {...approach, from:s, to:end,seconds:5};
}
