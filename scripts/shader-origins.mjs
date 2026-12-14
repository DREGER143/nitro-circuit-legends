// Diagnostic builds instrument Three in memory. Correlate the builder's stage text with the
// material and mesh allocation stacks; the actual hashes come from GPUDevice.createShaderModule.
import { SourceMap } from 'node:module';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const originPlugin = {
  name: 'shader-allocation-origins',
  setup(build) {
    build.onLoad(
      { filter: /\/three\/src\/(materials\/Material|objects\/Mesh|renderers\/common\/Pipelines)\.js$/ },
      async ({ path }) => {
        let source = await readFile(path, 'utf8');
        const hook = path.endsWith('/Pipelines.js')
          ? [
              'const nodeBuilderState = renderObject.getNodeBuilderState();',
              'window.shaderAudit.observe(renderObject,nodeBuilderState);',
            ]
          : [
              path.endsWith('/Mesh.js') ? 'this.isMesh = true;' : 'this.isMaterial = true;',
              'window.shaderAudit.allocations.set(this,new Error().stack);',
            ];
        if (!source.includes(hook[0])) throw Error('Three diagnostic site changed: ' + path.split('/three/').pop());
        return { contents: source.replace(hook[0], hook.join('\n')), loader: 'js' };
      },
    );
  },
};

export function observeShaders() {
  Error.stackTraceLimit = 32;
  const allocations = new WeakMap(),
    origins = new Map();
  window.shaderAudit = {
    modules: 0,
    texts: new Set(),
    allocations,
    origins,
    api: new Map(),
    observe({ material, object }, { vertexShader, fragmentShader }) {
      const detail = JSON.stringify([allocations.get(material), allocations.get(object), material.type, object.type]);
      for (const code of [vertexShader, fragmentShader]) {
        if (!origins.has(code)) origins.set(code, new Set());
        origins.get(code).add(detail);
      }
    },
  };
  const create = GPUDevice.prototype.createShaderModule;
  GPUDevice.prototype.createShaderModule = function (descriptor) {
    window.shaderAudit.modules++;
    window.shaderAudit.texts.add(descriptor.code);
    if (!window.shaderAudit.api.has(descriptor.code)) window.shaderAudit.api.set(descriptor.code, new Error().stack);
    return create.call(this, descriptor);
  };
}

export function mapOrigins(dir) {
  const maps = new Map(),
    stacks = new Map();
  async function frames(stack) {
    if (stacks.has(stack)) return stacks.get(stack);
    const app = [],
      lib = [];
    for (const match of (stack ?? '').matchAll(/\/js\/([\w-]+\.js):(\d+):(\d+)/g)) {
      const [, file, line, col] = match;
      if (!maps.has(file))
        maps.set(file, new SourceMap(JSON.parse(await readFile(join(dir, 'dist/js', file + '.map')))));
      const entry = maps.get(file).findEntry(Number(line) - 1, Number(col) - 1);
      const src = entry.originalSource;
      if (!src) continue;
      const path = src.replace(/^(?:\.\.\/)+/, '');
      if (path.startsWith('src/')) app.push(path + ':' + (entry.originalLine + 1));
      else if (path.includes('three/src/'))
        lib.push(path.slice(path.indexOf('three/src/')) + ':' + (entry.originalLine + 1));
    }
    const sites = [...new Set([...lib.slice(0, 3), ...app.slice(0, 5)])];
    stacks.set(stack, sites);
    return sites;
  }
  return async (rows) => {
    const result = new Set();
    for (const row of rows) {
      const [material, mesh, type, object] = JSON.parse(row);
      result.add(JSON.stringify({ material: await frames(material), mesh: await frames(mesh), type, object }));
    }
    return [...result].sort().map((s) => JSON.parse(s));
  };
}
