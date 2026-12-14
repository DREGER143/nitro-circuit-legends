// The cars turntable: the car, effect and sound views driven by scripted frames, in the game's renderer, light and
// materials, without the simulation. A development page only; nothing here ships in a game.
//   ?scenario=grid|pack|steer|drift|boost|hit|items|jump|finish  &class=kart|regular|scifi|mix  &variant=0..3
//   &cam=chase|side|front|orbit|top  &t=<seconds: freeze there>  &grid=8
// window.tt.at(t) renders the moment t of the scenario (stepping the views at 60 Hz from 0), for captures.
import { Color, Mesh, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, Vector3, CircleGeometry } from "three";
import { createWebGPURenderer, createWebGLBackend } from "../../src/kit3d/webgl";
import { resizeToBudget, renderFrame } from "../../src/kit3d/renderer";
import { selectBudget } from "../../src/kit3d/budget";
import { createMaterialSet, paintGeometry } from "../../src/kit3d/materials";
import { createLightRig } from "../../src/kit3d/lights";
import { createSky, GOLDEN_HOUR_SKY } from "../../src/kit3d/sky";
import { PackLoader, type PackModule } from "../../src/kit3d/packs";
import { AvatarSystem } from "../../src/kit3d/avatar";
import { warmUpScene } from "../../src/kit3d/warm-up";
import { modules as racers } from "../../src/packs/racers-kit/index";
import { modules as vehicles } from "../../src/packs/vehicles-kit/index";
import { createCarView } from "../../src/cars/view";
import { createFx } from "../../src/fx/index";
import { createPodium } from "../../src/cars/podium";
import { driverSkinUrls } from "../../src/cars/skins";
import type { CarsFrame, RaceAudio } from "../../src/seams/cars";
import { createAudio } from "../../src/audio/index";
import type { CarClass } from "../../src/seams/ids";
import { frameAt, SCENARIOS, type Scenario, type Setup } from "./scenarios";

const params = new URLSearchParams(location.search);
const setup: Setup = {
  scenario: (SCENARIOS as readonly string[]).includes(params.get("scenario") ?? "") ? (params.get("scenario") as Scenario) : "pack",
  classes: (params.get("class") as CarClass | "mix") ?? "mix",
  variant: Number(params.get("variant") ?? 0),
  grid: Number(params.get("grid") ?? 8),
  ghost: params.get("ghost") === "1",
  item: (params.get("item") as Setup["item"]) ?? undefined,
};
let cam = params.get("cam") ?? (setup.scenario === "grid" || setup.scenario === "finish" ? "grid" : "chase");
const mobile = params.get("tier") === "mobile";

const container = document.getElementById("app")!;
// ?webgl=1 allows the WebGL 2 fallback; ?webgl=force hides WebGPU so the fallback is what draws.
if (params.get("webgl") === "force") Object.defineProperty(navigator, "gpu", { value: undefined, configurable: true });
const renderer = await createWebGPURenderer(container, { antialias: !mobile, getFallback: params.get("webgl") ? createWebGLBackend : undefined });
const budget = selectBudget("auto", mobile);
const scene = new Scene();
const materials = createMaterialSet();
const lights = createLightRig(scene, budget, { sky: 0x9cc8f0, ground: 0x6b5b45, ambient: 0xfff1de, sun: 0xfff0d8, fog: 0xffe6cc }, 60);
const sky = createSky(scene, materials, new Vector3(45, 75, 38), GOLDEN_HOUR_SKY, { radius: 900 });

// Ground: asphalt apron with painted lines over grass, so scale and contact read.
const grass = paintGeometry(new CircleGeometry(400, 48).rotateX(-Math.PI / 2), 0x5f8f3e);
scene.add(new Mesh(grass, materials.lit));
const asphalt = new Mesh(paintGeometry(new CircleGeometry(80, 64).rotateX(-Math.PI / 2).translate(0, 0.01, 0), 0x55585e), materials.lit);
asphalt.receiveShadow = true;
scene.add(asphalt);
for (let i = -3; i <= 3; i++) {
  const line = new Mesh(paintGeometry(new PlaneGeometry(0.15, 120).rotateX(-Math.PI / 2).translate(i * 3.8, 0.02, -30), 0xe8e4da), materials.unlit);
  scene.add(line);
}

