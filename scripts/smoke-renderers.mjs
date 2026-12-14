// Drive the saved three-lap first race with ordinary keys and count Chrome's console warning,
// then remove WebGPU before launch and finish the all-off race through the fallback renderer.
import assert from 'node:assert/strict';
import {driveRace} from './drive-race.mjs';
import {defaultCase, playButton, runCases, switchCases} from './gate-cases.mjs';

await runCases([defaultCase, switchCases.find(c => c.name === 'all-off')], {port:26583}, async ({browser,url,item}) => {
  const fallback = item !== defaultCase;
  const page = await browser.newPage({viewport:{width:1280,height:720}});
  try {
    let emptyDraws = 0;
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', msg => {
      if (msg.text().includes('Draw with an index count of 0')) emptyDraws++;
    });
    if (fallback) await page.addInitScript(() => Object.defineProperty(navigator,'gpu',{value:undefined}));
    await page.clock.install();
    await page.goto(url+'?listingMetrics=1');
    await playButton(page).click();
    await page.waitForFunction(() => window.__listingCapture?.readFrame()?.draws > 0);
    const grid = await page.evaluate(() => window.__listingCapture.readFrame());
    assert.equal(grid.webgpu,!fallback);
    await driveRace(page,{name:item.name,driftEnabled:false,deadline:Date.now()+180000});
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({game:item.name,renderer:fallback?'WebGL 2':'WebGPU',gridDraws:grid.draws,emptyDraws,results:true,errors}));
  } finally { await page.close(); }
});
