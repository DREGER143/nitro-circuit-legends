import assert from 'node:assert/strict';

// Drive with ordinary keyboard events until the visible results screen.
export async function driveRace(page, { name, index = 0, driftEnabled, deadline, photo, controlsOnly = false }) {
  const inputs = new Set();
  async function hold(key, down) {
    if (inputs.has(key) === down) return;
    if (down) {
      await page.keyboard.down(key);
      inputs.add(key);
    } else {
      await page.keyboard.up(key);
      inputs.delete(key);
    }
  }
  let drift = driftEnabled ? 'ready' : 'skip',
    dir = 0,
    steered = false;
  let last;
  try {
    while (true) {
      assert.ok(Date.now() < deadline, name + ' race ' + (index + 1) + ' timed out ' + JSON.stringify(last));
      await page.clock.fastForward(64);
      last = await page.evaluate(() => {
        const f = window.__listingCapture.readFrame();
        return {
          speed: f.speed,
          error: f.headingError,
          track: f.trackIndex,
          sequence: f.sequence,
          charged: !!document.querySelector('.ru-pips:not([hidden]) [data-on="true"]'),
          boosting: !!document.querySelector('.ru-gauge[data-boost="true"]'),
          results: !!document.querySelector('[data-screen="results"]'),
        };
      });
      if (last.results) break;
      if (photo && last.speed > 18) {
        await page.screenshot({ path: photo, type: 'jpeg', quality: 75 });
        photo = null;
      }
      assert.equal(last.track, index);
      let turn = Math.abs(last.error) < 0.065 ? 0 : -Math.sign(last.error);
      if (drift === 'ready' && last.speed > 20 && !last.boosting) {
        dir = turn || 1;
        drift = 'holding';
        await hold('Space', true);
      }
      if (drift === 'holding') {
        turn = dir;
        if (last.charged && !last.boosting) {
          await hold('Space', false);
          drift = 'released';
        }
      } else if (drift === 'released' && last.boosting) drift = 'paid';
      await hold('ArrowLeft', turn === -1);
      await hold('ArrowRight', turn === 1);
      steered ||= !!turn && last.speed > 3;
      await hold('ArrowUp', last.speed < (Math.abs(last.error) > 0.65 ? 16 : 35));
      if (controlsOnly && steered && ['paid', 'skip'].includes(drift)) break;
    }
    assert.ok(steered);
    assert.ok(['paid', 'skip'].includes(drift), 'expected a charged drift and release burst, got ' + drift);
  } finally {
    for (const key of [...inputs]) await hold(key, false);
  }
  return drift;
}
