import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { film } from './scripts/film.mjs';

await film({ templateDir: dirname(fileURLToPath(import.meta.url)), argv: process.argv.slice(2) });
