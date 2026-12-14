// The render uniform struct in the city's field order (copied from gameplay_walk_drive_city src/city/shader-uniforms.ts),
// so the shared lit shaders are byte-identical to the city's and a browser reuses its cached pipelines.
import type Binding from "three/src/renderers/common/Binding.js";
import BindGroup from "three/src/renderers/common/BindGroup.js";
import WGSLNodeBuilder from "three/src/renderers/webgpu/nodes/WGSLNodeBuilder.js";

type Uniform = { name: string; getType(): string };
type CityBinding = Binding & { uniforms?: Uniform[] };
// Three r183 omits this private method from its type declarations.
interface GroupBuilder {
  bindingsIndexes: Record<string, { group: number }>;
  _getBindGroup(name: string, bindings: CityBinding[]): BindGroup;
}

let installed = false;

/** Keep the shadow and fog fields in the same WGSL and CPU buffer order for every street layout. */
export function installCityUniformOrder(): void {
  if (installed) return;
  const builder = WGSLNodeBuilder.prototype as unknown as GroupBuilder;
  const getGroup = builder._getBindGroup;
  builder._getBindGroup = function (name, bindings) {
    const shadowGroup = name === "render" && bindings.some(binding =>
      binding.uniforms?.some(field => field.name.startsWith("nodeUniform") && field.getType() === "mat4"));
    if (!shadowGroup) return getGroup.call(this, name, bindings);

    // The shared Three group sorts by global node allocation ID, which varies with the first street.
    for (const binding of bindings) {
      binding.uniforms?.sort((a, b) => a.name < b.name ? -1 : Number(a.name > b.name));
    }
    return new BindGroup(name, bindings, this.bindingsIndexes[name].group);
  };
  installed = true;
}
