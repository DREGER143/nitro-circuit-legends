import { BoxGeometry, Color, CylinderGeometry, Group, Mesh, PerspectiveCamera, PlaneGeometry, RingGeometry, Scene, type BufferGeometry } from 'three';
import type { Frame } from '../frame/frame';
import { mergeGeometries } from '../kit3d/geometry';
import { createLightRig } from '../kit3d/lights';
import { paintGeometry } from '../kit3d/materials';
import { renderFrame } from '../kit3d/renderer';
import type { CarViewDeps } from '../seams/cars';
import type { CarClass } from '../seams/ids';
import type { UiSkin } from '../seams/ui';
import type { GarageChoice } from './garage-choice';
import { carSpec } from './specs';
import { createCarView } from './view';

/** The race's renderer and parked model, lit by the same kit rig. The stand owns its meshes only while open. */
export function garageStand(frame: Frame, deps: Omit<CarViewDeps, 'parent'>, area: HTMLElement, kind: CarClass, skin: UiSkin) {
  const scene = new Scene();
  const shade = new Color(skin.colors.hudShade);
  const accent = new Color(skin.colors.hudAccent).getHex();
  scene.background = shade.clone();
  const lights = createLightRig(scene, frame.budget, {
    sky: 0xe5f4ff, ground: 0x9a9199, ambient: 0xfff4e8, sun: 0xfff3e1, fog: shade.getHex(),
  }, 4);
  lights.setSun(32, 62, 45);
  const deck = new Group();
  deck.name = 'garage-turntable';
  scene.add(deck);
  const car = createCarView({ ...deps, parent: deck });
  const camera = new PerspectiveCamera(30, 1, 0.1, 120);
  const geometry: BufferGeometry[] = [];
  const floor = paintGeometry(new PlaneGeometry(180, 180), shade.clone().lerp(new Color(0x52697a), 0.24).getHex());
  const ground = new Mesh(floor, deps.materials.lit);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.18;
  ground.receiveShadow = true;
  scene.add(ground);
  geometry.push(floor);
  // The platter is one metre in radius here. Scale the entire display to fit each body.
  function disc(radius: number, height: number, y: number, colour: number) {
    const geo = paintGeometry(new CylinderGeometry(radius, radius, height, 96), colour);
    geometry.push(geo);
    const mesh = new Mesh(geo, deps.materials.lit);
    mesh.position.y = y;
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    deck.add(mesh);
  }
  disc(0.975, 0.09, -0.115, 0x263743);
  disc(0.995, 0.018, -0.062, accent);
  disc(1, 0.055, -0.028, 0x586875);
  const ring = paintGeometry(new RingGeometry(0.922, 0.928, 96), 0xaec1c8);
  geometry.push(ring);
  const edge = new Mesh(ring, deps.materials.lit);
  edge.rotation.x = -Math.PI / 2;
  deck.add(edge);
  const ticks = Array.from({ length: 36 }, (_, i) => {
    const a = i * Math.PI / 18;
    return paintGeometry(new BoxGeometry(0.011, 0.003, 0.033), 0xdce7e9)
      .rotateY(a).translate(Math.sin(a) * 0.954, 0, Math.cos(a) * 0.954);
  });
  const markings = mergeGeometries(ticks);
  geometry.push(markings);
  deck.add(new Mesh(markings, deps.materials.lit));
  deck.rotation.y = -0.85;
  let hold = 0;
  return {
    show(choice: GarageChoice, variant: string) {
      const spec = carSpec(kind, variant);
      const radius = Math.hypot(spec.width, spec.length) * 0.56;
      car.prepare([{ seat: 0, class: kind, skin: '', variant, finish: choice }]);
      car.object.scale.setScalar(1 / radius);
      car.park(0, { x: 0, y: 0, z: 0, heading: 0 });
    },
    turn(angle: number) { deck.rotation.y += angle; hold = 1.3; },
    draw(dt: number) {
      if (hold > 0) hold -= dt;
      else deck.rotation.y += dt * 0.16;
      const r = area.getBoundingClientRect(), size = frame.size;
      if (r.width < 1 || r.height < 1) return;
      // Centre on the space left by the controls in either orientation. Keep the whole rim in sight.
      const distance = Math.max(3.05, 4.45 * r.height / r.width);
      camera.position.set(0, 0.18 + distance * 0.42, distance);
      camera.lookAt(0, 0.18, 0);
      camera.setViewOffset(r.width, r.height, -r.left, -r.top, size.width, size.height);
      camera.updateMatrixWorld();
      const renderer = frame.renderer;
      renderer.setViewport(0, 0, renderer.domElement.width, renderer.domElement.height);
      renderer.setScissorTest(false);
      renderFrame(renderer, scene, camera);
    },
    dispose() {
      car.dispose();
      for (const g of geometry) g.dispose();
      lights.sun.shadow.dispose();
      scene.clear();
      frame.release();
    },
  };
}
