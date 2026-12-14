// The host bootstrap owns loading playdrop.js and reporting connection errors.
// Its eager WebKit shader hooks run synchronously before it exposes playdrop.init.
export async function waitForHostedLoader({ signal, timeoutMs = 4000, page = globalThis.window } = {}) {
  signal?.throwIfAborted();
  if (!Number.isFinite(timeoutMs) || timeoutMs < 0) throw new RangeError('Expected a finite loader timeout');
  if (!page) return 'standalone';
  const hosted = page.parent !== page || new URLSearchParams(page.location.search).has('playdrop_channel');
  if (!hosted) return 'standalone';
  const ua = page.navigator.userAgent;
  if (!/AppleWebKit\//.test(ua) || /Chrom(e|ium)\/|Android/.test(ua)) return 'other-engine';
  const ready = () => !!(page.__playdropParallelShaderBuild || page.playdrop?.init || page.PlayDrop?.init);
  if (ready()) return 'ready';

  return new Promise((resolve, reject) => {
    const deadline = performance.now() + timeoutMs;
    let timer;
    function finish(result) {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      page.removeEventListener('pagehide', cancel);
      if (result) resolve(result);
      else reject(signal?.reason ?? new DOMException('Page left during loader wait', 'AbortError'));
    }
    const cancel = () => finish(null);
    function check() {
      if (ready()) return finish('ready');
      const remaining = deadline - performance.now();
      if (remaining <= 0) return finish('timeout');
      timer = setTimeout(check, Math.min(16, remaining));
    }
    signal?.addEventListener('abort', cancel, { once: true });
    page.addEventListener('pagehide', cancel, { once: true });
    check();
  });
}
