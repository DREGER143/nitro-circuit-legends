// One owner even when two independent bundles import a vendored copy on the same page.
const owner = Symbol.for('playdrop.kit.page-audio.v1');
const activationEvents = ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click'];
const maxVoices = 24;
const maxStartsPer100ms = 12;

function disconnect(node) {
  try { node.disconnect(); } catch { /* A game or the OS already retired the node. */ }
}

/** Install before showing Start. Reading this object never constructs a context. */
export function getPageAudio(page = window) {
  if (page[owner]) return page[owner];
  const doc = page.document;
  let captures = 0;
  let context = null, mix = null, output = null, pending = null;
  let hostMuted = false, muted = false, volume = 1, parked = false, disposed = false;
  const levels = new Set(), voices = new Set(), starts = [];

  function audible() {
    return !hostMuted && !muted && volume > 0;
  }
  function allowed() {
    return !disposed && !parked && !doc.hidden && (captures > 0 || audible());
  }
  function silence() {
    for (const stop of voices) stop();
  }
  // Issue resume synchronously in the activation handler. A pending resume may resolve *after*
  // hide/mute and its suspend. Re-read policy after each settlement, including stale operations.
  function reconcile() {
    if (!context || disposed || context.state === 'closed') return Promise.resolve();
    const run = allowed();
    output.gain.value = run && audible() ? volume : 0;
    if (!run) silence();
    if (pending?.run === run) return pending.promise;
    if (!pending && context.state === (run ? 'running' : 'suspended')) return Promise.resolve();
    const operation = { run };
    pending = operation;
    function settled() {
      if (pending === operation) pending = null;
      if (!disposed && run !== allowed()) return reconcile();
    }
    try {
      operation.promise = Promise.resolve(run ? context.resume() : context.suspend()).then(settled, settled);
    } catch {
      operation.promise = Promise.resolve(settled());
    }
    return operation.promise;
  }
  function stateChanged() {
    if (context?.state !== 'running') silence();
    else if (!allowed()) void reconcile();
  }
  function unlock(event) {
    const trusted = event
      ? event instanceof page.Event && event.isTrusted && activationEvents.includes(event.type)
      : page.navigator?.userActivation?.isActive;
    if (!trusted || !allowed()) return Promise.resolve();
    ensureContext();
    return reconcile();
  }
  function ensureContext() {
    if (context) return;
    const Audio = page.AudioContext ?? page.webkitAudioContext;
    if (!Audio) return;
    context = new Audio();
    mix = context.createGain();
    output = context.createGain();
    output.gain.value = allowed() && audible() ? volume : 0;
    mix.connect(output);
    output.connect(context.destination);
    context.addEventListener('statechange', stateChanged);
  }
  // Capture is an explicit activation of the mix. The hooks resume it and release this
  // interest on every stop or failed start. Speaker policy still applies during a take.
  async function getCaptureMix() {
    if (disposed) throw new Error('audio: page mixer is disposed');
    if (parked) throw new Error('audio: page mixer is parked');
    if (doc.hidden) throw new Error('audio: document is hidden');
    // Finish an outstanding policy transition before the recorder requests its single resume.
    if (pending?.run === false) { await pending.promise; return getCaptureMix(); }
    ensureContext();
    captures++;
    let released = false;
    return {
      context,
      output: mix,
      release() {
        if (released) return;
        released = true;
        captures--;
        if (!allowed()) void reconcile();
      },
    };
  }

  function level() {
    if (disposed) throw new Error('Page audio is disposed');
    const cleanups = new Set(), playing = new Set();
    let closed = false;
    function own(cleanup) {
      let live = true;
      const release = () => {
        if (!live) return;
        live = false;
        cleanups.delete(release);
        cleanup();
      };
      if (closed) release();
      else cleanups.add(release);
      return release;
    }
    const scope = {
      own,
      listen(target, type, listener, options) {
        target.addEventListener(type, listener, options);
        return own(() => target.removeEventListener(type, listener, options));
      },
      timeout(callback, ms) {
        const timer = page.setTimeout(() => { cancel(); callback(); }, ms);
        const cancel = own(() => page.clearTimeout(timer));
        return cancel;
      },
      play(build) {
        if (closed || !allowed() || !context || voices.size >= maxVoices) return null;
        if (context.state !== 'running' && !pending?.run) return null;
        const now = performance.now();
        while (starts.length && now - starts[0] >= 100) starts.shift();
        if (starts.length >= maxStartsPer100ms) return null;
        starts.push(now);
        const nodes = new Set(), sources = new Set();
        function stop() {
          if (!voices.delete(stop)) return;
          playing.delete(stop);
          for (const source of sources) {
            source.removeEventListener('ended', ended);
            try { source.stop(); } catch { /* Already ended or never started. */ }
          }
          for (const node of nodes) disconnect(node);
          sources.clear();
          nodes.clear();
        }
        function ended(event) {
          const source = event.currentTarget;
          sources.delete(source);
          disconnect(source);
          nodes.delete(source);
          if (!sources.size) stop();
        }
        voices.add(stop);
        playing.add(stop);
        try {
          build(context, mix, {
            node(node) { nodes.add(node); return node; },
            source(source) {
              nodes.add(source);
              sources.add(source);
              source.addEventListener('ended', ended, { once: true });
              return source;
            },
          });
          if (!sources.size) stop();
          return stop;
        } catch (error) {
          stop();
          throw error;
        }
      },
      dispose() {
        if (closed) return;
        closed = true;
        levels.delete(scope);
        for (const stop of playing) stop();
        const errors = [];
        for (const release of cleanups) {
          try { release(); } catch (error) { errors.push(error); }
        }
        if (errors.length) throw new AggregateError(errors, 'Level audio cleanup failed');
      },
    };
    levels.add(scope);
    return scope;
  }
  function onHide(event) {
    if (event.persisted) { parked = true; void reconcile(); }
    else void audio.dispose();
  }
  function onShow() { parked = false; void reconcile(); }
  const audio = {
    get context() { return context; },
    get output() { return output; },
    get preMuteBus() { return mix; },
    getCaptureMix, unlock, level,
    setHostMuted(value) { hostMuted = !!value; return reconcile(); },
    setMuted(value) { muted = !!value; return reconcile(); },
    setVolume(value) {
      if (!Number.isFinite(value)) throw new TypeError('Volume must be finite');
      volume = Math.max(0, Math.min(1, value));
      return reconcile();
    },
    async dispose() {
      if (disposed) return;
      disposed = true;
      for (const type of activationEvents) page.removeEventListener(type, unlock, true);
      doc.removeEventListener('visibilitychange', reconcile);
      page.removeEventListener('pagehide', onHide);
      page.removeEventListener('pageshow', onShow);
      const errors = [];
      for (const scope of levels) {
        try { scope.dispose(); } catch (error) { errors.push(error); }
      }
      context?.removeEventListener('statechange', stateChanged);
      if (mix) disconnect(mix);
      if (output) disconnect(output);
      const closing = context;
      context = mix = output = pending = null;
      if (closing && closing.state !== 'closed') await closing.close();
      if (errors.length) throw new AggregateError(errors, 'Page audio cleanup failed');
    },
  };
  Object.defineProperty(page, owner, { value: audio });
  for (const type of activationEvents) page.addEventListener(type, unlock, { capture: true, passive: true });
  doc.addEventListener('visibilitychange', reconcile);
  page.addEventListener('pagehide', onHide);
  page.addEventListener('pageshow', onShow);
  return audio;
}
