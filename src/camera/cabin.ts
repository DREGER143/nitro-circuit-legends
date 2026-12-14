import { BufferGeometry, DoubleSide, Matrix4, Mesh, type Material, MeshStandardMaterial, type Object3D, Vector3 } from 'three';
import type { Driver } from '../cars/driver';
import { vehicleOf } from '../cars/specs';
import { vehicleInfo } from '../packs/vehicles-kit/_shared/catalogue';
import type { CarSpec } from '../seams/cars';

const HALF_FOV = Math.tan(29 * Math.PI / 180);

// First-person fittings for the driver's draw. Other panes use the pack's original surfaces.
export class Cabin {
  private surfaces: { mesh: Mesh; outer: Material; inner: Material }[] = [];
  private lining?: { mesh: Mesh; outer: BufferGeometry; inner: BufferGeometry };
  private wheelVertices: { index: number; z: number }[] = [];
  private controls: Matrix4;
  private advance = 0;
  private driver?: Driver;
  private eye: Vector3;
  readonly pitch: number;

  constructor(car: Object3D, spec: CarSpec) {
    const [x, y, z] = spec.seat;
    const rally = spec.variant === 'rally';
    // Sit higher behind the rally lamps. Mirror the inboard offset for the right-hand seat.
    const supercar = spec.variant === 'supercar';
    const inboard = rally ? 0.072 : supercar ? 0.16 : 0.122;
    const forward = rally ? 0.26 : supercar ? 0.27 : 0.301;
    this.eye = new Vector3(x - Math.sign(x) * inboard, y + (rally ? 0.92 : 0.845), z + forward);
    this.pitch = rally ? -0.018 : ['muscle', 'fastback', 'supercar'].includes(spec.variant) ? 0.015 : 0.06;

    const info = vehicleInfo(vehicleOf(spec.variant)!);
    if (!('steeringWheel' in info)) throw new Error('Missing steering wheel for ' + spec.variant);
    const wheel = new Vector3().fromArray(info.steeringWheel.placement.position);
    const radius = info.steeringWheel.radius;
    const glass = info.windows.find(w => w.kind === 'windscreen');
    const rail = new Vector3();
    // Fit the original rim and the posed arms together. Centre the rim 82% down a desktop frame.
    const depth = 0.225;
    const grip = this.eye.clone();
    grip.x += Math.sign(x) * 0.014;
    grip.y -= depth * Math.tan(this.pitch + Math.atan(0.64 * HALF_FOV));
    grip.z += depth;
    this.controls = new Matrix4().makeTranslation(grip)
      .multiply(new Matrix4().makeRotationX(-0.45))
      .multiply(new Matrix4().makeScale(0.25, 0.25, 0.25))
      .multiply(new Matrix4().makeTranslation(wheel.clone().negate()));

    car.traverse(mesh => {
      if (!(mesh instanceof Mesh) || !['lit', 'trim', 'paint'].includes(mesh.name)) return;
      const outer = mesh.material as Material;
      const inner = outer.clone();
      inner.side = DoubleSide;
      if (mesh.name !== 'paint' && inner instanceof MeshStandardMaterial) inner.color.multiplyScalar(1.65);
      this.surfaces.push({ mesh, outer, inner });
      if (mesh.name !== 'lit') return;

      const geometry = mesh.geometry.clone();
      const positions = geometry.getAttribute('position'), normals = geometry.getAttribute('normal');
      const colors = geometry.getAttribute('color');
      const v = new Vector3();
      for (let i = 0; i < positions.count; i++) {
        v.fromBufferAttribute(positions, i);
        if (glass) {
          // Narrow the deep lining along the two sloping edges of the measured windscreen.
          const [top, , , base] = glass.corners;
          const along = (v.z - top[2]) / (base[2] - top[2]);
          if (along >= -0.002 && along <= 1.002) {
            rail.set(Math.sign(v.x) * (top[0] + along * (base[0] - top[0])), top[1] + along * (base[1] - top[1]), v.z);
            if (v.distanceToSquared(rail) < 0.14 ** 2) {
              v.lerp(rail, 0.80);
              positions.setXYZ(i, v.x, v.y, v.z);
              continue;
            }
          }
        }
        // The pack batches the tilted rim, hub and column into the lit surfaces.
        if (Math.abs(v.x - wheel.x) > radius + 0.025 || Math.abs(v.y - wheel.y) > radius + 0.005 || Math.abs(v.z - wheel.z) > 0.10) continue;
        v.applyMatrix4(this.controls);
        positions.setXYZ(i, v.x, v.y, v.z);
        this.wheelVertices.push({ index: i, z: v.z });
        v.fromBufferAttribute(normals, i).transformDirection(this.controls);
        normals.setXYZ(i, v.x, v.y, v.z);
        colors.setXYZ(i, colors.getX(i) + 0.035, colors.getY(i) + 0.035, colors.getZ(i) + 0.035);
      }
      this.lining = { mesh, outer: mesh.geometry, inner: geometry };
    });
  }

  /** A stable mount until the driver leans past it. Keep the controls in frame through that lean. */
  placeEye(out: Vector3) {
    const advance = Math.max(0, out.z - this.eye.z);
    out.copy(this.eye);
    out.z += advance;
    if (Math.abs(advance - this.advance) < 0.0001) return;
    this.controls.elements[14] += advance - this.advance;
    this.advance = advance;
    const positions = this.lining?.inner.getAttribute('position');
    if (positions) {
      for (const vertex of this.wheelVertices) positions.setZ(vertex.index, vertex.z + advance);
      positions.needsUpdate = true;
    }
  }

  halfHeight(aspect: number) {
    return Math.max(HALF_FOV, 0.55 / aspect);
  }

  inside(driver?: Driver) {
    for (const surface of this.surfaces) surface.mesh.material = driver ? surface.inner : surface.outer;
    if (this.lining) this.lining.mesh.geometry = driver ? this.lining.inner : this.lining.outer;
    this.driver?.cockpitArms(null);
    this.driver = driver;
    driver?.cockpitArms(this.controls);
  }

  dispose() {
    this.inside();
    for (const surface of this.surfaces) surface.inner.dispose();
    this.lining?.inner.dispose();
  }
}
