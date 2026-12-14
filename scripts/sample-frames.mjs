// Runs inside Playwright. Sample only the public capture telemetry after actual draws.
export function sampleFrames(limit) {
  // Time actual fixed steps in the local diagnostics harness. The prototype also covers
  // replacement Race instances on course changes. Restore it when the window ends.
  const prototype = Object.getPrototypeOf(window.__CORE__.race);
  const originalStep = prototype.step;
  const stepTimes = [], frameTimes = [];
  prototype.step = function(dt, controls) {
    const start = performance.now();
    const value = originalStep.call(this, dt, controls);
    stepTimes.push(performance.now() - start);
    return value;
  };
  function distribution(samples) {
    samples.sort((a, b) => a - b);
    const percentile = fraction => samples[Math.max(0, Math.ceil(samples.length * fraction) - 1)];
    return { samples: samples.length, median: percentile(0.5), p95: percentile(0.95) };
  }
  let previous,
    frames = 0,
    intervals = 0,
    onTime = 0,
    missed = 0,
    ticks = 0;
  let simMs = 0,
    renderMs = 0,
    triangles = 0,
    draws = 0,
    handle;
  let peak;
  const start = performance.now();
  function sample() {
    const frame = window.__listingCapture.readFrame();
    if (frame && frame.sequence !== previous?.sequence) {
      if (previous) {
        intervals++;
        frameTimes.push(frame.time - previous.time);
        if (frame.time - previous.time <= limit + 0.0001) onTime++;
        missed += frame.sequence - previous.sequence - 1;
      }
      frames++;
      ticks += frame.ticks;
      simMs += frame.simMs;
      renderMs += frame.renderMs;
      if (frame.triangles > triangles) {
        triangles = frame.triangles;
        const ui = document.querySelector('.ru-menu[data-screen]')?.dataset.screen;
        const countdown = document.querySelector('.ru-count:not([hidden])')?.dataset.step;
        peak = {
          seconds: +(Math.max(0, frame.time - start) / 1000).toFixed(2),
          race: frame.trackIndex + 1,
          phase: ui || countdown || 'racing',
          place: document.querySelector('.ru-position')?.dataset.place,
          kmh: Math.round(frame.speed * 3.6),
          draws: frame.draws,
        };
      }
      draws = Math.max(draws, frame.draws);
      previous = frame;
    }
    handle = requestAnimationFrame(sample);
  }
  sample();
  return {
    stop() {
      cancelAnimationFrame(handle);
      prototype.step = originalStep;
      return {
        frames,
        fixedStepMs: distribution(stepTimes),
        frameIntervalMs: distribution(frameTimes),
        peak,
        missed,
        intervals,
        onTime,
        onTimeShare: onTime / intervals,
        ticks,
        simMs: simMs / frames,
        renderMs: renderMs / frames,
        triangles,
        draws,
      };
    },
  };
}