const loader = new PackLoader(materials, { ...(racers as Record<string, PackModule>), ...(vehicles as unknown as Record<string, PackModule>) });
const avatars = await AvatarSystem.loadFromUrls(driverSkinUrls("avatar/"));
const cars = createCarView({ parent: scene, materials, loader, avatars, tier: mobile ? "mobile" : "desktop" });
const fx = createFx({ parent: scene, materials, tier: mobile ? "mobile" : "desktop", cars, loader });
if (params.get("time") === "night" || params.get("time") === "dusk") fx.setTime(params.get("time") as "night" | "dusk");
// The podium stands 16 m past the pole row; the turntable's grid faces +Z (core's yaw PI).
const podium = createPodium({
  parent: scene, materials, loader, avatars, tier: mobile ? "mobile" : "desktop", cars,
  grid: [{ x: 1.9, y: 0, z: 0, yaw: Math.PI }, { x: -1.9, y: 0, z: 0, yaw: Math.PI }],
});

const camera = new PerspectiveCamera(58, 16 / 9, 0.1, 2000);
const forward = new Vector3();
const target = new Vector3();
const q = new Quaternion();

function placeCamera(frame: CarsFrame, time: number): void {
  const seat = 0;
  const r = frame.racers.find(x => x.seat === seat)!;
  const root = cars.root(seat);
  const pos = new Vector3(...r.position);
  q.set(...r.rotation);
  // Heading only: the chase camera does not spin with a hit.
  forward.set(0, 0, 1).applyQuaternion(q);
  const travel = new Vector3(...r.velocity);
  const dir = travel.lengthSq() > 1 ? travel.normalize() : forward.setY(0).normalize();
  const chase = r.class === "kart" ? { h: 2.1, d: 4.6, a: 3 } : r.class === "regular" ? { h: 2.7, d: 6.8, a: 4 } : { h: 2.6, d: 6.2, a: 4.5 };
  if (cam === "chase") {
    camera.position.copy(pos).addScaledVector(dir, -chase.d).setY(pos.y + chase.h);
    target.copy(pos).addScaledVector(dir, chase.a).setY(pos.y + 1.0);
  } else if (cam === "side") {
    const left = new Vector3(1, 0, 0).applyQuaternion(q);
    camera.position.copy(pos).addScaledVector(left, 4.2).addScaledVector(forward, 1.2).setY(pos.y + 1.4);
    target.copy(pos).setY(pos.y + 0.8);
  } else if (cam === "front") {
    camera.position.copy(pos).addScaledVector(forward, 4.5).setY(pos.y + 1.6);
    const left = new Vector3(1, 0, 0).applyQuaternion(q);
    camera.position.addScaledVector(left, 1.6);
    target.copy(pos).setY(pos.y + 0.8);
  } else if (cam === "orbit") {
    const a = time * 0.6;
    camera.position.set(pos.x + Math.sin(a) * 5.5, pos.y + 2.2, pos.z + Math.cos(a) * 5.5);
    target.copy(pos).setY(pos.y + 0.7);
  } else if (cam.startsWith("podium")) {
    const shot = podium.cameras(camera.aspect)[Number(cam.slice(6)) || 0];
    camera.position.set(...shot.position);
    target.set(...shot.target);
    camera.fov = shot.fov;
    camera.updateProjectionMatrix();
  } else if (cam === "grid") {
    // Behind and above the whole grid.
    const n = frame.racers.length;
    const back = frame.racers.reduce((m, x) => Math.min(m, x.position[2]), 0);
    camera.position.set(-4, 9, back - 12);
    target.set(0, 0, back + n * 2.2);
  } else {
    camera.position.set(pos.x, pos.y + 22, pos.z - 0.01);
    target.copy(pos);
  }
  camera.lookAt(target);
  void root;
  lights.follow(pos.x, pos.z);
  sky.object.position.set(camera.position.x, 0, camera.position.z);
}

function resize(): void {
  const { width, height } = resizeToBudget(renderer, container);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}
resize();
addEventListener("resize", resize);

