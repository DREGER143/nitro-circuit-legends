import { readFile, readdir } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

// A deferred build carries the last listing until the generated project builds its own chunks.
// Assets have already been generated and bound, even if a previous dist is still present.
export async function runtimePrefetch(projectDir, built, previous) {
  const base = built ? join(projectDir, 'dist') : projectDir;
  const directory = built ? base : join(base, 'assets');
  const required = new Set(built ? [] : previous.required.filter(file => !file.startsWith('assets/')));
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile() || entry.name.endsWith('.map') || entry.name === 'build-inputs.json') continue;
    required.add(relative(base, join(entry.parentPath, entry.name)).split(sep).join('/'));
  }
  const { features } = JSON.parse(await readFile(join(projectDir, 'game.config.json'), 'utf8'));
  if (features.garage) required.add('js/garage.js');
  else required.delete('js/garage.js');
  return { required: [...required].sort(), optional: [] };
}
