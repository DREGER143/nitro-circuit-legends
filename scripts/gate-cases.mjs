import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { launchBrowser, serveDirectory, templateDir } from './v2-browser-support.mjs';

export const manifest = JSON.parse(await readFile(join(templateDir, 'template.json')));
export async function examples() {
  const files = (await readdir(join(templateDir, 'examples'))).filter((f) => f.endsWith('.game.json')).sort();
  if (!files.length) throw Error('No example games found');
  return files.map((file) => ({ name: file.slice(0, -10), file: join(templateDir, 'examples', file) }));
}
const saved = JSON.parse(await readFile(join(templateDir, 'game.config.json')));
export const defaultCase = { name: 'default', config: { seed: saved.seed } };
// Use playable courses at both limits of the switch matrix.
export const switchCases = [true, false].map(enabled => ({
  name: enabled ? 'all-on' : 'all-off',
  config: {
    seed: 17031,
    params: { environment: enabled ? 'volcano' : 'canyon', length: 'short', laps: enabled ? 2 : 1 },
    features: Object.fromEntries(manifest.features.map(({ id }) => [id, enabled])),
    levels: { generate: { params: { races: 1 } } },
  },
}));
export async function raceCases() {
  return [defaultCase, ...await examples(), ...switchCases];
}

export const playButton = (page) => page.getByRole('button', { name: /^(play|start race|start)$/i }).first();

// One browser per invocation, one generated project and server at a time.
export async function runCases(cases, { perf = false, port = Number(process.env.TRACK_GATE_PORT ?? 0), oneLap = false }, visit) {
  const scratch = await mkdtemp(join(tmpdir(), 'racing-gate-'));
  let browser;
  try {
    browser = await launchBrowser();
    for (const item of cases) {
      const dir = join(scratch, 'game');
      let file = item.file;
      if (!file || oneLap) {
        const config = file ? JSON.parse(await readFile(file)) : structuredClone(item.config);
        if (oneLap) {
          config.params = { ...config.params, laps: config.features?.ghost || config.features?.elimination ? 2 : 1 };
        }
        for (const [slot, image] of Object.entries(config.skin?.images ?? {})) {
          if (image) config.skin.images[slot] = resolve(file ? dirname(file) : templateDir, image);
        }
        file = join(scratch, 'case.json');
        await writeFile(file, JSON.stringify(config));
      }
      execFileSync(process.execPath, ['generate.mjs', '--config', file, '--no-trailer', '--out', dir], {
        cwd: templateDir,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      const host = await serveDirectory(join(dir, 'dist'), port, { isolated: perf });
      try {
        await visit({ browser, url: host.url, item, dir });
      } finally {
        await host.close();
      }
      await rm(dir, { recursive: true, force: true });
    }
  } finally {
    await browser?.close();
    await rm(scratch, { recursive: true, force: true });
  }
}
