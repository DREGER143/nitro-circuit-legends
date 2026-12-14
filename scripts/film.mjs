// Kit 2.3.0 owns capture, mux, audio/motion validation, local attachments and link handling.
import { constants } from 'node:fs';
import { access, cp, realpath, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCommand, runTrailer } from '../trailer-kit.mjs';

async function recorderBrowser(env) {
  let cli;
  for (const dir of env.PATH.split(delimiter)) {
    const bin = join(dir, 'playdrop');
    try { await access(bin, constants.X_OK); cli = await realpath(bin); break; } catch { /* continue PATH lookup */ }
  }
  const { chromium } = createRequire(cli)('playwright-core');
  return chromium.launchServer({
    channel: 'chromium', headless: false, host: '127.0.0.1',
    args: ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--disable-gpu-shader-disk-cache',
      '--autoplay-policy=no-user-gesture-required', '--app=about:blank'],
  });
}

export async function film(options) {
  let server;
  try {
    return await runTrailer({ ...options,
      execute: async (file, args, options = {}) => {
        const preflight = file === process.execPath && args[0]?.endsWith('/capture-preflight.mjs');
        const capture = file === 'playdrop' && args[0] === 'project' && args[1] === 'capture';
        if (!preflight && !capture) return runCommand(file, args, options);
        if (capture) {
          // The kit restores inline-HTML games after the CLI clears dist. Racing also has
          // split ES modules and generated assets. Keep those same bytes through the CLI build.
          const staged = options.cwd;
          await cp(join(staged, 'dist'), join(staged, '.trailer-runtime'), { recursive:true });
          await writeFile(join(staged, '.trailer-build.mjs'),
            "import { cp, copyFile } from 'node:fs/promises';\nawait cp('.trailer-runtime','dist',{recursive:true});\nawait copyFile('.trailer-entry.html','dist/index.html');\n");
        }
        const env = options.env ?? process.env;
        server ??= await recorderBrowser(env);
        const attach = fileURLToPath(new URL('./capture-connection.cjs', import.meta.url));
        return runCommand(file, args, { ...options, env: { ...env,
          RACING_CAPTURE_ENDPOINT: server.wsEndpoint(), RACING_CAPTURE_PID: String(server.process().pid),
          NODE_OPTIONS: [env.NODE_OPTIONS, '--require=' + JSON.stringify(attach)].filter(Boolean).join(' '),
        } });
      } });
  } finally { await server?.close(); }
}
