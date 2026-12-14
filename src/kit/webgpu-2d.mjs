export { waitForHostedLoader } from './hosted-loader.mjs';

/** Each build starts in this turn. Results keep descriptor order, independent of completion order. */
export function buildRenderPipelines(device, descriptors) {
  if (!Array.isArray(descriptors) || !descriptors.length) throw new TypeError('Supply a nonempty pipeline descriptor array');
  const requests = descriptors.map(async descriptor => device.createRenderPipelineAsync(descriptor));
  return Promise.all(requests);
}

// A long-lived device has one loss handler. Disposing a level removes its scope immediately.
const deviceOwners = new WeakMap();

export function createGpuResources(device) {
  let record = deviceOwners.get(device);
  if (!record) {
    record = { lost: false, scopes: new Set() };
    deviceOwners.set(device, record);
    device.lost.then(() => {
      record.lost = true;
      for (const dispose of record.scopes) dispose();
    });
  }
  const slots = new Map();
  const assigned = new Set();
  let disposed = record.lost;
  function release(key) {
    const resource = slots.get(key);
    if (resource) {
      slots.delete(key);
      assigned.delete(resource);
      resource.destroy();
    }
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    record.scopes.delete(dispose);
    for (const key of slots.keys()) release(key);
  }
  if (!disposed) record.scopes.add(dispose);
  return {
    replace(key, resource) {
      if (disposed) {
        resource.destroy();
        throw new DOMException('GPU resource scope has ended', 'AbortError');
      }
      if (slots.get(key) === resource) return resource;
      if (assigned.has(resource)) throw new Error('GPU resource already belongs to another slot');
      release(key);
      slots.set(key, resource);
      assigned.add(resource);
      return resource;
    },
    release, dispose,
    get disposed() { return disposed; },
  };
}
