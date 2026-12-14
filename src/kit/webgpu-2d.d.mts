export { waitForHostedLoader } from './hosted-loader.mjs';
export function buildRenderPipelines(device: GPUDevice, descriptors: readonly GPURenderPipelineDescriptor[]): Promise<GPURenderPipeline[]>;
export interface GpuResources {
  replace<T extends { destroy(): void }>(key: string, resource: T): T;
  release(key: string): void;
  dispose(): void;
  readonly disposed: boolean;
}
export function createGpuResources(device: GPUDevice): GpuResources;
