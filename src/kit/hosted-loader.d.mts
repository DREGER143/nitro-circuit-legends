export interface HostedLoaderOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  page?: Window;
}
export function waitForHostedLoader(options?: HostedLoaderOptions): Promise<'standalone' | 'other-engine' | 'ready' | 'timeout'>;
