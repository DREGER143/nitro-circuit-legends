import { runtimePrefetch } from './scripts/write-prefetch.mjs';
import { createRequire } from 'node:module';
import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

function audit(metafile) {
  const roots = new Set(), backends = new Set();
  for (const output of Object.values(metafile.outputs)) {
    for (const [name, { bytesInOutput }] of Object.entries(output.inputs)) {
      if (!bytesInOutput) continue;
      if (/\/three\/build\/|\/renderers\/WebGLRenderer\.js$/.test(name))
        throw Error('Duplicate three build or legacy renderer: ' + name);
      const source = name.match(/^(.*\bthree\/src)\/(.*)$/);
      if (!source) continue;
      roots.add(source[1]);
      if (/^renderers\/(webgpu\/WebGPUBackend|webgl-fallback\/WebGLBackend)\.js$/.test(source[2])) backends.add(source[2]);
    }
  }
  if (roots.size !== 1 || backends.size !== 2) throw Error('Expected both rendering backends in one three source tree');
}

export async function buildProject({ dependencyRoot = root, diagnosticPlugin } = {}) {
  const require = createRequire(join(dependencyRoot, 'package.json'));
  const modules = join(root, 'node_modules');
  // Chunk names depend on esbuild's module paths. A staged generation and a normal
  // build must both see dependencies under this project's node_modules.
  const linkModules = !existsSync(modules);
  if (linkModules) symlinkSync(realpathSync(join(dependencyRoot, 'node_modules')), modules, 'dir');
  try {
    await bundle(require('esbuild'), modules, diagnosticPlugin);
  } finally {
    if (linkModules) unlinkSync(modules);
  }
}

async function bundle(esbuild, modules, diagnosticPlugin) {
  const three = join(modules, 'three/src');
  const template = readFileSync(join(root, 'index.html'), 'utf8');
  if (template.split('<!-- APP_SCRIPT -->').length !== 2) throw Error('Expected one script placeholder');
  const notices = ['DONOR-LICENSE', 'SPHERE-KIT-LICENSE', 'THREE-LICENSE', 'FFLATE-LICENSE']
    .map(name => {
      const license = readFileSync(join(root, 'vendor', name), 'utf8');
      return name === 'FFLATE-LICENSE' ? 'fflate\n' + license : license;
    }).join('\n\n');

  // The listing's name for a game with no title of its own. Only the name is written into the bundle: the
  // catalogue's prefetch list names the bundle's files, so bundling the catalogue would change every rebuild.
  const cataloguePath = join(root, 'catalogue.json');
  const listing = existsSync(cataloguePath) ? JSON.parse(readFileSync(cataloguePath, 'utf8')).apps?.[0] : null;
  const listingName = typeof listing?.displayName === 'string' ? listing.displayName.replace(/\s+Template$/, '').trim() : '';

  const result = await esbuild.build({
    absWorkingDir: root,
    define: {
      __LISTING_NAME__: JSON.stringify(listingName),
      __RACE_BOARDS__: JSON.stringify((listing?.challenge && listing.leaderboards)?.filter(b => b.status !== 'RETIRED').map(b => b.key) ?? []),
      __RACE_CHALLENGE__: JSON.stringify(listing?.challenge?.leaderboard ?? null),
    },
    entryPoints: { game: 'src/main.ts', renderer: 'src/kit3d/webgl.ts', garage: 'src/garage.ts' },
    bundle: true, splitting: true, format: 'esm', target: 'es2022',
    outdir: 'dist/js', chunkNames: 'shared-[hash]', minify: true, metafile: true, write: false,
    sourcemap: diagnosticPlugin ? 'external' : false,
    preserveSymlinks: true,
    nodePaths: [modules],
    loader: { '.css': 'text', '.woff2': 'dataurl', '.png': 'dataurl' },
    banner: { js: '/*\n' + notices.replace(/\*\//g, '* /') + '\n*/' },
    plugins: [{
      name: 'single-three-runtime',
      setup(builder) {
        const entries = { three: 'Three.js', 'three/webgpu': 'Three.WebGPU.js', 'three/tsl': 'Three.TSL.js' };
        builder.onResolve({ filter: /^three(?:\/(?:webgpu|tsl|src\/.*))?$/ }, ({ path }) => ({
          path: join(three, entries[path] ?? path.slice('three/src/'.length)),
        }));
      },
    }, ...(diagnosticPlugin ? [diagnosticPlugin] : [])],
  });
  audit(result.metafile);
  const dist = join(root, 'dist');
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(join(dist, 'js'), { recursive: true });
  for (const file of result.outputFiles) writeFileSync(file.path, file.contents);
  if (existsSync(join(root, 'assets'))) cpSync(join(root, 'assets'), join(dist, 'assets'), { recursive: true });
  writeFileSync(join(dist, 'index.html'), template.replace('<!-- APP_SCRIPT -->', '<script type="module" src="js/game.js"></script>'));
  console.log('Built dist/index.html with WebGPU and WebGL 2 from one three runtime');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await buildProject();
  // Exported games have shed the maintainer scripts. Their next build may change chunk hashes.
  if (!JSON.parse(readFileSync(join(root, 'package.json'))).playdrop?.maintainerScripts) {
    const path = join(root, 'catalogue.json');
    const catalogue = JSON.parse(readFileSync(path));
    catalogue.apps[0].prefetch = await runtimePrefetch(root, true);
    writeFileSync(path, JSON.stringify(catalogue, null, 2) + '\n');
  }
}
