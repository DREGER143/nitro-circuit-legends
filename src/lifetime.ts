const historyWindows = new WeakSet();
/** Own startup resources before the first await; late resources are closed immediately. */
export function createLifetime(win = typeof window === 'undefined' ? globalThis : window) {
  let disposed = false;
  const cleanups: (() => void)[] = [];
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    win.removeEventListener?.('pagehide', dispose);
    for (const close of cleanups.splice(0).reverse()) close();
  };
  win.addEventListener?.('pagehide', dispose, { once: true });
  if (!historyWindows.has(win)) {
    historyWindows.add(win);
    win.addEventListener?.('pageshow', event => { if (event.persisted) win.location?.reload(); });
  }
  return {
    get disposed() { return disposed; },
    own(close: () => void) { if (disposed) close(); else cleanups.push(close); },
    check() { if (disposed) { const error = new Error('Page closed during startup'); error.name = 'AbortError'; throw error; } },
    dispose,
  };
}
