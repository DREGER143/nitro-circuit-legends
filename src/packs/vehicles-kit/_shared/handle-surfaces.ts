// Own the materials, lamp tints and shadow casters that differ between articulated instances.
import { Mesh, MeshBasicMaterial, MeshStandardMaterial, type BufferGeometry, type Object3D, type SkinnedMesh } from "three";
import { channels, lampGain, lampBits, lampColor, lampPhase, type LampState } from "./lamps";
import type { Lamp } from "./design";
import type { batchLenses } from "./lens-batches";
import { paneCoverage } from "./modeling";
import { coveredMaterial, fleetSurface } from "./fleet-glass";
import { burnt } from "./collision-finish";

export class HandleSurfaces {
  private readonly casters: Mesh[] = [];
  private readonly glazing: MeshStandardMaterial[] = [];
  private readonly paints: MeshStandardMaterial[] = [];
  private readonly lights: MeshBasicMaterial[][] = channels.map(() => []);
  private lampMaterial?: MeshBasicMaterial;
  private lampGeometry?: BufferGeometry;
  private lenses?: ReturnType<typeof batchLenses>;
  private bits = 0;
  private phase = 0;
  private applied = -1;
  private appliedPhase = -1;
  private wrecked = false;

  constructor(
    private paint: string,
    private detailedShadows: boolean,
    private readonly daylight: boolean
  ) {}

  shadowDetail(detailed: boolean) {
    if (this.detailedShadows === detailed) return;
    this.detailedShadows = detailed;
    for (const mesh of this.casters) mesh.castShadow = detailed;
  }

  setPaint = (hex: string) => {
    this.paint = hex;
    for (const material of this.paints) material.color.set(this.wrecked ? burnt : hex);
  };

  private prepare = (node: Object3D) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    if (mesh.castShadow && mesh.name !== "glass") {
      this.casters.push(mesh);
      mesh.castShadow = this.detailedShadows;
    }
    const source = mesh.material as MeshStandardMaterial | MeshBasicMaterial;
    if (node.name === "glass") {
      const pane = (source as MeshStandardMaterial).clone();
      pane.opacity = mesh.geometry.userData.paneCoverage ?? paneCoverage;
      pane.alphaToCoverage = true;
      mesh.material = pane;
      mesh.castShadow = mesh.receiveShadow = false;
      this.glazing.push(pane);
    } else if (node.name === "paint") {
      const paint = (source as MeshStandardMaterial).clone();
      paint.alphaToCoverage = true;
      this.paints.push(paint);
      mesh.material = paint;
    } else if (node.name === "light") {
      // Individual circuit lenses keep their kit glow uniform. The mounted batch owns the fade.
      const group = node.parent!;
      const channel = channels.indexOf((group.userData.circuit ?? group.name) as Lamp);
      if (channel >= 0) {
        const light = (source as MeshBasicMaterial).clone();
        this.lights[channel].push(light);
        mesh.material = light;
      }
    } else {
      // Normal play and both sides of a handover use the same opacity input.
      mesh.material = coveredMaterial(source);
      if (node.name === "lit" && !(mesh as SkinnedMesh).isSkinnedMesh) {
        mesh.geometry = fleetSurface(mesh.geometry);
      } else if (node.name === "lamps") {
        this.lampMaterial = (mesh.material as MeshBasicMaterial).clone();
        this.lampMaterial.color.setScalar(lampGain);
        mesh.material = this.lampMaterial;
        this.lampGeometry = mesh.geometry.clone();
        const colors = this.lampGeometry.attributes.color;
        for (let i=0; i<colors.array.length; i++) colors.array[i] /= lampGain;
        mesh.geometry = this.lampGeometry;
      }
    }
  };

  bind(root: Object3D, lenses: ReturnType<typeof batchLenses> | undefined, wrecked: boolean) {
    this.lenses = lenses;
    this.wrecked = wrecked;
    root.traverse(this.prepare);
    this.setPaint(this.paint);
    this.applied = -1;
    this.applyLights();
  }

  private applyLights() {
    if (this.applied === this.bits && this.appliedPhase === this.phase) return;
    this.lenses?.update(this.bits, this.phase);
    const ranges = this.lampGeometry?.userData.lampRanges as
      | Partial<Record<Lamp, [number, number]>>
      | undefined;
    for (const [i, channel] of channels.entries()) {
      const color = lampColor(i, this.bits, this.phase, this.daylight);
      for (const material of this.lights[i]) material.color.copy(color);
      const range = ranges?.[channel];
      if (!range || !this.lampGeometry) continue;
      const attr = this.lampGeometry.attributes.color;
      const shades=this.lampGeometry.userData.lampShades;
      for (let k = range[0]; k < range[0] + range[1]; k++) {
        const gain=shades?.[Math.floor(k/3)] ?? 1;
        attr.setXYZ(k, color.r*gain/lampGain, color.g*gain/lampGain, color.b*gain/lampGain);
      }
      attr.needsUpdate = true;
    }
    this.applied = this.bits;
    this.appliedPhase = this.phase;
  }

  setLamps = (state: LampState) => {
    this.bits = lampBits(state);
    this.applyLights();
  };

  tick = (seconds: number) => {
    this.phase = lampPhase(seconds);
    this.applyLights();
  };

  release() {
    this.lenses?.dispose();
    this.lenses = undefined;
    this.lampMaterial?.dispose();
    this.lampMaterial = undefined;
    this.lampGeometry?.dispose();
    this.lampGeometry = undefined;
    for (const group of [this.glazing, this.paints, ...this.lights]) {
      for (const material of group) material.dispose();
      group.length = 0;
    }
    this.casters.length = 0;
  }
}