let frame = frameAt(setup, 0, 1 / 60);
cars.prepare(frame.racers);
cars.update(frame, 1 / 60);
fx.update(frame, 1 / 60);
placeCamera(frame, 0);
fx.beforeRender(camera, 0);
await warmUpScene(renderer, scene, camera);

// Click the moving turntable to audition the scripted race through the production mixer.
let audio: RaceAudio | undefined;
let audioContext: AudioContext | undefined;
container.addEventListener("pointerdown", async () => {
  const context = audioContext ??= new AudioContext();
  await context.resume();
  if (audio || context !== audioContext) return;
  audio = createAudio({ context, output: context.destination, tier: mobile ? "mobile" : "desktop" });
  audio.update(frame, 0);
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) audio?.pause(); else audio?.resume();
});
addEventListener("pagehide", () => { audio?.dispose(); audio = undefined; void audioContext?.close(); audioContext = undefined; });

const STEP = 1 / 60;
let clock = 0;
let podiumShown = false;
function stepTo(t: number): void {
  if (t < clock) {
    clock = 0;
  }
  while (clock + STEP <= t + 1e-9) {
    clock += STEP;
    frame = frameAt(setup, clock, STEP);
    cars.update(frame, STEP);
    fx.update(frame, STEP);
    if (frame.phase === "podium" && !podiumShown) {
      podiumShown = true;
      podium.show(frame.racers.map(r => ({ seat: r.seat, place: r.place, skin: r.skin })));
    }
    podium.update(STEP);
    audio?.update(frame, STEP);
  }
}

function render(): void {
  placeCamera(frame, clock);
  const shake = fx.feel(0).shake;
  if (shake > 0) camera.position.addScaledVector(camera.up, Math.sin(clock * 53) * shake * 0.08);
  fx.beforeRender(camera, 0);
  podium.beforeRender(camera);
  renderFrame(renderer, scene, camera);
}

const info = () => {
  const r = renderer.info?.render ?? {};
  return { calls: r.drawCalls ?? r.calls ?? 0, triangles: r.triangles ?? 0, cars: cars.stats(), fx: fx.stats(), backend: renderer.backend?.isWebGLBackend ? "webgl2" : "webgpu" };
};

const frozen = params.has("t") ? Number(params.get("t")) : null;
(window as unknown as { tt: unknown }).tt = {
  setup,
  at(t: number) {
    if (t < clock) {
      clock = 0;
      frame = frameAt(setup, 0, STEP);
    }
    stepTo(t);
    render();
    return info();
  },
  camera(mode: string) { cam = mode; render(); return info(); },
  info,
  /** Split screen cost: one car and effect update per frame, then the effects' camera pass for four views. */
  split(samples = 120) {
    const cams = [0, 1, 2, 3].map(() => camera.clone());
    let update = 0, views = 0;
    for (let i = 0; i < samples; i++) {
      clock += STEP;
      frame = frameAt(setup, clock, STEP);
      const t0 = performance.now();
      cars.update(frame, STEP);
      fx.update(frame, STEP);
      const t1 = performance.now();
      cams.forEach((c, k) => {
        const root = cars.root(k);
        if (root) { c.position.copy(root.position).add(new Vector3(0, 2.2, -4.6).applyQuaternion(root.quaternion)); c.lookAt(root.position); }
        fx.beforeRender(c, k);
      });
      views += performance.now() - t1;
      update += t1 - t0;
    }
    return { updateMs: update / samples, fourViewsMs: views / samples };
  },
  cpu(samples = 120) {
    // CPU cost of the car view's update (all racers, drivers posed), ms per frame.
    const t0 = performance.now();
    for (let i = 0; i < samples; i++) {
      clock += STEP;
      frame = frameAt(setup, clock, STEP);
      cars.update(frame, STEP);
    }
    return (performance.now() - t0) / samples;
  },
};

if (frozen !== null) {
  stepTo(frozen);
  render();
  document.body.dataset.ready = "1";
} else {
  document.body.dataset.ready = "1";
  let last = performance.now();
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = (clock + dt) % 6;
    if (t < clock) { clock = 0; frame = frameAt(setup, 0, STEP); }
    stepTo(t);
    render();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
void Color;
